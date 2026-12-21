import { CLASH, severityForDamage } from "../config.mjs";
import { attributeRoll } from "../dice-appearance.mjs";
import { ClashRoller } from "./clash-roller.mjs";
import { poolFormula } from "./secret-clash.mjs";

const SYS = "clash-system";
const TEMPLATES = {
  dialog: `systems/${SYS}/templates/dialog/multi-target-defense-dialog.hbs`,
  card: `systems/${SYS}/templates/chat/multi-target-defense-card.hbs`,
  result: `systems/${SYS}/templates/chat/multi-target-defense-result.hbs`
};
const DEFENDER_TYPES = new Set(["character", "npc"]);
const POOL_FORMULA = /^\d{1,2}d(?:4|6|8|10|12|20)(?:\s*[+-]\s*\d+)?$/;

/**
 * Compare one defender's total against the attacker's fixed total.
 * A tie is not a defense; the live flow rerolls ties before calling this.
 * @param {number} attackerTotal
 * @param {number} defenseTotal
 * @returns {{passed: boolean, damage: number, severity: number}}
 */
export function defenseOutcome(attackerTotal, defenseTotal) {
  const attack = Number(attackerTotal) || 0;
  const defense = Number(defenseTotal) || 0;
  const passed = defense > attack;
  const damage = passed ? 0 : Math.max(0, attack - defense);
  return { passed, damage, severity: severityForDamage(damage) };
}

/** How many enemies one Scale Burn charge can affect (Core Rules §3.2). */
export function scaleTargetCap(charges) {
  return Math.max(1, Math.trunc(Number(charges) || 0)) * 4;
}

/**
 * Pick the defenders of a Scale attack: unique defender actors other than the
 * attacker, capped at four per charge spent.
 * @param {Actor[]} actors  Every targeted actor.
 * @param {Actor|null} attacker
 * @param {number} charges  Scale charges bought.
 * @returns {{targets: Actor[], dropped: number}}  Kept targets and how many were over the cap.
 */
export function selectScaleTargets(actors, attacker, charges) {
  const seen = new Set();
  const unique = [];
  for (const actor of actors ?? []) {
    if (!actor || actor === attacker || !DEFENDER_TYPES.has(actor.type) || seen.has(actor.uuid)) continue;
    seen.add(actor.uuid);
    unique.push(actor);
  }
  const cap = scaleTargetCap(charges);
  return { targets: unique.slice(0, cap), dropped: Math.max(0, unique.length - cap) };
}

/** Whether a pool formula relayed between clients is a plain CLASH dice pool. */
export function isPoolFormula(formula) {
  return POOL_FORMULA.test(String(formula ?? "").trim());
}

/**
 * Add roll/outcome fields to each defender, preserving checklist order.
 * @param {object[]} defenders  `{ uuid, name, img, total, ... }`
 * @param {number} attackerTotal
 * @returns {object[]}
 */
export function buildDefenseRows(defenders, attackerTotal) {
  return defenders.map((defender, index) => {
    const rolled = defender.total !== null && defender.total !== undefined
      && Number.isFinite(Number(defender.total));
    const total = rolled ? Number(defender.total) : null;
    const outcome = rolled ? defenseOutcome(attackerTotal, total) : { passed: false, damage: 0, severity: 0 };
    return { ...defender, index, rolled, total, ...outcome };
  });
}

/**
 * A public multi-target defense: one attacker pool, and each affected character
 * locks in their own defense. Every pool rolls together once the last defense is
 * locked in, and the hits are applied immediately.
 */
export class MultiTargetDefense {

  /** In-flight guards so a double click cannot open two defense dialogs. */
  static #choosing = new Set();

  /** Serialise card updates so two defenders choosing at once cannot overwrite each other. */
  static #queue = new Map();

  /**
   * Open the GM setup dialog and post the pending defense card.
   * @returns {Promise<ChatMessage|null>}
   */
  static async open() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NotGM"));
      return null;
    }

    const actors = game.actors
      .filter(actor => DEFENDER_TYPES.has(actor.type))
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === "character" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    if (!actors.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NoCharacters"));
      return null;
    }

    const characters = actors.map(actor => {
      const playerOwned = game.users.some(user => !user.isGM && actor.testUserPermission(user, "OWNER"));
      return {
        uuid: actor.uuid,
        name: actor.name,
        img: actor.img,
        npc: actor.type === "npc",
        playerOwned,
        penalty: actor.system.injuryPenalty ?? 0,
        checked: actor.type === "character" && playerOwned
      };
    });

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.dialog, {
      characters,
      dieSteps: CLASH.dieSteps,
      defaultPool: poolFormula(3, "d8")
    });

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.MultiTarget.Title"), icon: "fa-solid fa-users-rays" },
      position: { width: 620 },
      classes: ["clash", "clash-secret-dialog", "clash-multi-dialog"],
      content,
      rejectClose: false,
      render: (event, dialog) => this.#activateDialog(dialog.element),
      buttons: [
        {
          action: "start",
          label: game.i18n.localize("CLASH.MultiTarget.Start"),
          icon: "fa-solid fa-shield-halved",
          default: true,
          callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
        },
        {
          action: "cancel",
          label: game.i18n.localize("CLASH.Cancel"),
          icon: "fa-solid fa-times",
          callback: () => null
        }
      ]
    });
    if (!result || typeof result !== "object") return null;

    const selected = (Array.isArray(result.actors) ? result.actors : [result.actors]).filter(Boolean);
    if (!selected.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NoActors"));
      return null;
    }

    return this.start({
      actorUuids: selected,
      label: String(result.label ?? "").trim(),
      attackerName: String(result.attackerName ?? "").trim(),
      total: result.total,
      count: Math.clamp(Number(result.count) || 3, 1, 12),
      die: CLASH.dieSteps.includes(result.die) ? result.die : "d8",
      modifier: Math.trunc(Number(result.modifier) || 0)
    });
  }

  /**
   * Post the pending table. The attacker pool is held (or its total reused when
   * one was already rolled); every defender locks in their own defense pool, and
   * only then does everything roll together.
   * A GM may start it as a table tool; a player may start it for their own Scale
   * Burn attack.
   * @param {object} options
   * @param {string[]} options.actorUuids
   * @param {string} [options.label]
   * @param {string} [options.attackerName]
   * @param {number|string} [options.total]  A fixed total; blank holds the pool.
   * @param {number} [options.count]
   * @param {string} [options.die]
   * @param {number} [options.modifier]
   * @param {Actor|null} [options.attacker]        The attacking actor when a player starts the card.
   * @param {string|null} [options.attackerFormula]  The already-built attacker pool to hold.
   * @param {object|null} [options.burns]          Burns paid for the attack, for the card tags.
   * @returns {Promise<ChatMessage|null>}
   */
  static async start({ actorUuids, label = "", attackerName = "", total = "", count = 3, die = "d8", modifier = 0, attacker = null, attackerFormula = null, burns = null }) {
    if (!game.user.isGM && !attacker?.isOwner) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NotGM"));
      return null;
    }

    const uuids = Array.isArray(actorUuids) ? actorUuids : [actorUuids];
    const defenders = (await Promise.all(uuids.filter(Boolean).map(uuid => fromUuid(uuid))))
      .filter(actor => DEFENDER_TYPES.has(actor?.type));
    if (!defenders.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NoActors"));
      return null;
    }

    const fixedRaw = total === null || total === undefined ? "" : String(total).trim();
    if (fixedRaw !== "" && !Number.isFinite(Number(fixedRaw))) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.InvalidTotal"));
      return null;
    }

    // A fixed total is public from the start. Otherwise the pool is held so
    // the attacker and every defense reveal at the same instant.
    let attackerTotal = null;
    let heldFormula = attackerFormula;
    if (fixedRaw !== "") {
      attackerTotal = Math.trunc(Number(fixedRaw));
    } else if (!heldFormula) {
      const safeDie = CLASH.dieSteps.includes(die) ? die : "d8";
      heldFormula = poolFormula(Math.clamp(Number(count) || 3, 1, 12), safeDie, modifier);
    }

    const hasBurns = !!burns && !!(burns.potency || burns.scale || burns.duration || burns.reach || burns.gambit);
    const flags = {
      card: "multi-defense",
      resolved: false,
      label,
      attackerName: attackerName || attacker?.name || game.i18n.localize("CLASH.MultiTarget.DefaultAttacker"),
      attackerUuid: attacker?.uuid ?? null,
      attackerImg: attacker?.img ?? null,
      attackerFormula: heldFormula,
      attackerTotal,
      held: attackerTotal === null,
      burns: hasBurns ? burns : null,
      hasBurns,
      defenders: defenders.map(actor => ({
        uuid: actor.uuid,
        name: actor.name,
        img: actor.img,
        formula: null,
        skillName: null,
        attribute: null,
        total: null,
        rerolls: 0,
        passed: null
      }))
    };
    const content = await this.#renderCard(flags);

    return ChatMessage.create({
      speaker: attacker ? ChatMessage.getSpeaker({ actor: attacker }) : ChatMessage.getSpeaker(),
      content,
      flags: { [SYS]: flags }
    });
  }

  /**
   * Prompt one defender for their defense pool and lock it in. The dice do not
   * fall yet: every pool rolls together once all defenses are locked in.
   * @param {ChatMessage} message  The pending multi-target card.
   * @param {string} actorUuid
   * @returns {Promise<ChatMessage|null>}
   */
  static async chooseDefense(message, actorUuid) {
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "multi-defense" || flags.resolved) return null;

    const row = flags.defenders?.find(defender => defender.uuid === actorUuid);
    if (!row) return null;
    if (row.formula) {
      return ui.notifications.warn(game.i18n.format("CLASH.MultiTarget.AlreadyChosen", { name: row.name }));
    }

    const actor = await fromUuid(actorUuid);
    if (!actor) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
    if (!actor.testUserPermission(game.user, "OWNER")) {
      return ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NotOwner"));
    }

    const guardKey = `${message.id}:${actorUuid}`;
    if (this.#choosing.has(guardKey)) return null;
    this.#choosing.add(guardKey);

    try {
      const defaultSkill = actor.items.find(i => i.type === "skill" && i.system.type === "defense") ?? null;
      const pkg = await ClashRoller.prompt(actor, {
        skill: defaultSkill,
        attribute: defaultSkill?.system.attribute ?? "deftness",
        isDefense: true,
        defenseOnly: true,
        confirmLabel: "CLASH.MultiTarget.LockIn",
        title: flags.attackerTotal === null
          ? game.i18n.format("CLASH.MultiTarget.DefendAgainstHeld", { name: flags.attackerName })
          : game.i18n.format("CLASH.MultiTarget.DefendAgainst", {
            name: flags.attackerName,
            total: flags.attackerTotal
          })
      });
      if (!pkg) return null;

      const choice = {
        formula: pkg.formula,
        skillName: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
          attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
        }),
        attribute: pkg.attribute
      };

      // The GM may update the card directly; a player's choice is relayed.
      if (message.canUserModify(game.user, "update")) {
        return this.applyChoice(message, actorUuid, choice);
      }
      game.socket.emit(`system.${SYS}`, {
        type: "multiDefenseChoice",
        messageId: message.id,
        actorUuid,
        userId: game.user.id,
        ...choice
      });
      ui.notifications.info(game.i18n.localize("CLASH.MultiTarget.ChoiceSent"));
      return null;
    } finally {
      this.#choosing.delete(guardKey);
    }
  }

  /**
   * Store a locked-in defense on the card, then resolve the whole CLASH once
   * the last defender is ready. Runs on the GM's client, serialised per card.
   * @param {ChatMessage} message
   * @param {string} actorUuid
   * @param {{formula: string, skillName?: string, attribute?: string}} choice
   * @returns {Promise<ChatMessage|null>}
   */
  static async applyChoice(message, actorUuid, { formula, skillName = null, attribute = null } = {}) {
    if (!game.user.isGM) return null;
    if (!isPoolFormula(formula)) return null;

    const previous = this.#queue.get(message.id) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(() => this.#applyChoice(message, actorUuid, { formula, skillName, attribute }));
    this.#queue.set(message.id, next);

    try {
      return await next;
    } finally {
      if (this.#queue.get(message.id) === next) this.#queue.delete(message.id);
    }
  }

  /** Apply one locked-in defense. Runs serialised via {@link applyChoice}. */
  static async #applyChoice(message, actorUuid, { formula, skillName, attribute }) {
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "multi-defense" || flags.resolved) return null;

    const row = flags.defenders?.find(defender => defender.uuid === actorUuid);
    if (!row || row.formula) return null;

    const defenders = flags.defenders.map(defender => defender.uuid === actorUuid
      ? { ...defender, formula, skillName, attribute }
      : defender);
    const next = { ...flags, defenders };
    const content = await this.#renderCard(next);
    await message.update({
      content,
      [`flags.${SYS}.defenders`]: defenders
    });

    if (defenders.every(defender => defender.formula)) {
      return this.#resolveAll(message, { defenders });
    }
    return null;
  }

  /**
   * Roll the attacker and every defense together in one message, then apply
   * each hit. A defender who ties the attacker total rerolls their own pool.
   * @param {ChatMessage} message
   * @param {object} [options]
   * @param {object[]|null} [options.defenders]  The just-updated rows, if known.
   * @returns {Promise<ChatMessage|null>}
   */
  static async #resolveAll(message, { defenders = null } = {}) {
    if (!game.user.isGM) return null;
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "multi-defense" || flags.resolved) return null;
    const rowsToRoll = defenders ?? flags.defenders ?? [];
    if (!rowsToRoll.length || rowsToRoll.some(defender => !defender.formula)) return null;

    const attacker = flags.attackerUuid ? await fromUuid(flags.attackerUuid) : null;
    const rolls = [];
    let attackRoll = null;
    const hasFixed = flags.attackerTotal !== null && flags.attackerTotal !== undefined
      && Number.isFinite(Number(flags.attackerTotal));
    let attackTotal;
    if (hasFixed) {
      attackTotal = Math.trunc(Number(flags.attackerTotal));
    } else {
      attackRoll = await this.#rollPool(flags.attackerFormula, attacker);
      attackTotal = attackRoll.total;
      rolls.push(attackRoll);
    }

    const entries = [];
    for (const defender of rowsToRoll) {
      const actor = await fromUuid(defender.uuid);
      let roll = await this.#rollPool(defender.formula, actor);
      rolls.push(roll);
      let rerolls = 0;
      while (roll.total === attackTotal && rerolls < 20) {
        roll = await this.#rollPool(defender.formula, actor);
        rolls.push(roll);
        rerolls++;
      }
      entries.push({ ...defender, total: roll.total, rerolls, rollHTML: await roll.render() });
    }

    const rows = buildDefenseRows(entries, attackTotal).map(row => ({
      ...row,
      severityLabel: row.severity ? game.i18n.localize(CLASH.injuries[row.severity].label) : null,
      applied: row.damage > 0
    }));
    const hit = rows.filter(row => !row.passed).length;
    const defended = rows.length - hit;

    // Every hit lands now: the table resolves in one step, not a chain of buttons.
    for (const row of rows) {
      if (!row.damage) continue;
      const target = await fromUuid(row.uuid);
      if (!target) continue;
      await target.addInjury(row.severity);
    }

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.result, {
      label: flags.label,
      attackerName: flags.attackerName,
      attackerImg: flags.attackerImg,
      attackerTotal: attackTotal,
      attackerFormula: flags.attackerFormula,
      attackerRollHTML: attackRoll ? await attackRoll.render() : null,
      rows,
      defended,
      hit,
      allDefended: hit === 0,
      summary: game.i18n.format("CLASH.MultiTarget.Summary", { defended, hit, total: rows.length })
    });

    const result = await ChatMessage.create({
      speaker: attacker ? ChatMessage.getSpeaker({ actor: attacker }) : ChatMessage.getSpeaker(),
      content,
      rolls,
      flags: {
        [SYS]: {
          card: "multi-defense-result",
          resolves: message.id,
          appliedRows: rows.filter(row => row.applied).map(row => row.index),
          rows: rows.map(row => ({
            index: row.index,
            uuid: row.uuid,
            name: row.name,
            total: row.total,
            damage: row.damage,
            severity: row.severity,
            passed: row.passed
          }))
        }
      }
    });

    const next = { ...flags, resolved: true };
    const cardContent = await this.#renderCard(next);
    await message.update({
      content: cardContent,
      [`flags.${SYS}.resolved`]: true
    });

    return result;
  }

  /** Evaluate one held pool, keeping the actor's dice identity. */
  static async #rollPool(formula, actor) {
    return attributeRoll(new Roll(formula), actor).evaluate();
  }

  /** Render the pending/resolved state of the challenge card. */
  static async #renderCard(flags) {
    const rows = (flags.defenders ?? []).map((defender, index) => ({
      ...defender,
      index,
      ready: !!defender.formula
    }));
    return foundry.applications.handlebars.renderTemplate(TEMPLATES.card, {
      ...flags,
      rows,
      allReady: rows.every(row => row.ready),
      readyCount: rows.filter(row => row.ready).length,
      totalCount: rows.length
    });
  }

  /** Keep the opposition pool preview in sync with the form. */
  static #activateDialog(element) {
    const form = element.querySelector("form") ?? element;
    const update = () => {
      const count = Number(form.querySelector("[name='count']")?.value) || 1;
      const die = form.querySelector("[name='die']")?.value ?? "d8";
      const modifier = Number(form.querySelector("[name='modifier']")?.value) || 0;
      const preview = form.querySelector("[data-pool-preview]");
      if (preview) preview.textContent = poolFormula(count, die, modifier);
    };

    form.addEventListener("change", update);
    form.addEventListener("input", update);
    update();
  }
}
