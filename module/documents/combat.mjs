import { SYS } from "../constants.mjs";
import {
  compareInitiative, groupOf, hasInitiative, initiativeFormula, initiativePool, pendingInitiative, pickGroupRoller
} from "../initiative.mjs";
import { attributeRoll } from "../dice-appearance.mjs";


/**
 * Post one automatic initiative roll to chat, the way Foundry posts a core
 * initiative roll. Hidden combatants roll privately to the GM.
 */
async function postInitiativeRoll({ roll, name, combatant, hidden }) {
  const isHidden = hidden ?? !!combatant?.hidden;
  const chatData = await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: combatant?.actor, token: combatant?.token, alias: name }),
    flavor: game.i18n.format("COMBAT.RollsInitiative", { name: foundry.utils.escapeHTML(name) }),
    flags: { "core.initiativeRoll": true }
  }, { messageMode: isHidden ? "gm" : undefined, create: false });
  return ChatMessage.create(chatData);
}

/**
 * CLASH Combat: initiative is recalibrated at the start of every round
 * (Core Rules §6.2 — every participant rolls Initiative each Round).
 *
 * How a round opens:
 * 1. The round advances with no active turn while initiative is rolled.
 * 2. On the GM's client, `startInitiative` clears every score, then rolls for
 *    each group and combatant that players do not roll for themselves.
 * 3. Players who own combatants are prompted to roll (module/initiative-flow.mjs).
 * 4. When the last roll lands the turn moves to the first combatant and the
 *    round is announced.
 */
export class ClashCombat extends Combat {

  /* -------------------------------------------- */
  /*  Initiative state                            */
  /* -------------------------------------------- */

  /** Combatants that still owe an initiative roll this round. */
  get initiativePending() {
    return pendingInitiative(this.combatants.contents);
  }

  /**
   * Combatants whose own connected player rolls initiative for them. Empty
   * when the world setting has the GM's client roll for everyone.
   */
  get initiativePlayerRolled() {
    if (!game.settings.get(SYS, "initiativePlayerRolls")) return [];
    return this.combatants.contents.filter(c => !c.isDefeated && !groupOf(c) && c.players.some(u => u.active));
  }

  /** Pending combatants that a player is being asked to roll. */
  get initiativeAwaited() {
    const rolled = new Set(this.initiativePlayerRolled.map(c => c.id));
    return this.initiativePending.filter(c => rolled.has(c.id));
  }

  /**
   * Open the round on the GM's client: clear every initiative score, then roll
   * for each group and combatant that players do not roll for themselves.
   * Combatants awaited from a player are left blank until their owner rolls.
   * @returns {Promise<object[]>}  The rolls made, for the round's summary card.
   */
  async startInitiative() {
    if (!game.user.isGM || !this.combatants.size) return [];
    // Before the clear lands, the previous round's scores are still present, so
    // ownership — not "pending" — decides who is awaited from a player.
    const awaited = new Set(this.initiativePlayerRolled.map(c => c.id));
    const rolls = [];
    const changes = { combatants: [], groups: [] };

    for (const group of this.groups) {
      changes.groups.push({ _id: group.id, initiative: null });
      const rolled = await this.#rollGroup(group);
      if (!rolled) continue;
      changes.groups.at(-1).initiative = rolled.roll.total;
      rolls.push(rolled);
    }
    for (const combatant of this.combatants) {
      changes.combatants.push({ _id: combatant.id, initiative: null });
      if (groupOf(combatant) || combatant.isDefeated || awaited.has(combatant.id)) continue;
      const rolled = await this.#rollCombatant(combatant);
      changes.combatants.at(-1).initiative = rolled.roll.total;
      rolls.push(rolled);
    }
    await this.update(changes);
    return rolls;
  }

  /**
   * Roll initiative for every group and combatant that still needs it, without
   * clearing existing scores. Runs on the GM's client for NPCs and late
   * arrivals — and, with `all`, for players who have not answered the prompt.
   * Each roll is posted to chat like a core initiative roll.
   * @param {object} [options]
   * @param {boolean} [options.all=false]  Also roll combatants awaited from players.
   */
  async rollAutomatic({ all = false } = {}) {
    if (!game.user.isGM) return this;
    const awaited = new Set((all ? [] : this.initiativeAwaited).map(c => c.id));

    for (const group of this.groups) {
      if (hasInitiative(group)) continue;
      const rolled = await this.#rollGroup(group);
      if (!rolled) continue;
      await this.update({ groups: [{ _id: group.id, initiative: rolled.roll.total }] });
      await postInitiativeRoll(rolled);
    }
    const ids = this.initiativePending
      .filter(c => !groupOf(c) && !awaited.has(c.id))
      .map(c => c.id);
    if (ids.length) await super.rollInitiative(ids);
    return this;
  }

  /**
   * Roll initiative for specific combatants. On the GM's client a grouped
   * combatant re-rolls its whole group, because members share one score.
   * @override
   */
  async rollInitiative(ids, options = {}) {
    ids = typeof ids === "string" ? [ids] : ids;
    if (!game.user.isGM) return super.rollInitiative(ids, options);

    const groups = new Set();
    const solo = [];
    for (const id of ids) {
      const group = groupOf(this.combatants.get(id));
      if (group) groups.add(group);
      else solo.push(id);
    }
    for (const group of groups) {
      const rolled = await this.#rollGroup(group);
      if (!rolled) continue;
      await this.update({ groups: [{ _id: group.id, initiative: rolled.roll.total }] });
      await postInitiativeRoll(rolled);
    }
    if (solo.length) await super.rollInitiative(solo, options);
    return this;
  }

  /** @override — Roll NPCs: every group and combatant no player rolls for. */
  async rollNPC() {
    return this.rollAutomatic();
  }

  /** @override — Roll All: also rolls for players who have not answered. */
  async rollAll() {
    return this.rollAutomatic({ all: true });
  }

  /**
   * @override
   * While the round waits for initiative, "next" means "stop waiting": the GM's
   * client rolls for everyone who has not, which starts the turn order.
   */
  async nextTurn() {
    if (this.started && this.turn === null && this.initiativePending.length) {
      if (game.user.isGM) await this.rollAutomatic({ all: true });
      return this;
    }
    return super.nextTurn();
  }

  /** @override — Resetting initiative re-opens it for the current round. */
  async resetAll(options = {}) {
    await super.resetAll(options);
    if (!this.started) return this;
    // Awaiting player rolls opens with nobody's turn until the last roll lands.
    if (this.initiativePlayerRolled.length) await this.update({ turn: null });
    await this.startInitiative();
    return this;
  }

  /* -------------------------------------------- */
  /*  Initiative groups                           */
  /* -------------------------------------------- */

  /**
   * Create or edit an initiative group. Members share one Initiative roll —
   * made with the pool of the member that rolls for the group — and act one
   * after another in the tracker. This is a GM convenience for swarms and
   * minor characters, not a printed rule.
   * @param {string[]} memberIds
   * @param {object} [options]
   * @param {string|null} [options.groupId]   An existing group to edit; otherwise a new group is created.
   * @param {string} [options.name]           Group name; defaults to "{roller} group".
   * @param {string|null} [options.rollerId]  The member whose pool rolls; defaults to the strongest pool.
   * @returns {Promise<CombatantGroup|null>}
   */
  async setInitiativeGroup(memberIds, { groupId = null, name = "", rollerId = null } = {}) {
    const current = groupId ? this.groups.get(groupId) : null;
    const members = this.combatants.contents.filter(c => memberIds.includes(c.id)
      && (!groupOf(c) || groupOf(c) === current));
    if (members.length < 2) {
      ui.notifications.warn(game.i18n.localize("CLASH.Initiative.GroupNeedTwo"));
      return null;
    }

    const active = members.filter(c => !c.isDefeated);
    const roller = active.find(c => c.id === rollerId)
      ?? pickGroupRoller(active, member => initiativePool(member.actor))
      ?? members[0];
    const label = name.trim() || game.i18n.format("CLASH.Initiative.GroupDefaultName", { name: roller.name });
    const flags = { [SYS]: { roller: roller.id } };
    const rollerChanged = !!current && current.flags?.[SYS]?.roller !== roller.id;

    let group = current;
    if (group) {
      const update = { _id: group.id, name: label, flags };
      if (this.started && rollerChanged) update.initiative = null;
      await this.update({ groups: [update] });
    } else {
      group = (await this.createEmbeddedDocuments("CombatantGroup", [{ name: label, initiative: null, flags }]))[0];
    }

    const changes = members.map(c => ({ _id: c.id, group: group.id }));
    for (const former of current?.members ?? []) {
      if (!members.includes(former)) changes.push({ _id: former.id, group: null, initiative: null });
    }
    await this.update({ combatants: changes });
    if (this.started) await this.rollAutomatic();
    return group;
  }

  /** Dissolve an initiative group; its members roll (or are rolled for) on their own again. */
  async disbandInitiativeGroup(groupId) {
    const group = this.groups.get(groupId);
    if (!group) return this;
    const members = [...group.members];
    await this.deleteEmbeddedDocuments("CombatantGroup", [groupId]);
    if (members.length) {
      await this.update({ combatants: members.map(c => ({ _id: c.id, group: null, initiative: null })) });
    }
    if (this.started) await this.rollAutomatic();
    return this;
  }

  /* -------------------------------------------- */
  /*  Internals                                   */
  /* -------------------------------------------- */

  /** Roll a group's shared initiative with the pool of the member that rolls for it. */
  async #rollGroup(group) {
    const roller = this.#groupRoller(group);
    if (!roller) return null;
    const rolled = await this.#rollCombatant(roller);
    const members = [...group.members];
    return {
      ...rolled,
      name: group.name || rolled.name,
      hidden: members.every(member => member.hidden),
      combatantIds: members.map(member => member.id)
    };
  }

  /**
   * The member whose pool rolls for a group: the GM's choice while that member
   * is undefeated, otherwise the member with the highest average total.
   */
  #groupRoller(group) {
    const active = [...group.members].filter(member => !member.isDefeated);
    const chosen = active.find(member => member.id === group.flags?.[SYS]?.roller);
    return chosen ?? pickGroupRoller(active, member => initiativePool(member.actor));
  }

  /** Evaluate one combatant's initiative roll. */
  async #rollCombatant(combatant) {
    const formula = combatant._getInitiativeFormula();
    const roll = await combatant.getInitiativeRoll(formula).evaluate();
    return { name: combatant.name, formula, roll, combatant, combatantIds: [combatant.id] };
  }

  /**
   * @override
   * Core only re-sorts the turn order when combatants change. A group's shared
   * initiative changes its members' derived scores too, so treat a groups-only
   * update as a combatant change.
   */
  _onUpdate(changed, options, userId) {
    if ("groups" in changed && !("combatants" in changed)) changed = { ...changed, combatants: [] };
    super._onUpdate(changed, options, userId);
  }

  /**
   * Sort by initiative (descending). On ties, player-owned combatants act
   * first; remaining ties fall back to name order.
   * @override
   */
  _sortCombatants(a, b) {
    return compareInitiative(a, b);
  }
}

/**
 * CLASH Combatant: initiative uses the actor's best Initiative skill pool,
 * or an untrained Deftness roll, minus the cumulative injury penalty.
 */
export class ClashCombatant extends Combatant {

  /** @override */
  _getInitiativeFormula() {
    return initiativeFormula(initiativePool(this.actor));
  }

  /** @override */
  getInitiativeRoll(formula) {
    formula = formula || this._getInitiativeFormula();
    const rollData = this.actor?.getRollData() ?? {};
    return attributeRoll(foundry.dice.Roll.create(formula, rollData), this.actor);
  }

  /**
   * @override
   * Route a single-combatant roll through the Combat so grouped members re-roll
   * their whole group through the group roller.
   */
  async rollInitiative(formula) {
    return this.combat.rollInitiative([this.id], { formula: formula ?? null });
  }
}
