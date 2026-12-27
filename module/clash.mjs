/**
 * CLASH — The Opposed-Roll RPG System for Foundry VTT v14.
 */
import { SYS } from "./constants.mjs";
import { CLASH } from "./config.mjs";
import { CREATION_SKILL_COUNT } from "./creation.mjs";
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
import { CalledClash } from "./apps/called-clash.mjs";
import { SecretClash } from "./apps/secret-clash.mjs";
import { MultiTargetDefense } from "./apps/multi-target-defense.mjs";
import { InitiativeGroups } from "./apps/initiative-groups.mjs";
import { EndOfSession } from "./apps/end-of-session.mjs";
import { CharacterWizard } from "./apps/character-wizard.mjs";
import { NpcWizard } from "./apps/npc-wizard.mjs";
import { Training } from "./apps/training.mjs";
import { ClashInitiative, registerCombatHooks } from "./initiative-flow.mjs";
import { registerChatHooks } from "./chat.mjs";
import { registerDiceSoNiceHooks } from "./dice-appearance.mjs";
import { registerHotbarHooks } from "./hotbar.mjs";
import { HighStakes, registerHighStakesHooks } from "./high-stakes.mjs";
import { GmShine, registerGmShineHooks } from "./gm-shine.mjs";


Hooks.once("init", () => {
  console.log(`CLASH System | Initializing v${game.system.version}`);

  // Expose an API for macros and modules.
  game.clash = {
    CLASH,
    ClashRoller,
    CalledClash,
    SecretClash,
    MultiTargetDefense,
    ClashInitiative,
    InitiativeGroups,
    EndOfSession,
    CharacterWizard,
    NpcWizard,
    Training,
    calledClash: () => CalledClash.open(),
    secretClash: () => SecretClash.open(),
    multiTargetDefense: () => MultiTargetDefense.open(),
    initiativeGroups: (combat = game.combat) => InitiativeGroups.open(combat),
    endOfSession: () => EndOfSession.open(),
    characterWizard: actor => CharacterWizard.open(actor),
    npcWizard: actor => NpcWizard.open(actor),
    offerTraining: (actor, skill) => Training.offer(actor, skill),
    highStakes: {
      get active() {
        return HighStakes.active;
      },
      set: on => HighStakes.set(on),
      toggle: () => HighStakes.toggle()
    },
    GmShine,
    gmShine: {
      get used() {
        return GmShine.used;
      },
      use: () => GmShine.use(),
      reset: () => GmShine.reset(),
      prompt: () => GmShine.prompt()
    }
  };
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
  registerCombatHooks();
  registerDiceSoNiceHooks();
  registerHotbarHooks();
  registerHighStakesHooks();
  registerGmShineHooks();
  registerCreationHooks();

  // Preload templates referenced as partials or rendered frequently.
  foundry.applications.handlebars.loadTemplates([
    `systems/${SYS}/templates/chat/burn-tags.hbs`,
    `systems/${SYS}/templates/chat/roll-card.hbs`,
    `systems/${SYS}/templates/chat/attack-card.hbs`,
    `systems/${SYS}/templates/chat/result-card.hbs`,
    `systems/${SYS}/templates/chat/treatment-card.hbs`,
    `systems/${SYS}/templates/chat/group-card.hbs`,
    `systems/${SYS}/templates/chat/group-result-card.hbs`,
    `systems/${SYS}/templates/chat/called-clash-card.hbs`,
    `systems/${SYS}/templates/chat/called-clash-result.hbs`,
    `systems/${SYS}/templates/chat/secret-clash-card.hbs`,
    `systems/${SYS}/templates/chat/multi-target-defense-card.hbs`,
    `systems/${SYS}/templates/chat/multi-target-defense-result.hbs`,
    `systems/${SYS}/templates/chat/initiative-card.hbs`,
    `systems/${SYS}/templates/dialog/roll-dialog.hbs`,
    `systems/${SYS}/templates/dialog/called-clash-dialog.hbs`,
    `systems/${SYS}/templates/dialog/secret-clash-dialog.hbs`,
    `systems/${SYS}/templates/dialog/multi-target-defense-dialog.hbs`,
    `systems/${SYS}/templates/dialog/initiative-group-dialog.hbs`,
    `systems/${SYS}/templates/dialog/opposition-dialog.hbs`,
    `systems/${SYS}/templates/dialog/restoration-dialog.hbs`
  ]);
});

Hooks.once("ready", () => {
  console.log("CLASH System | Ready");
});

// GM-only table tools, available from the Token controls at any time.
Hooks.on("getSceneControlButtons", controls => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools.secretClash = {
    name: "secretClash",
    title: "CLASH.Secret.Title",
    icon: "fa-solid fa-user-secret",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user.isGM,
    onChange: () => SecretClash.open()
  };
  tools.calledClash = {
    name: "calledClash",
    title: "CLASH.Called.Title",
    icon: "fa-solid fa-bullhorn",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user.isGM,
    onChange: () => CalledClash.open()
  };
  tools.multiTargetDefense = {
    name: "multiTargetDefense",
    title: "CLASH.MultiTarget.Title",
    icon: "fa-solid fa-users-rays",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user.isGM,
    onChange: () => MultiTargetDefense.open()
  };
  tools.highStakes = {
    name: "highStakes",
    title: "CLASH.HighStakes.Title",
    icon: "fa-solid fa-skull",
    order: Object.keys(tools).length,
    toggle: true,
    active: HighStakes.active,
    visible: game.user.isGM,
    onChange: (event, active) => HighStakes.set(active)
  };
  tools.gmShine = {
    name: "gmShine",
    title: GmShine.used ? "CLASH.Shine.GMUsedTitle" : "CLASH.Shine.GMAvailableTitle",
    icon: GmShine.used ? "fa-regular fa-star" : "fa-solid fa-star",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user.isGM,
    onChange: () => GmShine.prompt()
  };
  tools.endOfSession = {
    name: "endOfSession",
    title: "CLASH.EndOfSession.Title",
    icon: "fa-solid fa-flag-checkered",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user.isGM,
    onChange: () => EndOfSession.open()
  };
});

function registerHandlebarsHelpers() {
  Handlebars.registerHelper("clashEq", (a, b) => a === b);
  Handlebars.registerHelper("clashMul", (a, b) => (Number(a) || 0) * (Number(b) || 0));
  Handlebars.registerHelper("clashLoc", key => {
    if (!key) return "";
    return game.i18n.localize(key);
  });
}

/**
 * A character with its six starting skills counts as finished even if the
 * player built it without the wizard; the GM can reopen the wizard later.
 */
function registerCreationHooks() {
  const updating = new Set();
  Hooks.on("createItem", async (item, _options, userId) => {
    if (userId !== game.user.id) return;
    const actor = item.parent;
    if (actor?.type !== "character" || item.type !== "skill") return;
    if (actor.system.creationComplete || updating.has(actor.id)) return;
    if (!actor.canUserModify(game.user, "update")) return;
    if (actor.items.filter(entry => entry.type === "skill").length < CREATION_SKILL_COUNT) return;

    updating.add(actor.id);
    try {
      await actor.update({ "system.creationComplete": true });
    } finally {
      updating.delete(actor.id);
    }
  });
}
