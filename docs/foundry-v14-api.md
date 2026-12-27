# Foundry VTT V14 Reference Patterns

**Scope:** Foundry API usage only. Game rules belong to the Core Rules PDF and `clash-rules-reference.md`; code architecture belongs to `clash-system-white-paper.md`.

**Authority:** the official Foundry V14 API docs (https://foundryvtt.com/api/). This file is a quick reference to the V14-safe patterns already used in this repository. Every snippet is condensed from working code and names its source file. If a snippet and the source differ, copy the source. The standards are in `AGENTS.md` §2; do not reintroduce legacy (pre-V13) APIs.

## 1. Data models: `foundry.abstract.TypeDataModel`
Source: `module/data/actor-base.mjs`, `module/data/npc.mjs`

```javascript
const fields = foundry.data.fields;

export class ClashActorBase extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      attributes: new fields.SchemaField({
        force: new fields.StringField({ required: true, initial: "d4", choices: CLASH.dieSteps })
        // ...one StringField per attribute
      }),
      burn: new fields.SchemaField({
        value: new fields.NumberField({ required: true, integer: true, min: 0, initial: CLASH.maxBurnCharges }),
        max: new fields.NumberField({ required: true, integer: true, min: 0, initial: CLASH.maxBurnCharges })
      }),
      biography: new fields.HTMLField()
    };
  }

  /** @override — reshape old saved data when a field is renamed or removed. */
  static migrateData(source) {
    source = super.migrateData(source);
    return source;
  }

  /** @override — values computed on every prepare. Never persist these. */
  prepareDerivedData() {
    super.prepareDerivedData();
    this.injuryPenalty = this.injury?.level ?? 0;
  }
}
```

- `choices` hold `lang/en.json` keys, resolved with `game.i18n.localize` at render time.
- A subtype adds fields by spreading the parent schema: `return { ...super.defineSchema(), powerLevel: new fields.StringField({ ... }) };`

## 2. Sheets: `HandlebarsApplicationMixin(ActorSheetV2)`
Source: `module/apps/actor-sheet.mjs`

```javascript
const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

export class ClashCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["clash", "actor-sheet"],
    position: { width: 880, height: 820 },
    window: { resizable: true },
    form: { submitOnChange: true },            // inputs named system.<field> save on change
    actions: {                                 // data-action="rollSkill" -> static handler
      rollSkill: ClashCharacterSheet.#onRollSkill
    }
  };

  static PARTS = {
    header: { template: "systems/clash-system/templates/actor/header.hbs" }
    // ...one entry per rendered part
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return { ...context, actor: this.actor, system: this.actor.system };
  }

  /** @override — delegate once on the sheet element so re-renders never duplicate listeners. */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("change", event => {
      const el = event.target.closest?.("[data-item-property]");
      if (el && this.element.contains(el)) this.#onItemPropertyChange(el);
    });
  }

  // Inside a static action handler, `this` is the sheet instance.
  static async #onRollSkill(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) return ClashRoller.performAction(this.actor, { skill: item });
  }
}
```

## 3. Dialogs: `DialogV2`
Source: `module/apps/clash-roller.mjs`, `module/apps/actor-sheet.mjs`

```javascript
const content = await foundry.applications.handlebars.renderTemplate(
  "systems/clash-system/templates/dialog/roll-dialog.hbs", data
);

const result = await foundry.applications.api.DialogV2.wait({
  window: { title: game.i18n.localize("CLASH.Roll.Title") },
  content,
  rejectClose: false,                              // closing the dialog resolves to null
  render: (event, dialog) => this.#activateDialogListeners(dialog.element, actor),
  buttons: [
    {
      action: "roll",
      label: game.i18n.localize("CLASH.Roll.RollButton"),
      default: true,
      callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
    },
    { action: "cancel", label: game.i18n.localize("CLASH.Cancel"), callback: () => null }
  ]
});
if (!result || typeof result !== "object") return; // cancelled

// Yes / no prompt
const ok = await foundry.applications.api.DialogV2.confirm({ window: { title }, content, rejectClose: false });
```

## 4. Rolls and chat cards
Source: `module/apps/clash-roller.mjs`

```javascript
const roll = new foundry.dice.Roll("3d8 - 1", actor.getRollData()); // `${diceCount}${die}` plus any flat modifier
await roll.evaluate();                                // always awaited
const tooltip = await roll.render();                  // HTML for the chat card

await ChatMessage.create({
  speaker: ChatMessage.getSpeaker({ actor }),
  content,
  rolls: [roll],
  flags: { "clash-system": { card: "roll" } }
});
```

Opposed CLASHes are never evaluated in the dialog callback. The formula string is stored on the chat message flags and both sides are evaluated together (`ClashRoller.#resolveClash`; white paper §9.4).

## 5. Other APIs used in this repository

| Need | Call | Source |
|---|---|---|
| Enrich HTML for display | `foundry.applications.ux.TextEditor.implementation.enrichHTML(html, { relativeTo, secrets })` | `module/apps/actor-sheet.mjs` |
| Read a drag event | `foundry.applications.ux.TextEditor.implementation.getDragEventData(event)` | `module/apps/actor-sheet.mjs` |
| Drag and drop on a sheet | `new foundry.applications.ux.DragDrop.implementation({ dragSelector, dropSelector, callbacks }).bind(element)` | `module/apps/actor-sheet.mjs` |
| File picker | `new foundry.applications.apps.FilePicker.implementation({ type, current, callback }).browse()` | `module/apps/actor-sheet.mjs` |
| Create or fetch an Item | `Item.implementation.create(data, { parent })`, `Item.implementation.fromDropData(data)` | `module/apps/actor-sheet.mjs` |
| Embedded items | `actor.createEmbeddedDocuments("Item", [...])`, `actor.updateEmbeddedDocuments("Item", updates)` | `module/apps/actor-sheet.mjs`, `module/documents/actor.mjs` |
| Chat hooks | `Hooks.on("renderChatMessageHTML", (message, html) => {})`, `Hooks.on("createChatMessage", ...)` | `module/chat.mjs` |
| Force public chat | `Hooks.on("preCreateChatMessage", message => message.updateSource({ whisper: [], blind: false }))` | `module/high-stakes.mjs` |
| Broadcast table state | `game.socket.emit("system.clash-system", data)`, `game.socket.on("system.clash-system", handler)` | `module/chat.mjs`, `module/high-stakes.mjs` |
| GM-only scene-control toggle | tool `{ toggle: true, active, onChange: (event, active) => {} }` added in `Hooks.on("getSceneControlButtons", controls => {})` | `module/clash.mjs` |
| Localized text | `game.i18n.localize(key)`, `game.i18n.format(key, data)` | throughout |
| Utilities | `foundry.utils.getProperty(document, path)`, `foundry.utils.deepClone(obj)` | `module/apps/actor-sheet.mjs`, `module/apps/clash-roller.mjs` |
