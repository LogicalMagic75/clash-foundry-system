/**
 * CLASH — The Opposed-Roll RPG System for Foundry VTT v13.
 */
import { CLASH } from "./config.mjs";
import { CharacterData } from "./data/character.mjs";
import { NpcData } from "./data/npc.mjs";
import { SkillData } from "./data/skill.mjs";
import { EquipmentData } from "./data/equipment.mjs";
import { ClashActor } from "./documents/actor.mjs";
import { ClashItem } from "./documents/item.mjs";
import { ClashCombat, ClashCombatant } from "./documents/combat.mjs";
import { ClashCharacterSheet, ClashNpcSheet } from "./apps/actor-sheet.mjs";
import { ClashSkillSheet, ClashEquipmentSheet } from "./apps/item-sheet.mjs";
import { ClashRoller } from "./apps/clash-roller.mjs";
import { registerChatHooks } from "./chat.mjs";

const SYS = "clash-system";

Hooks.once("init", () => {
  console.log(`CLASH System | Initializing v${game.system.version}`);

  // Expose an API for macros and modules.
  game.clash = { CLASH, ClashRoller };
  CONFIG.CLASH = CLASH;

  // Document classes.
  CONFIG.Actor.documentClass = ClashActor;
  CONFIG.Item.documentClass = ClashItem;
  CONFIG.Combat.documentClass = ClashCombat;
  CONFIG.Combatant.documentClass = ClashCombatant;

  // Data models.
  CONFIG.Actor.dataModels = {
    character: CharacterData,
    npc: NpcData
  };
  CONFIG.Item.dataModels = {
    skill: SkillData,
    equipment: EquipmentData
  };

  // Initiative fallback (real formula comes from ClashCombatant).
  CONFIG.Combat.initiative = { formula: "1d4", decimals: 0 };

  // Sheets. (The legacy AppV1 sheet classes are removed in Foundry v14+.)
  const { Actors, Items } = foundry.documents.collections;
  if (foundry.appv1?.sheets?.ActorSheet) Actors.unregisterSheet("core", foundry.appv1.sheets.ActorSheet);
  Actors.registerSheet(SYS, ClashCharacterSheet, {
    types: ["character"],
    makeDefault: true,
    label: "CLASH.Sheet.Character"
  });
  Actors.registerSheet(SYS, ClashNpcSheet, {
    types: ["npc"],
    makeDefault: true,
    label: "CLASH.Sheet.NPC"
  });
  if (foundry.appv1?.sheets?.ItemSheet) Items.unregisterSheet("core", foundry.appv1.sheets.ItemSheet);
  Items.registerSheet(SYS, ClashSkillSheet, {
    types: ["skill"],
    makeDefault: true,
    label: "CLASH.Sheet.Skill"
  });
  Items.registerSheet(SYS, ClashEquipmentSheet, {
    types: ["equipment"],
    makeDefault: true,
    label: "CLASH.Sheet.Equipment"
  });

  registerHandlebarsHelpers();
  registerChatHooks();

  // Preload templates referenced as partials or rendered frequently.
  foundry.applications.handlebars.loadTemplates([
    `systems/${SYS}/templates/chat/burn-tags.hbs`,
    `systems/${SYS}/templates/chat/roll-card.hbs`,
    `systems/${SYS}/templates/chat/attack-card.hbs`,
    `systems/${SYS}/templates/chat/result-card.hbs`,
    `systems/${SYS}/templates/chat/treatment-card.hbs`,
    `systems/${SYS}/templates/chat/group-card.hbs`,
    `systems/${SYS}/templates/chat/group-result-card.hbs`,
    `systems/${SYS}/templates/dialog/roll-dialog.hbs`
  ]);
});

Hooks.once("ready", () => {
  console.log("CLASH System | Ready");
});

function registerHandlebarsHelpers() {
  Handlebars.registerHelper("clashEq", (a, b) => a === b);
  Handlebars.registerHelper("clashMul", (a, b) => (Number(a) || 0) * (Number(b) || 0));
  Handlebars.registerHelper("clashLoc", key => {
    if (!key) return "";
    return game.i18n.localize(key);
  });
}
