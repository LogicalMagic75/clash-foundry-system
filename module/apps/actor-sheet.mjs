import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { eligibleRestorationCasters, maxRestorationLevels } from "../burns.mjs";
import { CREATION_SKILL_COUNT } from "../creation.mjs";
import { escapeHTML } from "../utils.mjs";
import { ClashRoller } from "./clash-roller.mjs";
import { CharacterWizard } from "./character-wizard.mjs";
import { NpcWizard } from "./npc-wizard.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;


/**
 * The CLASH character sheet (ApplicationV2).
 */
export class ClashCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["clash", "actor-sheet"],
    position: { width: 880, height: 820 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      changeTab: ClashCharacterSheet.#onChangeTab,
      editImage: ClashCharacterSheet.#onEditImage,
      setDie: ClashCharacterSheet.#onSetDie,
      rollSkill: ClashCharacterSheet.#onRollSkill,
      rollUntrained: ClashCharacterSheet.#onRollUntrained,
      createSkill: ClashCharacterSheet.#onCreateSkill,
      createEquipment: ClashCharacterSheet.#onCreateEquipment,
      editItem: ClashCharacterSheet.#onEditItem,
      deleteItem: ClashCharacterSheet.#onDeleteItem,
      toggleEquip: ClashCharacterSheet.#onToggleEquip,
      useItem: ClashCharacterSheet.#onUseItem,
      addInjury: ClashCharacterSheet.#onAddInjury,
      clearInjury: ClashCharacterSheet.#onClearInjury,
      restoreInjury: ClashCharacterSheet.#onRestoreInjury,
      setBurn: ClashCharacterSheet.#onSetBurn,
      takeBreak: ClashCharacterSheet.#onTakeBreak,
      coreRest: ClashCharacterSheet.#onCoreRest,
      useShine: ClashCharacterSheet.#onUseShine,
      resetShine: ClashCharacterSheet.#onResetShine,
      markSuccess: ClashCharacterSheet.#onMarkSuccess,
      breakthrough: ClashCharacterSheet.#onBreakthrough,
      openCreationWizard: ClashCharacterSheet.#onOpenCreationWizard,
      reopenCreationWizard: ClashCharacterSheet.#onReopenCreationWizard,
      openNpcWizard: ClashCharacterSheet.#onOpenNpcWizard,
      toggleCreationMode: ClashCharacterSheet.#onToggleCreationMode
    }
  };

  static PARTS = {
    header: { template: `systems/${SYS}/templates/actor/header.hbs` },
    nav: { template: `systems/${SYS}/templates/actor/nav.hbs` },
    main: { template: `systems/${SYS}/templates/actor/main.hbs` },
    status: { template: `systems/${SYS}/templates/actor/status.hbs` },
    gear: { template: `systems/${SYS}/templates/actor/gear.hbs` },
    advancement: { template: `systems/${SYS}/templates/actor/advancement.hbs` },
    bio: { template: `systems/${SYS}/templates/actor/bio.hbs` }
  };

  /** The tabs available on this sheet. */
  static SHEET_TABS = ["main", "status", "gear", "advancement", "bio"];

  tabGroups = { primary: "main" };

  /* -------------------------------------------- */
  /*  Context                                     */
  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const system = actor.system;
    const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;

    const skills = actor.skills;
    const attributes = Object.entries(CLASH.attributes).map(([key, label]) => {
      const die = system.attributes[key];
      return {
        key,
        label: game.i18n.localize(label),
        die,
        rank: game.i18n.localize(CLASH.dieRanks[die]),
        slots: system.slots[key],
        overSlots: system.slots[key].used > system.slots[key].max,
        dieOptions: CLASH.dieSteps.map(step => ({
          value: step,
          number: step.slice(1),
          selected: step === die
        })),
        skills: skills.filter(s => s.system.attribute === key)
      };
    });

    const injuryLevel = system.injury.level ?? 0;
    const injury = {
      level: injuryLevel,
      stabilized: system.injury.stabilized !== false,
      severityLabel: system.injuryLabelKey ? game.i18n.localize(system.injuryLabelKey) : game.i18n.localize("CLASH.Injury.NoneShort"),
      die: system.injuryDie,
      needsStabilization: system.needsStabilization,
      levelOptions: [
        { value: 0, label: game.i18n.localize("CLASH.Injury.NoneShort"), selected: injuryLevel === 0 },
        ...Object.entries(CLASH.injuries).map(([lvl, cfg]) => ({
          value: Number(lvl),
          label: `${game.i18n.localize(cfg.label)} (-${lvl})`,
          selected: Number(lvl) === injuryLevel
        }))
      ]
    };
    // Preserve levels above 6 from legacy accumulation so the select still shows a value.
    if (injuryLevel > 6 && !injury.levelOptions.some(o => o.selected)) {
      injury.levelOptions.push({
        value: injuryLevel,
        label: `${game.i18n.localize("CLASH.Injury.lethal")} (-${injuryLevel})`,
        selected: true
      });
    }

    const equipment = actor.items.filter(i => i.type === "equipment").sort((a, b) => a.name.localeCompare(b.name));
    // Finished only when the wizard (or GM) flagged it AND the six starting skills exist;
    // a character with fewer than the allowed skills is still unfinished.
    const creationFinished = system.creationComplete === true && skills.length >= CREATION_SKILL_COUNT;

    return {
      ...context,
      actor,
      system,
      config: CLASH,
      isCharacter: actor.type === "character",
      isNPC: actor.type === "npc",
      editable: this.isEditable,
      isGM: game.user.isGM,
      creationMode: actor.getFlag("clash-system", "creationMode") === true,
      showCreationWizard: actor.type === "character" && this.isEditable && !creationFinished,
      canReopenCreationWizard: actor.type === "character" && game.user.isGM && creationFinished,
      attributes,
      injury,
      injuryPenalty: system.injuryPenalty,
      dead: system.dead,
      burnPips: Array.fromRange(system.burn.max, 1).map(i => ({ index: i, filled: i <= system.burn.value })),
      equipped: equipment.filter(i => i.system.equipped),
      inventory: equipment.filter(i => !i.system.equipped),
      equippedCount: equipment.filter(i => i.system.equipped).length,
      maxEquipped: CLASH.maxEquipped,
      advancementSkills: skills.map(s => ({
        item: s,
        pool: `${s.system.level}${actor.attributeDie(s.system.attribute)}`,
        canBreakthrough: Boolean(s.system.success) && !s.system.breakthrough
      })),
      powerLevels: actor.type === "npc"
        ? Object.entries(CLASH.powerLevels).map(([key, cfg]) => ({
            value: key,
            label: `${game.i18n.localize(cfg.label)} (${cfg.die}, ${cfg.points} ${game.i18n.localize("CLASH.NPC.Points")})`,
            selected: key === system.powerLevel
          }))
        : null,
      enrichedBiography: await TextEditorImpl.enrichHTML(system.biography, { relativeTo: actor, secrets: actor.isOwner }),
      enrichedNotes: await TextEditorImpl.enrichHTML(system.notes, { relativeTo: actor, secrets: actor.isOwner }),
      systemFields: system.schema.fields,
      tabs: this.constructor.SHEET_TABS.map(id => ({
        id,
        label: game.i18n.localize(`CLASH.Tabs.${id}`),
        active: this.tabGroups.primary === id
      }))
    };
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @override */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    // Delegate inline embedded-item property editing (level selects, etc.) once
    // on the sheet element so re-renders never accumulate duplicate listeners.
    this.element.addEventListener("change", event => {
      const el = event.target.closest?.("[data-item-property]");
      if (el && this.element.contains(el)) this.#onItemPropertyChange(el);
    });
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    this.#applyTabState();

    // Drag and drop for items.
    if (this.isEditable) {
      new foundry.applications.ux.DragDrop.implementation({
        dragSelector: "[data-drag]",
        dropSelector: null,
        callbacks: {
          dragstart: this.#onDragStart.bind(this),
          drop: this.#onDrop.bind(this)
        }
      }).bind(this.element);
    }
  }

  /** Show only the active tab's panel. */
  #applyTabState() {
    const active = this.tabGroups.primary;
    for (const el of this.element.querySelectorAll("[data-tab-panel]")) {
      el.classList.toggle("active", el.dataset.tabPanel === active);
    }
    for (const el of this.element.querySelectorAll("nav.clash-tabs [data-tab]")) {
      el.classList.toggle("active", el.dataset.tab === active);
    }
  }

  /* -------------------------------------------- */
  /*  Drag and Drop                               */
  /* -------------------------------------------- */

  #onDragStart(event) {
    const row = event.currentTarget.closest("[data-item-id]");
    const item = this.actor.items.get(row?.dataset.itemId);
    if (!item) return;
    event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
  }

  async #onDrop(event) {
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item") return;
    const item = await Item.implementation.fromDropData(data);
    if (!item || item.parent === this.actor) return;
    if (!["skill", "equipment"].includes(item.type)) return;
    await this.actor.createEmbeddedDocuments("Item", [item.toObject()]);
  }

  /* -------------------------------------------- */
  /*  Inline Item Editing                         */
  /* -------------------------------------------- */

  async #onItemPropertyChange(el) {
    const row = el.closest("[data-item-id]");
    const item = this.actor.items.get(row?.dataset.itemId);
    if (!item) return;
    let value = el.value;
    if (el.type === "checkbox") value = el.checked;
    else if (el.dataset.dtype === "Number" || el.type === "number") value = Number(value);
    await item.update({ [el.dataset.itemProperty]: value });
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onChangeTab(event, target) {
    this.tabGroups.primary = target.dataset.tab;
    this.#applyTabState();
  }

  static #onEditImage(event, target) {
    const attr = target.dataset.edit ?? "img";
    const current = foundry.utils.getProperty(this.document, attr);
    const fp = new foundry.applications.apps.FilePicker.implementation({
      type: "image",
      current,
      callback: path => this.document.update({ [attr]: path })
    });
    return fp.browse();
  }

  static async #onSetDie(event, target) {
    if (!this.isEditable) return;
    const attribute = target.closest("[data-attribute]")?.dataset.attribute;
    const die = target.dataset.die;
    if (!attribute || !CLASH.dieSteps.includes(die)) return;
    if (this.actor.system.attributes[attribute] === die) return;
    await this.actor.update({ [`system.attributes.${attribute}`]: die });
  }

  static async #onRollSkill(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (!item) return;
    if (!item.system.isRollable) {
      return ui.notifications.info(game.i18n.localize("CLASH.Warn.EmpowerNotRollable"));
    }
    return ClashRoller.performAction(this.actor, { skill: item });
  }

  static async #onRollUntrained(event, target) {
    const attribute = target.closest("[data-attribute]")?.dataset.attribute;
    return ClashRoller.performAction(this.actor, { attribute });
  }

  static async #onCreateSkill(event, target) {
    const attribute = target.dataset.attribute ?? "force";
    const created = await Item.implementation.create({
      name: game.i18n.localize("CLASH.Skill.New"),
      type: "skill",
      system: { attribute }
    }, { parent: this.actor });
    created?.sheet.render(true);
  }

  static async #onCreateEquipment() {
    const created = await Item.implementation.create({
      name: game.i18n.localize("CLASH.Equipment.New"),
      type: "equipment"
    }, { parent: this.actor });
    created?.sheet.render(true);
  }

  static #onEditItem(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    item?.sheet.render(true);
  }

  static async #onDeleteItem(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (!item) return;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Delete") },
      content: `<p>${game.i18n.format("CLASH.ConfirmDelete", { name: escapeHTML(item.name) })}</p>`,
      rejectClose: false
    });
    if (confirmed) await item.delete();
  }

  static async #onToggleEquip(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    await item?.toggleEquipped();
  }

  static async #onUseItem(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    await item?.use();
  }

  static async #onAddInjury() {
    await this.actor.addInjury(1);
  }

  static async #onClearInjury() {
    if ((this.actor.system.injury.level ?? 0) <= 0) return;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Injury.Clear") },
      content: `<p>${game.i18n.localize("CLASH.Injury.ClearConfirm")}</p>`,
      rejectClose: false
    });
    if (confirmed) await this.actor.clearInjury();
  }

  static async #onRestoreInjury() {
    const level = this.actor.system.injury.level ?? 0;
    if (level <= 0) return;

    const editableActors = game.actors.filter(a =>
      (a.type === "character" || a.type === "npc") && a.canUserModify(game.user, "update")
    );
    const selfCandidate = this.actor.canUserModify(game.user, "update") ? this.actor : null;
    const { casters, defaultCaster } = eligibleRestorationCasters(selfCandidate, editableActors);
    if (!casters.length) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.RestorationNoCaster"));
    }

    const initialBurn = defaultCaster?.system.burn?.value ?? 0;
    const initialMax = maxRestorationLevels(level, initialBurn);
    if (initialMax < 1) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.RestorationNoCharges"));
    }

    const casterOptions = casters.map(caster => {
      const burn = caster.system.burn?.value ?? 0;
      return {
        uuid: caster.uuid,
        name: caster.name,
        burn,
        maxLevels: maxRestorationLevels(level, burn),
        selected: caster === defaultCaster
      };
    });

    const content = await foundry.applications.handlebars.renderTemplate(
      `systems/${SYS}/templates/dialog/restoration-dialog.hbs`,
      { casterOptions, initialMax }
    );

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Burn.restoration") },
      content,
      rejectClose: false,
      render: (event, dialog) => {
        const form = dialog.element.querySelector("form") ?? dialog.element;
        const select = form.querySelector("[name='casterUuid']");
        const levelsInput = form.querySelector("[name='levels']");
        const hintEl = form.querySelector("[data-restoration-cost-hint]");
        const restoreBtn = form.querySelector("button[data-action='restore']");
        const sync = () => {
          const opt = select?.selectedOptions?.[0];
          const max = Number(opt?.dataset.maxLevels) || 0;
          const burn = Number(opt?.dataset.burn) || 0;
          if (levelsInput) {
            levelsInput.max = String(Math.max(1, max));
            levelsInput.disabled = max < 1;
            const clamped = max < 1 ? 0 : Math.clamp(Math.trunc(Number(levelsInput.value) || 1), 1, max);
            if (max >= 1) levelsInput.value = String(clamped);
          }
          if (restoreBtn) restoreBtn.disabled = max < 1;
          if (hintEl) {
            if (max < 1) {
              hintEl.textContent = game.i18n.localize("CLASH.Warn.RestorationNoCharges");
              hintEl.classList.add("clash-hint-invalid");
            } else {
              const levels = Math.clamp(Math.trunc(Number(levelsInput?.value) || 1), 1, max);
              hintEl.textContent = game.i18n.format("CLASH.Burn.RestorationCostPreview", {
                cost: levels * 2,
                available: burn
              });
              hintEl.classList.remove("clash-hint-invalid");
            }
          }
        };
        select?.addEventListener("change", sync);
        levelsInput?.addEventListener("input", sync);
        levelsInput?.addEventListener("change", sync);
        sync();
      },
      buttons: [
        {
          action: "restore",
          label: game.i18n.localize("CLASH.Burn.RestoreButton"),
          default: true,
          callback: (ev, button) => ({
            casterUuid: button.form.elements.casterUuid?.value ?? defaultCaster.uuid,
            levels: Math.trunc(Number(button.form.elements.levels?.value) || 1)
          })
        },
        { action: "cancel", label: game.i18n.localize("CLASH.Cancel"), callback: () => null }
      ]
    });
    if (!result || typeof result !== "object") return;

    const healer = await fromUuid(result.casterUuid);
    if (!healer) return;
    const max = maxRestorationLevels(level, healer.system.burn?.value ?? 0);
    if (max < 1) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.RestorationNoCharges"));
    }
    await this.actor.restoreInjury(Math.clamp(result.levels, 1, max), { healer });
  }

  static async #onSetBurn(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    if (!Number.isInteger(index) || index < 1) return;
    const current = this.actor.system.burn.value;
    const max = this.actor.system.burn.max;
    const next = index === current ? index - 1 : index;
    await this.actor.update({ "system.burn.value": Math.clamp(next, 0, max) });
  }

  static async #onTakeBreak() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Rest.Break") },
      content: `<p>${game.i18n.localize("CLASH.Rest.BreakConfirm")}</p>`,
      rejectClose: false
    });
    if (confirmed) await this.actor.takeBreak();
  }

  static async #onCoreRest() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Rest.CoreRest") },
      content: `<p>${game.i18n.localize("CLASH.Rest.CoreRestConfirm")}</p>`,
      rejectClose: false,
      // V14's confirm helper makes No the default; make Enter confirm the rest.
      no: { default: false }
    });
    if (confirmed) await this.actor.coreRest();
  }

  static async #onUseShine() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Shine.Title") },
      content: `<p>${game.i18n.localize("CLASH.Shine.Confirm")}</p>`,
      rejectClose: false
    });
    if (confirmed) await this.actor.useShine();
  }

  static async #onResetShine() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Shine.Reset") },
      content: `<p>${game.i18n.localize("CLASH.Shine.ResetConfirm")}</p>`,
      rejectClose: false
    });
    if (confirmed) await this.actor.update({ "system.shine.used": false });
  }

  static async #onMarkSuccess(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) await item.markSuccess(!item.system.success);
  }

  static async #onBreakthrough(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) await ClashRoller.breakthrough(this.actor, item);
  }

  static async #onOpenCreationWizard() {
    await CharacterWizard.open(this.actor);
  }

  static async #onReopenCreationWizard() {
    if (!game.user.isGM) return;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Creation.Title") },
      content: `<p>${game.i18n.localize("CLASH.Creation.ReopenConfirm")}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;
    await this.actor.update({ "system.creationComplete": false });
    await CharacterWizard.open(this.actor);
  }

  static async #onOpenNpcWizard() {
    if (!game.user.isGM) return;
    await NpcWizard.open(this.actor);
  }

  static async #onToggleCreationMode(event, target) {
    if (!game.user.isGM) return;
    await this.actor.setFlag("clash-system", "creationMode", target.checked === true);
  }
}

/**
 * NPC sheet: same layout without Shine or Advancement.
 */
export class ClashNpcSheet extends ClashCharacterSheet {
  static PARTS = {
    header: { template: `systems/${SYS}/templates/actor/header.hbs` },
    nav: { template: `systems/${SYS}/templates/actor/nav.hbs` },
    main: { template: `systems/${SYS}/templates/actor/main.hbs` },
    status: { template: `systems/${SYS}/templates/actor/status.hbs` },
    gear: { template: `systems/${SYS}/templates/actor/gear.hbs` },
    bio: { template: `systems/${SYS}/templates/actor/bio.hbs` }
  };

  static SHEET_TABS = ["main", "status", "gear", "bio"];
}
