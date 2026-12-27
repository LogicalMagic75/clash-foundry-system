import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { isPoolFormula, poolFormula } from "../pools.mjs";
import { acquire, escapeHTML, serialize } from "../utils.mjs";
import { ClashRoller } from "./clash-roller.mjs";
import { evaluatePool } from "./roll-utils.mjs";

const TEMPLATES = {
  dialog: `systems/${SYS}/templates/dialog/called-clash-dialog.hbs`,
  card: `systems/${SYS}/templates/chat/called-clash-card.hbs`,
  result: `systems/${SYS}/templates/chat/called-clash-result.hbs`
};
const RESPONDER_TYPES = new Set(["character"]);

/**
 * Compare one response total with the opposition total.
 * A tie is rerolled live before this runs; it never counts as a win here.
 * @param {number} oppositionTotal
 * @param {number} responseTotal
 * @returns {{passed: boolean, margin: number}}
 */
export function calledClashOutcome(oppositionTotal, responseTotal) {
  const opposition = Number(oppositionTotal) || 0;
  const response = Number(responseTotal) || 0;
  const margin = response - opposition;
  return { passed: margin > 0, margin };
}

/**
 * Add the outcome fields to each responder row, keeping roster order.
 * A Shine is an automatic success and needs no total.
 * @param {object[]} entries  `{ uuid, name, img, formula, total, rerolls, shine }`
 * @param {number} oppositionTotal
 * @returns {object[]}
 */
export function buildCalledClashRows(entries, oppositionTotal) {
  return entries.map((entry, index) => {
    if (entry.shine) {
      return { ...entry, index, total: null, margin: null, marginLabel: null, passed: true };
    }
    const rolled = entry.total !== null && entry.total !== undefined
      && Number.isFinite(Number(entry.total));
    if (!rolled) {
      return { ...entry, index, total: null, margin: null, marginLabel: null, passed: false };
    }
    const total = Number(entry.total);
    const { passed, margin } = calledClashOutcome(oppositionTotal, total);
    return {
      ...entry,
      index,
      total,
      margin,
      marginLabel: margin > 0 ? `+${margin}` : String(margin),
      passed
    };
  });
}

/**
 * Whether a responder may still declare Shine on this card.
 * The table allows one player Shine per CLASH (Core Rules §2.9), and a
 * responder who already locked a pool or shone cannot shine as well.
 * @param {object[]} responders
 * @param {string} uuid
 * @returns {boolean}
 */
export function canDeclareShine(responders, uuid) {
  const rows = responders ?? [];
  const row = rows.find(entry => entry.uuid === uuid);
  if (!row || row.formula || row.shine) return false;
  return !rows.some(entry => entry.shine);
}

/**
 * A public CLASH called by the GM: the GM defines the challenge and its
 * opposition pool, one or more players answer with their own skill pools
 * (or declare Shine), and every pool rolls together once the last answers.
 */
export class CalledClash {

  /** In-flight guards so a double click cannot open two response dialogs. */
  static #choosing = new Set();

  /** Serialise card updates so two responders answering at once cannot overwrite each other. */
  static #queue = new Map();

  /**
   * Open the GM setup dialog and post the pending challenge card.
   * @returns {Promise<ChatMessage|null>}
   */
  static async open() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Called.NotGM"));
      return null;
    }

    const actors = game.actors
      .filter(actor => RESPONDER_TYPES.has(actor.type))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!actors.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.Called.NoCharacters"));
      return null;
    }

    const characters = actors.map(actor => {
      const playerOwned = game.users.some(user => !user.isGM && actor.testUserPermission(user, "OWNER"));
      return {
        uuid: actor.uuid,
        name: actor.name,
        img: actor.img,
        playerOwned,
        penalty: actor.system.injuryPenalty ?? 0,
        shineUsed: actor.system.shine?.used ?? false,
        checked: playerOwned
      };
    });

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.dialog, {
      characters,
      dieSteps: CLASH.dieSteps,
      defaultPool: poolFormula(3, "d8")
    });

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Called.Title"), icon: "fa-solid fa-bullhorn" },
      position: { width: 620 },
      classes: ["clash", "clash-secret-dialog", "clash-multi-dialog"],
      content,
      rejectClose: false,
      render: (event, dialog) => this.#activateDialog(dialog.element),
      buttons: [
        {
          action: "start",
          label: game.i18n.localize("CLASH.Called.Start"),
          icon: "fa-solid fa-bullhorn",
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
      ui.notifications.warn(game.i18n.localize("CLASH.Called.NoActors"));
      return null;
    }

    return this.start({
      actorUuids: selected,
      label: String(result.label ?? "").trim(),
      oppositionName: String(result.oppositionName ?? "").trim(),
      total: result.total,
      count: Math.clamp(Number(result.count) || 3, 1, 12),
      die: CLASH.dieSteps.includes(result.die) ? result.die : "d8",
      modifier: Math.trunc(Number(result.modifier) || 0)
    });
  }

  /**
   * Post the pending challenge. The opposition pool is held (or its total
   * reused when one was already rolled), and each responder locks in a pool.
   * @param {object} options
   * @param {string[]} options.actorUuids
   * @param {string} [options.label]
   * @param {string} [options.oppositionName]
   * @param {number|string} [options.total]  A fixed opposition total; blank holds the pool.
   * @param {number} [options.count]
   * @param {string} [options.die]
   * @param {number} [options.modifier]
   * @returns {Promise<ChatMessage|null>}
   */
  static async start({ actorUuids, label = "", oppositionName = "", total = "", count = 3, die = "d8", modifier = 0 }) {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Called.NotGM"));
      return null;
    }

    const uuids = Array.isArray(actorUuids) ? actorUuids : [actorUuids];
    const responders = (await Promise.all(uuids.filter(Boolean).map(uuid => fromUuid(uuid))))
      .filter(actor => RESPONDER_TYPES.has(actor?.type));
    if (!responders.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.Called.NoActors"));
      return null;
    }

    const fixedRaw = total === null || total === undefined ? "" : String(total).trim();
    if (fixedRaw !== "" && !Number.isFinite(Number(fixedRaw))) {
      ui.notifications.warn(game.i18n.localize("CLASH.Called.InvalidTotal"));
      return null;
    }

    const safeDie = CLASH.dieSteps.includes(die) ? die : "d8";
    const oppositionFormula = poolFormula(Math.clamp(Number(count) || 3, 1, 12), safeDie, modifier);
    const oppositionTotal = fixedRaw === "" ? null : Math.trunc(Number(fixedRaw));

    const flags = {
      card: "called-clash",
      resolved: false,
      label,
      oppositionName: oppositionName || game.i18n.localize("CLASH.Called.DefaultOpposition"),
      oppositionFormula,
      oppositionTotal,
      held: oppositionTotal === null,
      shineBy: null,
      responders: responders.map(actor => ({
        uuid: actor.uuid,
        name: actor.name,
        img: actor.img,
        formula: null,
        skillId: null,
        skillName: null,
        attribute: null,
        shine: false,
        total: null,
        passed: null
      }))
    };
    const content = await this.#renderCard(flags);

    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker(),
      content,
      flags: { [SYS]: flags }
    });
  }

  /**
   * Prompt one responder for their skill pool and lock it in. The dice do not
   * fall yet: the opposition and every response roll together afterwards.
   * @param {ChatMessage} message  The pending challenge card.
   * @param {string} actorUuid
   * @returns {Promise<ChatMessage|null>}
   */
  static async respond(message, actorUuid) {
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "called-clash" || flags.resolved) return null;

    const row = flags.responders?.find(responder => responder.uuid === actorUuid);
    if (!row) return null;
    if (row.formula || row.shine) {
      return ui.notifications.warn(game.i18n.format("CLASH.Called.AlreadyResponded", { name: row.name }));
    }

    const actor = await fromUuid(actorUuid);
    if (!actor) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
    if (!actor.testUserPermission(game.user, "OWNER")) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Called.NotOwner"));
    }

    const release = acquire(this.#choosing, `${message.id}:${actorUuid}`);
    if (!release) return null;

    let wantShine = false;
    try {
      const allowShine = canDeclareShine(flags.responders, actorUuid) && !actor.system.shine?.used;
      const pkg = await ClashRoller.prompt(actor, {
        isDefense: true,
        allowShine,
        pickerLabel: "CLASH.Called.SkillPicker",
        confirmLabel: "CLASH.Called.LockIn",
        title: game.i18n.format("CLASH.Called.RespondTitle", { name: flags.oppositionName })
      });
      if (!pkg) return null;
      if (pkg.shine) {
        wantShine = true;
      } else {
        const choice = {
          formula: pkg.formula,
          skillId: pkg.skill?.id ?? null,
          skillName: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
            attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
          }),
          attribute: pkg.attribute
        };

        if (message.canUserModify(game.user, "update")) {
          return this.applyResponse(message, actorUuid, choice);
        }
        game.socket.emit(`system.${SYS}`, {
          type: "calledClashResponse",
          messageId: message.id,
          actorUuid,
          userId: game.user.id,
          ...choice
        });
        ui.notifications.info(game.i18n.localize("CLASH.Called.ChoiceSent"));
        return null;
      }
    } finally {
      release();
    }
    if (wantShine) return this.declareShine(message, actorUuid);
    return null;
  }

  /**
   * Declare Shine on the challenge: automatic success, once per session, and
   * only when no other player has shone in this CLASH (Core Rules §2.9).
   * @param {ChatMessage} message
   * @param {string} actorUuid
   * @returns {Promise<ChatMessage|null>}
   */
  static async declareShine(message, actorUuid) {
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "called-clash" || flags.resolved) return null;

    const row = flags.responders?.find(responder => responder.uuid === actorUuid);
    if (!row || row.formula || row.shine) return null;
    if (!canDeclareShine(flags.responders, actorUuid)) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Called.ShineAlreadyDeclared"));
    }

    const actor = await fromUuid(actorUuid);
    if (!actor) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
    if (!actor.testUserPermission(game.user, "OWNER")) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Called.NotOwner"));
    }
    if (actor.system.shine?.used) {
      return ui.notifications.warn(game.i18n.format("CLASH.Called.ShineUsed", { name: actor.name }));
    }

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Called.ShineTitle") },
      content: `<p>${game.i18n.format("CLASH.Called.ShineConfirm", { name: escapeHTML(actor.name) })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return null;

    if (message.canUserModify(game.user, "update")) {
      return this.applyShine(message, actorUuid);
    }
    game.socket.emit(`system.${SYS}`, {
      type: "calledClashShine",
      messageId: message.id,
      actorUuid,
      userId: game.user.id
    });
    ui.notifications.info(game.i18n.localize("CLASH.Called.ShineSent"));
    return null;
  }

  /**
   * Store a locked-in response on the card and resolve once everyone is ready.
   * Runs on the GM's client, serialised per card.
   * @param {ChatMessage} message
   * @param {string} actorUuid
   * @param {{formula: string, skillId?: string|null, skillName?: string, attribute?: string}} choice
   * @returns {Promise<ChatMessage|null>}
   */
  static async applyResponse(message, actorUuid, { formula, skillId = null, skillName = null, attribute = null } = {}) {
    if (!game.user.isGM) return null;
    if (!isPoolFormula(formula)) return null;
    return this.#serialize(message.id, () => this.#applyResponse(message, actorUuid, { formula, skillId, skillName, attribute }));
  }

  /**
   * Record a Shine on the card, spending the actor's Shine, and resolve once
   * everyone is ready. Runs on the GM's client, serialised per card.
   * @param {ChatMessage} message
   * @param {string} actorUuid
   * @returns {Promise<ChatMessage|null>}
   */
  static async applyShine(message, actorUuid) {
    if (!game.user.isGM) return null;
    return this.#serialize(message.id, () => this.#applyShine(message, actorUuid));
  }

  /**
   * Resolve early with only the responses locked in so far. The GM needs this
   * when a targeted player is away; pending rows simply do not participate.
   * @param {ChatMessage} message
   * @returns {Promise<ChatMessage|null>}
   */
  static async resolveEarly(message) {
    if (!game.user.isGM) return null;
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "called-clash" || flags.resolved) return null;

    const ready = (flags.responders ?? []).filter(responder => responder.formula || responder.shine);
    if (!ready.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.Called.NoResponses"));
      return null;
    }
    return this.#serialize(message.id, () => this.#resolveAll(message, { responders: ready }));
  }

  /** Run card work in order, one update at a time per message. */
  static async #serialize(messageId, work) {
    return serialize(this.#queue, messageId, work);
  }

  /** Apply one locked-in response. Runs serialised via {@link applyResponse}. */
  static async #applyResponse(message, actorUuid, { formula, skillId, skillName, attribute }) {
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "called-clash" || flags.resolved) return null;

    const row = flags.responders?.find(responder => responder.uuid === actorUuid);
    if (!row || row.formula || row.shine) return null;

    const responders = flags.responders.map(responder => responder.uuid === actorUuid
      ? { ...responder, formula, skillId: skillId ?? null, skillName, attribute }
      : responder);
    await message.update({
      content: await this.#renderCard({ ...flags, responders }),
      [`flags.${SYS}.responders`]: responders
    });

    if (responders.every(responder => responder.formula || responder.shine)) {
      return this.#resolveAll(message, { responders });
    }
    return null;
  }

  /** Apply one Shine. Runs serialised via {@link applyShine}. */
  static async #applyShine(message, actorUuid) {
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "called-clash" || flags.resolved) return null;
    if (flags.shineBy) return null;

    const row = flags.responders?.find(responder => responder.uuid === actorUuid);
    if (!row || row.formula || row.shine) return null;

    const actor = await fromUuid(actorUuid);
    if (!actor || actor.system.shine?.used) return null;

    await actor.useShine();

    const responders = flags.responders.map(responder => responder.uuid === actorUuid
      ? { ...responder, shine: true }
      : responder);
    await message.update({
      content: await this.#renderCard({ ...flags, responders, shineBy: actorUuid }),
      [`flags.${SYS}.responders`]: responders,
      [`flags.${SYS}.shineBy`]: actorUuid
    });

    if (responders.every(responder => responder.formula || responder.shine)) {
      return this.#resolveAll(message, { responders });
    }
    return null;
  }

  /**
   * Roll the opposition once and every response pool together in one message.
   * A responder who ties the opposition rerolls their own pool; the opposition
   * total stays fixed so every row is compared against the same result.
   * @param {ChatMessage} message
   * @param {object} [options]
   * @param {object[]|null} [options.responders]  The just-updated rows, if known.
   * @returns {Promise<ChatMessage|null>}
   */
  static async #resolveAll(message, { responders = null } = {}) {
    if (!game.user.isGM) return null;
    const flags = message.flags?.[SYS];
    if (!flags || flags.card !== "called-clash" || flags.resolved) return null;
    const rowsToRoll = responders ?? flags.responders ?? [];
    if (!rowsToRoll.length || rowsToRoll.some(responder => !responder.formula && !responder.shine)) return null;

    const rolls = [];
    let oppositionTotal;
    let oppositionRoll = null;
    const fixed = flags.oppositionTotal !== null && flags.oppositionTotal !== undefined
      && Number.isFinite(Number(flags.oppositionTotal));
    if (fixed) {
      oppositionTotal = Math.trunc(Number(flags.oppositionTotal));
    } else {
      oppositionRoll = await evaluatePool(flags.oppositionFormula, null, game.users.activeGM ?? game.user);
      if (!oppositionRoll) return null;
      oppositionTotal = oppositionRoll.total;
      rolls.push(oppositionRoll);
    }

    const entries = [];
    for (const responder of rowsToRoll) {
      if (responder.shine) {
        entries.push({ ...responder, total: null, rerolls: 0, rollHTML: null });
        continue;
      }
      const actor = await fromUuid(responder.uuid);
      let roll = await evaluatePool(responder.formula, actor);
      if (!roll) return null;
      rolls.push(roll);
      let rerolls = 0;
      while (roll.total === oppositionTotal && rerolls < 20) {
        const next = await evaluatePool(responder.formula, actor);
        if (!next) return null;
        roll = next;
        rolls.push(roll);
        rerolls++;
      }
      entries.push({ ...responder, total: roll.total, rerolls, rollHTML: await roll.render() });
    }

    const rows = buildCalledClashRows(entries, oppositionTotal).map(row => ({
      ...row,
      canMarkSuccess: row.passed && !row.shine && !!row.skillId
    }));
    const wins = rows.filter(row => row.passed).length;

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.result, {
      label: flags.label,
      oppositionName: flags.oppositionName,
      oppositionFormula: flags.oppositionFormula,
      oppositionTotal,
      oppositionRollHTML: oppositionRoll ? await oppositionRoll.render() : null,
      rows,
      wins,
      allPassed: wins === rows.length,
      summary: game.i18n.format("CLASH.Called.Summary", { wins, total: rows.length })
    });

    const result = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker(),
      content,
      rolls,
      flags: {
        [SYS]: {
          card: "called-clash-result",
          resolves: message.id,
          oppositionTotal,
          markedSuccessRows: [],
          rows: rows.map(row => ({
            index: row.index,
            uuid: row.uuid,
            name: row.name,
            skillId: row.skillId ?? null,
            total: row.total,
            passed: row.passed,
            shine: row.shine
          }))
        }
      }
    });

    await message.update({
      content: await this.#renderCard({ ...flags, resolved: true }),
      [`flags.${SYS}.resolved`]: true
    });

    return result;
  }

  /** Render the pending/resolved state of the challenge card. */
  static async #renderCard(flags) {
    const rows = (flags.responders ?? []).map((responder, index) => ({
      ...responder,
      index,
      ready: !!responder.formula || !!responder.shine,
      canShine: !flags.shineBy && !responder.formula && !responder.shine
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
