import { SYS } from "../constants.mjs";
import { expectedInitiative, groupOf, initiativeFormula, initiativePool } from "../initiative.mjs";

const TEMPLATE = `systems/${SYS}/templates/dialog/initiative-group-dialog.hbs`;

/**
 * The GM's Initiative Group dialog. Grouped combatants share one Initiative
 * roll and act one after another — a convenience for swarms of opponents or
 * minor characters, not a printed rule.
 */
export class InitiativeGroups {

  /**
   * Open the dialog to create or edit an initiative group.
   * @param {Combat} combat
   * @param {object} [options]
   * @param {string|null} [options.groupId]   An existing group to edit.
   * @param {string[]} [options.preselected]  Combatant ids to pre-check for a new group.
   * @returns {Promise<CombatantGroup|null>}  The saved group, or null if cancelled.
   */
  static async open(combat, { groupId = null, preselected = [] } = {}) {
    if (!game.user.isGM || !combat) return null;

    const editing = groupId ? combat.groups.get(groupId) : null;
    const checked = new Set(editing ? [...editing.members].map(member => member.id) : preselected);

    // Undefeated, ungrouped combatants (plus, when editing, this group's own members).
    const choices = combat.combatants.contents
      .filter(c => !c.isDefeated && (!groupOf(c) || groupOf(c) === editing))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
      .map(c => {
        const pool = initiativePool(c.actor);
        return {
          id: c.id,
          name: c.name,
          img: c.img,
          pool: initiativeFormula(pool),
          expected: expectedInitiative(pool),
          checked: checked.has(c.id)
        };
      });
    if (!choices.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.Initiative.NoCombatants"));
      return null;
    }

    const chosen = editing?.flags?.[SYS]?.roller ?? null;
    const defaultRoller = choices.find(c => c.checked && c.id === chosen)?.id
      ?? choices.filter(c => c.checked).sort((a, b) => b.expected - a.expected)[0]?.id
      ?? null;
    for (const choice of choices) choice.selected = choice.id === defaultRoller;

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, {
      choices,
      name: editing?.name ?? ""
    });
    const buttons = [{
      action: "save",
      label: game.i18n.localize("CLASH.Initiative.GroupSave"),
      icon: "fa-solid fa-check",
      default: true,
      callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
    }];
    if (editing) {
      buttons.push({
        action: "ungroup",
        label: game.i18n.localize("CLASH.Initiative.GroupUngroup"),
        icon: "fa-solid fa-link-slash",
        callback: () => "ungroup"
      });
    }
    buttons.push({
      action: "cancel",
      label: game.i18n.localize("CLASH.Cancel"),
      icon: "fa-solid fa-times",
      callback: () => null
    });

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Initiative.GroupTitle"), icon: "fa-solid fa-layer-group" },
      position: { width: 480 },
      classes: ["clash", "clash-secret-dialog"],
      content,
      rejectClose: false,
      render: (event, dialog) => this.#syncRoller(dialog.element),
      buttons
    });

    if (result === "ungroup") return combat.disbandInitiativeGroup(editing.id);
    if (!result || typeof result !== "object") return null;

    const members = (Array.isArray(result.members) ? result.members : [result.members]).filter(Boolean);
    if (members.length < 2) {
      ui.notifications.warn(game.i18n.localize("CLASH.Initiative.GroupNeedTwo"));
      return this.open(combat, { groupId, preselected: members });
    }
    return combat.setInitiativeGroup(members, {
      groupId,
      name: String(result.name ?? ""),
      rollerId: result.roller || null
    });
  }

  /**
   * Keep "Rolls with" limited to checked members. When the chosen member is
   * unchecked, fall back to the checked member with the strongest pool.
   * @param {HTMLElement} element  The dialog's element.
   */
  static #syncRoller(element) {
    const form = element.querySelector("form") ?? element;
    const select = form.querySelector("[name='roller']");
    const boxes = [...form.querySelectorAll("[name='members']")];
    if (!select || !boxes.length) return;

    const sync = () => {
      const checked = new Set(boxes.filter(box => box.checked).map(box => box.value));
      for (const option of select.options) option.disabled = !!option.value && !checked.has(option.value);
      if (select.selectedOptions[0]?.disabled) {
        const best = [...select.options]
          .filter(option => !option.disabled)
          .sort((a, b) => Number(b.dataset.expected) - Number(a.dataset.expected))[0];
        select.value = best?.value ?? "";
      }
    };
    form.addEventListener("change", sync);
    sync();
  }
}
