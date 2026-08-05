import { CLASH } from "../config.mjs";
import { ClashRoller } from "./clash-roller.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

const SYS = "clash-system";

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
      deleteInjury: ClashCharacterSheet.#onDeleteInjury,
      restoreInjury: ClashCharacterSheet.#onRestoreInjury,
      setBurn: ClashCharacterSheet.#onSetBurn,
      takeBreak: ClashCharacterSheet.#onTakeBreak,
      coreRest: ClashCharacterSheet.#onCoreRest,
      useShine: ClashCharacterSheet.#onUseShine,
      resetShine: ClashCharacterSheet.#onResetShine,
      markSuccess: ClashCharacterSheet.#onMarkSuccess,
      breakthrough: ClashCharacterSheet.#onBreakthrough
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

    const injuries = system.injuries.map(injury => ({
      ...injury,
      severityLabel: game.i18n.localize(CLASH.injuries[injury.level].label),
      die: CLASH.injuries[injury.level].die,
      levelOptions: Object.entries(CLASH.injuries).map(([lvl, cfg]) => ({
        value: Number(lvl),
        label: `${game.i18n.localize(cfg.label)} (-${lvl})`,
        selected: Number(lvl) === injury.level
      }))
    }));

    const equipment = actor.items.filter(i => i.type === "equipment").sort((a, b) => a.name.localeCompare(b.name));

    return {
      ...context,
      actor,
      system,
      config: CLASH,
      isCharacter: actor.type === "character",
      isNPC: actor.type === "npc",
      editable: this.isEditable,
      attributes,
      injuries,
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
        canBreakthrough: (s.system.successes ?? 0) > 0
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
  _onRender(context, options) {
    super._onRender(context, options);
    this.#applyTabState();

    // Inline embedded-item property editing (level selects, etc.).
    for (const el of this.element.querySelectorAll("[data-item-property]")) {
      el.addEventListener("change", this.#onItemPropertyChange.bind(this));
    }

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
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /**
   * Convert index-keyed injury objects back into a proper array, merging with
   * existing rows so unrendered fields are preserved.
   * @override
   */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    const injuries = data.system?.injuries;
    if (injuries && !Array.isArray(injuries)) {
      const existing = this.actor.system.injuries;
      data.system.injuries = Object.values(injuries).map(row => {
        const current = existing.find(i => i.id === row.id) ?? {};
        return { ...current, ...row };
      });
    }
    return data;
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

  async #onItemPropertyChange(event) {
    const el = event.currentTarget;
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
    const attribute = target.closest("[data-attribute]")?.dataset.attribute;
    const die = target.dataset.die;
    if (!attribute || !die) return;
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
      content: `<p>${game.i18n.format("CLASH.ConfirmDelete", { name: item.name })}</p>`,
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
    const injuries = this.actor.system.injuries.map(i => ({ ...i }));
    injuries.push({ id: foundry.utils.randomID(), level: 1, description: "", stabilized: false });
    await this.actor.update({ "system.injuries": injuries });
  }

  static async #onDeleteInjury(event, target) {
    const id = target.closest("[data-injury-id]")?.dataset.injuryId;
    if (id) await this.actor.removeInjury(id);
  }

  static async #onRestoreInjury(event, target) {
    const id = target.closest("[data-injury-id]")?.dataset.injuryId;
    const injury = this.actor.system.injuries.find(i => i.id === id);
    if (!injury) return;

    const max = Math.min(injury.level, Math.floor(this.actor.system.burn.value / 2));
    if (max < 1) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.RestorationNoCharges"));
    }
    const content = `
      <p>${game.i18n.localize("CLASH.Burn.RestorationHint")}</p>
      <div class="form-group">
        <label>${game.i18n.localize("CLASH.Burn.RestorationLevels")}</label>
        <input type="number" name="levels" value="1" min="1" max="${max}" step="1"/>
      </div>`;
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Burn.restoration") },
      content,
      rejectClose: false,
      buttons: [
        {
          action: "restore",
          label: game.i18n.localize("CLASH.Burn.RestoreButton"),
          default: true,
          callback: (ev, button) => Number(button.form.elements.levels.value) || 1
        },
        { action: "cancel", label: game.i18n.localize("CLASH.Cancel"), callback: () => null }
      ]
    });
    if (!result || typeof result !== "number") return;
    await this.actor.restoreInjury(id, Math.clamp(result, 1, max));
  }

  static async #onSetBurn(event, target) {
    const index = Number(target.dataset.index);
    const current = this.actor.system.burn.value;
    const value = index === current ? index - 1 : index;
    await this.actor.update({ "system.burn.value": Math.clamp(value, 0, this.actor.system.burn.max) });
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
      rejectClose: false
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
    const delta = Number(target.dataset.delta) || 1;
    await item?.markSuccess(delta);
  }

  static async #onBreakthrough(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) await ClashRoller.breakthrough(this.actor, item);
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
