import { CLASH } from "../config.mjs";
import { attributeRoll } from "../dice-appearance.mjs";

const SYS = "clash-system";
const TEMPLATES = {
  dialog: `systems/${SYS}/templates/dialog/secret-clash-dialog.hbs`,
  card: `systems/${SYS}/templates/chat/secret-clash-card.hbs`
};
const DEFAULT_ATTRIBUTE = "acuity";

/** Build a dice-pool formula from a count, die size and flat modifier. */
export function poolFormula(count, die, modifier = 0) {
  const dice = Math.max(1, Math.trunc(Number(count) || 1));
  let formula = `${dice}${die}`;
  const flat = Math.trunc(Number(modifier) || 0);
  if (flat > 0) formula += ` + ${flat}`;
  else if (flat < 0) formula += ` - ${Math.abs(flat)}`;
  return formula;
}

/** The untrained pool a character rolls for an attribute, minus injury. */
export function actorPoolFormula(die, penalty = 0) {
  const injury = Math.max(0, Math.trunc(Number(penalty) || 0));
  return poolFormula(1, die, -injury);
}

/**
 * Compare each rolled character to the opposition and order the table.
 * Ties are resolved before this point; a row passes only by beating the total.
 * @param {object[]} entries  `{ actorUuid, name, img, formula, total, rerolls }`
 * @param {number} oppositionTotal
 * @returns {object[]} rows sorted by total (desc), then name
 */
export function buildSecretClashRows(entries, oppositionTotal) {
  const threshold = Number(oppositionTotal) || 0;
  return entries
    .map(entry => {
      const margin = entry.total - threshold;
      return {
        ...entry,
        margin,
        marginLabel: margin > 0 ? `+${margin}` : String(margin),
        passed: margin > 0
      };
    })
    .sort((a, b) => (b.total - a.total) || a.name.localeCompare(b.name))
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

/**
 * The secret (GM-only) CLASH of Chapter 3: the GM rolls both sides without the
 * players seeing the dice. One attribute is chosen for the tested characters;
 * each rolls that attribute untrained, and a single GM-defined pool opposes them.
 */
export class SecretClash {

  /**
   * Open the GM configuration dialog and run the Secret CLASH.
   * @returns {Promise<ChatMessage|null>}
   */
  static async open() {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Secret.NotGM"));
      return null;
    }

    const characters = game.actors
      .filter(actor => actor.type === "character")
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!characters.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.Secret.NoCharacters"));
      return null;
    }

    const rows = characters.map(actor => {
      const attributes = Object.fromEntries(
        Object.keys(CLASH.attributes).map(key => [key, actor.system.attributes?.[key] ?? "d4"])
      );
      const penalty = actor.system.injuryPenalty ?? 0;
      return {
        uuid: actor.uuid,
        name: actor.name,
        img: actor.img,
        playerOwned: game.users.some(user => !user.isGM && actor.testUserPermission(user, "OWNER")),
        attributes,
        penalty,
        pool: actorPoolFormula(attributes[DEFAULT_ATTRIBUTE], penalty)
      };
    });

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.dialog, {
      characters: rows,
      attributes: Object.entries(CLASH.attributes).map(([key, label]) => ({
        key,
        label: game.i18n.localize(label),
        selected: key === DEFAULT_ATTRIBUTE
      })),
      dieSteps: CLASH.dieSteps,
      defaultPool: poolFormula(3, "d8")
    });

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Secret.Title"), icon: "fa-solid fa-user-secret" },
      position: { width: 620 },
      classes: ["clash", "clash-secret-dialog"],
      content,
      rejectClose: false,
      render: (event, dialog) => this.#activateDialog(dialog.element, rows),
      buttons: [
        {
          action: "roll",
          label: game.i18n.localize("CLASH.Secret.Roll"),
          icon: "fa-solid fa-dice",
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
      ui.notifications.warn(game.i18n.localize("CLASH.Secret.NoActors"));
      return null;
    }

    return this.run({
      actorUuids: selected,
      attribute: Object.hasOwn(CLASH.attributes, result.attribute) ? result.attribute : DEFAULT_ATTRIBUTE,
      count: Math.clamp(Number(result.count) || 3, 1, 12),
      die: CLASH.dieSteps.includes(result.die) ? result.die : "d8",
      modifier: Math.trunc(Number(result.modifier) || 0),
      label: String(result.label ?? "").trim()
    });
  }

  /**
   * Roll the opposition once, then each selected character's untrained pool.
   * A character who ties the opposition rerolls their own pool; the opposition
   * total stays fixed so every row is compared against the same result.
   * @param {object} options
   * @param {string[]} options.actorUuids
   * @param {string} options.attribute
   * @param {number} options.count
   * @param {string} options.die
   * @param {number} [options.modifier]
   * @param {string} [options.label]
   * @returns {Promise<ChatMessage|null>}
   */
  static async run({ actorUuids, attribute, count, die, modifier = 0, label = "" }) {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Secret.NotGM"));
      return null;
    }

    const uuids = Array.isArray(actorUuids) ? actorUuids : [actorUuids];
    const actors = (await Promise.all(uuids.filter(Boolean).map(uuid => fromUuid(uuid))))
      .filter(actor => actor?.type === "character");
    if (!actors.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.Secret.NoActors"));
      return null;
    }

    const safeAttribute = Object.hasOwn(CLASH.attributes, attribute) ? attribute : DEFAULT_ATTRIBUTE;
    const safeDie = CLASH.dieSteps.includes(die) ? die : "d8";
    const oppositionFormula = poolFormula(Math.clamp(Number(count) || 3, 1, 12), safeDie, modifier);
    const oppositionRoll = await new Roll(oppositionFormula).evaluate();
    const oppositionTotal = oppositionRoll.total;
    const rolls = [oppositionRoll];
    const entries = [];

    for (const actor of actors) {
      const actorDie = actor.system.attributes?.[safeAttribute] ?? "d4";
      const formula = actorPoolFormula(actorDie, actor.system.injuryPenalty ?? 0);

      let roll = await attributeRoll(new Roll(formula), actor).evaluate();
      let rerolls = 0;
      let guard = 0;
      while (roll.total === oppositionTotal && guard++ < 20) {
        roll = await attributeRoll(new Roll(formula), actor).evaluate();
        rerolls++;
      }

      rolls.push(roll);
      entries.push({
        actorUuid: actor.uuid,
        name: actor.name,
        img: actor.img,
        formula,
        total: roll.total,
        rerolls
      });
    }

    const rows = buildSecretClashRows(entries, oppositionTotal);
    const passed = rows.filter(row => row.passed).length;

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.card, {
      label,
      attributeLabel: game.i18n.localize(CLASH.attributes[safeAttribute]),
      opposition: { formula: oppositionFormula, total: oppositionTotal },
      rows,
      passed,
      summary: game.i18n.format("CLASH.Secret.Summary", { passed, total: rows.length })
    });

    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker(),
      content,
      rolls,
      flags: {
        [SYS]: {
          card: "secret",
          attribute: safeAttribute,
          oppositionFormula,
          oppositionTotal,
          actors: rows.map(row => ({
            uuid: row.actorUuid,
            total: row.total,
            passed: row.passed,
            rerolls: row.rerolls
          }))
        }
      }
    }, { messageMode: "gm" });
  }

  /** Keep the opposition preview and each character's pool in sync with the form. */
  static #activateDialog(element, rows) {
    const form = element.querySelector("form") ?? element;
    const byUuid = new Map(rows.map(row => [row.uuid, row]));

    const update = () => {
      const attribute = form.querySelector("[name='attribute']")?.value ?? DEFAULT_ATTRIBUTE;
      const count = Number(form.querySelector("[name='count']")?.value) || 1;
      const die = form.querySelector("[name='die']")?.value ?? "d8";
      const modifier = Number(form.querySelector("[name='modifier']")?.value) || 0;

      const preview = form.querySelector("[data-pool-preview]");
      if (preview) preview.textContent = poolFormula(count, die, modifier);

      for (const span of form.querySelectorAll("[data-secret-pool]")) {
        const row = byUuid.get(span.dataset.uuid);
        if (row) span.textContent = actorPoolFormula(row.attributes[attribute] ?? "d4", row.penalty);
      }
    };

    form.addEventListener("change", update);
    form.addEventListener("input", update);
    update();
  }
}
