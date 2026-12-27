import { SYS } from "./constants.mjs";
import { ClashCombat } from "./documents/combat.mjs";
import { buildInitiativeRows, groupOf, hasInitiative, needsInitiative, publicInitiativeRolls } from "./initiative.mjs";
import { ClashRoller } from "./apps/clash-roller.mjs";
import { InitiativeGroups } from "./apps/initiative-groups.mjs";

const TEMPLATES = {
  card: `systems/${SYS}/templates/chat/initiative-card.hbs`
};
/** How long the combat tracker keeps showing "initiative complete" after the last roll lands. */
const COMPLETE_BANNER_MS = 8000;
/** How long a client waits for the GM's round-opening update before it prompts players anyway. */
const SETTLE_MS = 4000;

/**
 * Per-round initiative, coordinated across clients.
 *
 * Every client derives the same state from the Combat document: a started
 * round is "awaiting" while any undefeated combatant has no initiative score.
 * - The GM's client (`game.users.activeGM`) rolls for NPCs and groups.
 * - Each player is prompted on their own client and writes the score of the
 *   combatants they own, which Foundry already permits.
 * - The transition from awaiting to complete is seen by every client, which
 *   announces it; the GM's client also starts the turn order and posts the
 *   summary card.
 */
export class ClashInitiative {

  /** Combat ids whose initiative is still being rolled. */
  static #awaiting = new Set();

  /** Combat ids whose round-opening batch the GM's client is applying right now. */
  static #opening = new Set();

  /** When each combat last completed initiative, for the transient tracker banner. */
  static #completedAt = new Map();

  /** Combat ids with a player prompt running on this client. */
  static #prompting = new Set();

  /** Dice rolled by the GM's round-opening batch, kept for the summary card. */
  static #batchRolls = new Map();

  /** Callbacks waiting for the GM's round-opening update, by combat id. */
  static #waiters = new Map();

  /* -------------------------------------------- */
  /*  Round state                                 */
  /* -------------------------------------------- */

  /** A new round is opening: its previous scores do not count until the GM's update lands. */
  static awaitRound(combat) {
    this.#awaiting.add(combat.id);
  }

  /**
   * Open a round on the GM's client: roll for everyone players do not roll for,
   * then finish the round if nothing is awaited from a player.
   * @param {Combat} combat
   */
  static async openRound(combat) {
    this.#opening.add(combat.id);
    try {
      const rolls = await combat.startInitiative();
      this.#batchRolls.set(combat.id, rolls);
    } finally {
      this.#opening.delete(combat.id);
    }
    this.release(combat.id);
    await this.finish(combat);
  }

  /**
   * Record whether a combat is still rolling initiative.
   * @param {Combat} combat
   * @returns {boolean}  True once per client, when the last roll of a round has landed.
   */
  static track(combat) {
    if (!combat.started) return false;
    if (combat.initiativePending.length) {
      this.#awaiting.add(combat.id);
      return false;
    }
    return this.#awaiting.delete(combat.id);
  }

  /** Track the combat and announce it if its initiative has just completed. */
  static async finish(combat) {
    // The round-opening batch re-enters this hook before its rolls are ready.
    if (this.#opening.has(combat.id)) return;
    if (this.track(combat)) await this.complete(combat);
  }

  /**
   * A round's initiative is complete. Every client announces it; the GM's
   * client also moves the turn to the first combatant and posts a summary.
   */
  static async complete(combat) {
    const first = combat.turns.find(hasInitiative) ?? null;
    this.#completedAt.set(combat.id, Date.now());
    ui.notifications.info(game.i18n.format("CLASH.Initiative.Complete", {
      name: first?.name ?? game.i18n.localize("CLASH.Unknown")
    }));
    setTimeout(() => this.#expireBanner(), COMPLETE_BANNER_MS);

    if (!game.user.isActiveGM) return;
    // While awaited rolls were pending the round opened with nobody's turn;
    // hand the turn to the first combatant now.
    if (combat.turn === null) await combat.update({ turn: 0 });

    const rolls = this.#batchRolls.get(combat.id) ?? [];
    this.#batchRolls.delete(combat.id);
    const formulas = new Map();
    for (const rolled of rolls) {
      for (const id of rolled.combatantIds) formulas.set(id, rolled.formula);
    }
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.card, {
      round: combat.round,
      rows: buildInitiativeRows(combat.turns, { formulas })
    });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker(),
      content,
      rolls: publicInitiativeRolls(rolls, combat.combatants),
      flags: { [SYS]: { card: "initiative", round: combat.round } }
    });
  }

  /* -------------------------------------------- */
  /*  Player prompts                              */
  /* -------------------------------------------- */

  /**
   * Prompt this user for every combatant they own that still owes a roll, one
   * dialog at a time, until none are left or the user cancels.
   * @param {Combat} combat
   * @param {object} [options]
   * @param {boolean} [options.settle=false]  Wait for the GM's round-opening update first.
   */
  static async promptOwned(combat, { settle = false } = {}) {
    if (game.user.isGM || !combat?.started || this.#prompting.has(combat.id)) return;
    this.#prompting.add(combat.id);
    try {
      if (settle) await this.#whenUpdated(combat);
      for (let next = this.#ownedPending(combat); next; next = this.#ownedPending(combat)) {
        if (!(await this.prompt(next))) return;
      }
    } finally {
      this.#prompting.delete(combat.id);
    }
  }

  /**
   * Roll initiative for one combatant this user owns — through the standard
   * CLASH roll dialog, or straight away with the client's auto-roll setting —
   * and write the result to the combatant.
   * @param {Combatant} combatant
   * @returns {Promise<boolean>}  Whether a roll was made.
   */
  static async prompt(combatant) {
    const combat = combatant.combat;
    const actor = combatant.actor;
    if (!combat?.started || !actor || !combatant.isOwner || groupOf(combatant) || !needsInitiative(combatant)) return false;

    let formula = combatant._getInitiativeFormula();
    if (!game.settings.get(SYS, "initiativeAutoRoll")) {
      const pkg = await ClashRoller.prompt(actor, {
        skill: actor.initiativeSkill,
        attribute: "deftness",
        isDefense: true,
        skillType: "initiative",
        title: game.i18n.format("CLASH.Initiative.PromptTitle", { round: combat.round })
      });
      if (!pkg) return false;
      formula = pkg.formula;
    }
    if (!game.combats.has(combat.id)) return false; // the combat ended while the dialog was open
    await combat.rollInitiative([combatant.id], { formula, updateTurn: false });
    return true;
  }

  /** The first combatant this user owns that still owes a roll (group members roll with their group). */
  static #ownedPending(combat) {
    return combat.initiativePending.find(combatant => combatant.isOwner && !groupOf(combatant)) ?? null;
  }

  /** Resolve once the combat next updates, so a prompt follows the GM's round-opening batch. */
  static #whenUpdated(combat) {
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.#waiters.get(combat.id)?.delete(done);
        resolve();
      }, SETTLE_MS);
      if (!this.#waiters.has(combat.id)) this.#waiters.set(combat.id, new Set());
      this.#waiters.get(combat.id).add(done);
    });
  }

  /** Let every client waiting on this combat's round-opening update continue. */
  static release(combatId) {
    const waiters = this.#waiters.get(combatId);
    this.#waiters.delete(combatId);
    for (const done of waiters ?? []) done();
  }

  /* -------------------------------------------- */
  /*  Combat tracker                              */
  /* -------------------------------------------- */

  /**
   * Show initiative state in the combat tracker: a status banner above the
   * list, plus markers on rows that owe a roll or belong to a group.
   * @param {CombatTracker} tracker
   * @param {HTMLElement} element
   */
  static decorateTracker(tracker, element) {
    const combat = tracker.viewed;
    for (const row of element.querySelectorAll(".combatant[data-combatant-id]")) {
      const combatant = combat?.combatants.get(row.dataset.combatantId);
      if (!combatant) continue;
      row.classList.toggle("clash-initiative-pending", needsInitiative(combatant));
      row.classList.toggle("clash-initiative-grouped", !!groupOf(combatant));
      this.#groupBadge(row, combatant);
    }

    const list = element.querySelector('[data-application-part="tracker"]');
    if (!list?.parentElement) return;
    list.parentElement.querySelector(":scope > .clash-initiative-banner")?.remove();
    const banner = this.#banner(combat);
    if (banner) list.parentElement.insertBefore(banner, list);
  }

  /** The tracker's status banner for the viewed combat, or null when there is nothing to say. */
  static #banner(combat) {
    if (!(combat instanceof ClashCombat)) return null;
    const banner = document.createElement("div");
    banner.className = "clash-initiative-banner";
    const icon = document.createElement("i");
    const text = document.createElement("span");
    banner.append(icon, text);

    if (combat.started && combat.initiativePending.length) {
      const mine = !game.user.isGM
        && combat.initiativePending.some(combatant => combatant.isOwner && !groupOf(combatant));
      const names = combat.initiativePending.filter(combatant => combatant.visible).map(combatant => combatant.name).join(", ");
      banner.classList.add(mine ? "mine" : "waiting");
      icon.className = "fa-solid fa-hourglass-half";
      text.textContent = mine
        ? game.i18n.format("CLASH.Initiative.YourTurn", { round: combat.round })
        : game.i18n.format("CLASH.Initiative.WaitingFor", {
          names: names || game.i18n.localize("CLASH.Initiative.WaitingHidden")
        });
      if (mine || game.user.isGM) {
        const button = document.createElement("button");
        button.type = "button";
        if (mine) {
          button.textContent = game.i18n.localize("CLASH.Initiative.RollButton");
          button.addEventListener("click", () => this.promptOwned(combat));
        } else {
          button.textContent = game.i18n.localize("CLASH.Initiative.ForceButton");
          button.addEventListener("click", () => combat.rollAll());
        }
        banner.append(button);
      }
      return banner;
    }

    const completedAt = this.#completedAt.get(combat.id);
    if (completedAt && (Date.now() - completedAt) < COMPLETE_BANNER_MS) {
      banner.classList.add("complete");
      icon.className = "fa-solid fa-check";
      text.textContent = game.i18n.format("CLASH.Initiative.Complete", {
        name: combat.turns.find(hasInitiative)?.name ?? game.i18n.localize("CLASH.Unknown")
      });
      return banner;
    }
    return null;
  }

  /** Mark a grouped combatant's row with a badge naming its group and the member that rolls. */
  static #groupBadge(row, combatant) {
    const group = groupOf(combatant);
    const name = row.querySelector(".token-name strong.name");
    if (!group || !name || name.querySelector(".clash-group-badge")) return;
    const roller = [...group.members].find(member => member.id === group.flags?.[SYS]?.roller);
    const badge = document.createElement("i");
    badge.className = "fa-solid fa-layer-group clash-group-badge";
    badge.title = game.i18n.format("CLASH.Initiative.GroupBadge", { name: group.name, roller: roller?.name ?? "" });
    name.prepend(badge);
  }

  /** Drop "initiative complete" banners once they have been seen. */
  static #expireBanner() {
    for (const banner of document.querySelectorAll(".clash-initiative-banner.complete")) banner.remove();
  }
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

/**
 * Register the initiative settings and the hooks that run a round of
 * initiative on every client.
 */
export function registerCombatHooks() {
  game.settings.register(SYS, "initiativePlayerRolls", {
    name: "CLASH.Initiative.SettingsPlayerRollsName",
    hint: "CLASH.Initiative.SettingsPlayerRollsHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(SYS, "initiativeAutoRoll", {
    name: "CLASH.Initiative.SettingsAutoRollName",
    hint: "CLASH.Initiative.SettingsAutoRollHint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });

  // A round that waits for players opens with nobody's turn. Foundry keeps a
  // null turn until something sets one, so no one acts before initiative is set.
  const openWithNoTurn = (combat, updateData) => {
    if (combat instanceof ClashCombat && game.users.activeGM && combat.initiativePlayerRolled.length) {
      updateData.turn = null;
    }
  };
  Hooks.on("combatStart", openWithNoTurn);
  Hooks.on("combatRound", (combat, updateData, updateOptions) => {
    if (updateOptions.direction === 1) openWithNoTurn(combat, updateData);
  });

  Hooks.on("updateCombat", async (combat, changed, options, userId) => {
    if (!(combat instanceof ClashCombat)) return;
    if ("round" in changed && changed.round > combat.previous.round) {
      // A new round: the previous scores do not count until the GM's update lands.
      if (!game.users.activeGM) return;
      ClashInitiative.awaitRound(combat);
      if (game.user.isActiveGM) return ClashInitiative.openRound(combat);
      // Players wait for the GM's update so they are prompted once, with the round's scores cleared.
      return ClashInitiative.promptOwned(combat, { settle: true });
    }
    ClashInitiative.release(combat.id);
    // The GM's round-opening batch (or a cleared score) blanked a combatant.
    if (!game.user.isActiveGM && changed.combatants?.some(change => change.initiative === null)) {
      await ClashInitiative.promptOwned(combat);
    }
    return ClashInitiative.finish(combat);
  });

  Hooks.on("updateCombatant", async (combatant, changed, options, userId) => {
    const combat = combatant.combat;
    if (!(combat instanceof ClashCombat) || !combat.started) return;
    const revived = changed.defeated === false && needsInitiative(combatant);
    if (revived && game.user.isActiveGM && !combat.initiativeAwaited.includes(combatant)) {
      await combat.rollAutomatic();
    }
    // A revived combatant, or one the GM cleared, owes its owner a roll.
    if (revived || changed.initiative === null) await ClashInitiative.promptOwned(combat);
    return ClashInitiative.finish(combat);
  });

  // A combatant that joins mid-round needs a place in the order.
  Hooks.on("createCombatant", async (combatant, options, userId) => {
    const combat = combatant.combat;
    if (!(combat instanceof ClashCombat) || !combat.started || !needsInitiative(combatant)) return;
    if (game.user.isActiveGM && !combat.initiativeAwaited.includes(combatant)) await combat.rollAutomatic();
    await ClashInitiative.promptOwned(combat);
  });

  // A client that loads (or reloads) into a round still waiting on initiative picks it up.
  Hooks.once("ready", async () => {
    for (const combat of game.combats) {
      if (!(combat instanceof ClashCombat) || !combat.started) continue;
      if (combat.turn === null) ClashInitiative.awaitRound(combat);
      if (!combat.initiativePending.length) continue;
      if (game.user.isActiveGM) await combat.rollAutomatic();
      await ClashInitiative.promptOwned(combat);
      await ClashInitiative.finish(combat);
    }
  });

  // Combatant rows: create, edit or remove an initiative group.
  Hooks.on("getCombatantContextOptions", (...args) => {
    const entries = args.find(Array.isArray);
    if (!entries) return;
    entries.push({
      label: "CLASH.Initiative.GroupAction",
      icon: "fa-solid fa-layer-group",
      visible: li => game.user.isGM && !groupOf(viewedCombatant(li)),
      onClick: (event, li) => InitiativeGroups.open(ui.combat.viewed, { preselected: [li.dataset.combatantId, ...controlledCombatantIds()] })
    }, {
      label: "CLASH.Initiative.GroupEditAction",
      icon: "fa-solid fa-layer-group",
      visible: li => game.user.isGM && !!groupOf(viewedCombatant(li)),
      onClick: (event, li) => InitiativeGroups.open(ui.combat.viewed, { groupId: groupOf(viewedCombatant(li))?.id })
    }, {
      label: "CLASH.Initiative.UngroupAction",
      icon: "fa-solid fa-link-slash",
      visible: li => game.user.isGM && !!groupOf(viewedCombatant(li)),
      onClick: (event, li) => ui.combat.viewed?.disbandInitiativeGroup(groupOf(viewedCombatant(li))?.id)
    });
  });

  // The encounter menu: group the currently controlled tokens.
  Hooks.on("getCombatContextOptions", (...args) => {
    const entries = args.find(Array.isArray);
    if (!entries) return;
    entries.push({
      label: "CLASH.Initiative.GroupAction",
      icon: "fa-solid fa-layer-group",
      visible: () => game.user.isGM && !!ui.combat.viewed?.combatants.size,
      onClick: () => InitiativeGroups.open(ui.combat.viewed, { preselected: controlledCombatantIds() })
    });
  });

  Hooks.on("renderCombatTracker", (tracker, element) => ClashInitiative.decorateTracker(tracker, element));
}

/** The combatant shown by a combat tracker row. */
function viewedCombatant(li) {
  return ui.combat.viewed?.combatants.get(li.dataset.combatantId) ?? null;
}

/** Combatants in the viewed encounter whose tokens are currently controlled on the canvas. */
function controlledCombatantIds() {
  const combat = ui.combat.viewed;
  if (!combat || !canvas.ready) return [];
  return canvas.tokens.controlled.flatMap(token => combat.getCombatantsByToken(token.document).map(combatant => combatant.id));
}
