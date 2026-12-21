/**
 * The GM dialog that defines opposition: a defending actor, a task pool,
 * or an unopposed roll, plus the task-pool builder both flows share.
 */
import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";

const TEMPLATE = `systems/${SYS}/templates/dialog/opposition-dialog.hbs`;

export class OppositionDialog {

  /**
   * Ask the GM how to oppose an open pool: a defending actor, a task pool, or
   * (when allowed) letting the roll stand unopposed.
   * @param {object} [options]
   * @param {boolean} [options.allowUnopposed=true]
   * @returns {Promise<{kind: "actor", actor: Actor}|{kind: "task", opposition: object}|{kind: "unopposed"}|null>}
   */
  static async promptChoice({ allowUnopposed = true } = {}) {
    const actors = game.actors
      .filter(actor => actor.type === "character" || actor.type === "npc")
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === "character" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    const gmTarget = game.user.targets?.first?.()?.actor ?? null;
    const defaultActor = actors.find(actor => actor === gmTarget) ?? actors[0] ?? null;
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, {
      hasActors: actors.length > 0,
      actorSelected: !!defaultActor,
      taskSelected: !defaultActor,
      allowUnopposed,
      actors: actors.map(actor => ({
        uuid: actor.uuid,
        name: actor.name,
        typeLabel: game.i18n.localize(`TYPES.Actor.${actor.type}`),
        selected: actor === defaultActor
      })),
      dieSteps: CLASH.dieSteps.map(die => ({ value: die, selected: die === "d8" }))
    });
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Opposition.Title"), icon: "fa-solid fa-scale-balanced" },
      position: { width: 420 },
      classes: ["clash", "clash-roll-dialog"],
      content,
      rejectClose: false,
      render: (event, dialog) => this.#activateOppositionDialog(dialog.element),
      buttons: [
        {
          action: "ok",
          label: game.i18n.localize("CLASH.Opposition.Confirm"),
          icon: "fa-solid fa-dice",
          default: true,
          callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
        },
        { action: "cancel", label: game.i18n.localize("CLASH.Cancel"), icon: "fa-solid fa-times", callback: () => null }
      ]
    });
    if (!result || typeof result !== "object") return null;

    const mode = result.mode;
    if (mode === "actor") {
      const actor = result.actorUuid ? await fromUuid(result.actorUuid) : null;
      if (!actor) {
        ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
        return null;
      }
      return { kind: "actor", actor };
    }
    if (mode === "unopposed" && allowUnopposed) return { kind: "unopposed" };
    return { kind: "task", opposition: this.#taskPoolFromData(result) };
  }

  /** Toggle the opposition dialog panels for the selected mode. */
  static #activateOppositionDialog(element) {
    const form = element.querySelector("form") ?? element;
    const update = () => {
      const mode = form.querySelector("[name='mode']")?.value ?? "task";
      for (const panel of form.querySelectorAll("[data-mode-panel]")) {
        panel.classList.toggle("hidden", panel.dataset.modePanel !== mode);
      }
    };
    form.addEventListener("change", update);
    form.addEventListener("input", update);
    update();
  }

  /** GM dialog defining an opposing task pool for an untargeted Group CLASH. */
  static async promptTaskPool() {
    const dieOptions = CLASH.dieSteps
      .map(d => `<option value="${d}" ${d === "d8" ? "selected" : ""}>${d}</option>`)
      .join("");
    const content = `
      <p class="hint">${game.i18n.localize("CLASH.Group.TaskHint")}</p>
      <div class="form-group">
        <label>${game.i18n.localize("CLASH.Group.TaskDice")}</label>
        <input type="number" name="count" value="3" min="1" max="12" step="1"/>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("CLASH.Group.TaskDie")}</label>
        <select name="die">${dieOptions}</select>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("CLASH.Roll.Situational")}</label>
        <input type="number" name="modifier" value="0" step="1"/>
      </div>`;
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Group.TaskTitle"), icon: "fa-solid fa-mountain" },
      position: { width: 360 },
      classes: ["clash"],
      content,
      rejectClose: false,
      buttons: [
        {
          action: "ok",
          label: game.i18n.localize("CLASH.Group.Resolve"),
          icon: "fa-solid fa-dice",
          default: true,
          callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
        },
        { action: "cancel", label: game.i18n.localize("CLASH.Cancel"), callback: () => null }
      ]
    });
    if (!result || typeof result !== "object") return null;
    return this.#taskPoolFromData(result);
  }

  /** Build a task-pool opposition object from dialog/form data. */
  static #taskPoolFromData(result) {
    const count = Math.clamp(Number(result.count) || 3, 1, 12);
    const die = CLASH.dieSteps.includes(result.die) ? result.die : "d8";
    const modifier = Math.trunc(Number(result.modifier) || 0);
    let formula = `${count}${die}`;
    if (modifier !== 0) formula += modifier > 0 ? ` + ${modifier}` : ` - ${Math.abs(modifier)}`;
    return {
      name: game.i18n.localize("CLASH.Group.TheTask"),
      skillName: null,
      formula,
      die
    };
  }
}
