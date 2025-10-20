/**
 * CLASH System for Foundry VTT
 * Main system file that coordinates all modules
 */

// Import modules
import { ClashActorSheet } from './modules/actors.js';
import { ClashItemSheet } from './modules/items.js';
import { CLASHRolls } from './modules/rolls.js';
import { CLASHUtils } from './modules/utils.js';
import { CLASHCombat } from './modules/combat.js';
import { CLASHHealing } from './modules/healing.js';
import { CLASHInjuries } from './modules/injuries.js';
import { CLASHDialogs } from './modules/dialogs.js';
import { CLASHResources } from './modules/resources.js';
import { CLASHGroup } from './modules/group.js';
import { CLASHEnvironmental } from './modules/environmental.js';
import { CLASHInitiative } from './modules/initiative.js';
import { CLASHStandalone } from './modules/standalone.js';
import { CLASHGMManagement } from './modules/gm-management.js';
import { CLASHAdvancement } from './modules/advancement.js';
import { CLASHProgress } from './modules/progress.js';
// Import services
import { ModifierCalculator } from './modules/services/ModifierCalculator.js';
import { CLASHResolver } from './modules/services/CLASHResolver.js';
import { EffectManager } from './modules/services/EffectManager.js';
import { ValidationService } from './modules/services/ValidationService.js';
import { DialogBuilder } from './modules/services/DialogBuilder.js';
// Import constants
import { CLASH_CONSTANTS, calculateExhaustionPenalty } from './modules/constants.js';

// Register Handlebars helpers
Hooks.once("init", function () {
  // Helper functions
  Handlebars.registerHelper("capitalize", s => {
    if (typeof s !== 'string') return s || "";
    return s.charAt(0).toUpperCase() + s.slice(1);
  });
  Handlebars.registerHelper("or", (a, b) => a || b);
  Handlebars.registerHelper("array", (...args) => args.slice(0, -1));
  Handlebars.registerHelper("eq", (a, b) => a == b);
  Handlebars.registerHelper("lookup", (obj, key) => obj && obj[key]);
  Handlebars.registerHelper("checked", (value) => value ? 'checked' : '');
  Handlebars.registerHelper("times", (n, options) => {
    const result = [];
    for (let i = 0; i < n; i++) {
      result.push(options.fn(i));
    }
    return result.join('');
  });
  Handlebars.registerHelper("subtract", (a, b) => Math.max(0, a - b));
  Handlebars.registerHelper("exhaustionPenalty", (points) => CLASHUtils.calculateExhaustionPenalty(points));
  Handlebars.registerHelper("getAttributeDie", (actor, attributeName) => {
    if (!actor || !actor.system || !actor.system.attributes || !attributeName) {
      return 6; // Default fallback
    }
    const attribute = actor.system.attributes[attributeName];
    return attribute && attribute.die ? attribute.die : 6;
  });

  // Sheet registration
  CONFIG.Actor.documentClass = Actor;
  CONFIG.Item.documentClass = Item;
  
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("clash-system", ClashActorSheet, { makeDefault: true });
  
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("clash-system", ClashItemSheet, { makeDefault: true });

  // Initialize game.clash namespace
  game.clash = game.clash || {};
});

// Setup system functionality
Hooks.once("setup", function() {
  // Ensure game.clash exists
  if (!game.clash) game.clash = {};
  
  // Expose roll functions
  game.clash.rollItem = CLASHRolls.rollItem.bind(CLASHRolls);
  game.clash.rollUntrained = CLASHRolls.rollUntrained.bind(CLASHRolls);
  game.clash.performGenericRoll = CLASHRolls.performGenericRoll.bind(CLASHRolls);
  game.clash.performMultiTargetClash = CLASHRolls.performMultiTargetClash.bind(CLASHRolls);
  game.clash.performOpposedClash = CLASHRolls.performOpposedClash.bind(CLASHRolls);
  game.clash.rollClash = CLASHRolls.rollClash.bind(CLASHRolls);
  game.clash.environmentalClashFromSkill = CLASHRolls.environmentalClashFromSkill.bind(CLASHRolls);
  
  // Expose combat functions
  game.clash.requestDefenseFromOwner = CLASHCombat.requestDefenseFromOwner.bind(CLASHCombat);
  game.clash.requestDefenseFromGM = CLASHCombat.requestDefenseFromGM.bind(CLASHCombat);
  game.clash.promptDefender = CLASHCombat.promptDefender.bind(CLASHCombat);
  game.clash.performUntrainedDefense = CLASHCombat.performUntrainedDefense.bind(CLASHCombat);
  game.clash.getDefaultDefense = CLASHCombat.getDefaultDefense.bind(CLASHCombat);
  game.clash.applyDamage = CLASHCombat.applyDamage.bind(CLASHCombat);
  game.clash.resolveClashFromChoice = CLASHCombat.resolveClashFromChoice.bind(CLASHCombat);
  game.clash.resolveClash = CLASHCombat.resolveClash.bind(CLASHCombat);
  game.clash.resolveClashWithTies = CLASHCombat.resolveClashWithTies.bind(CLASHCombat);
  game.clash.displayMultiTargetResults = CLASHRolls.displayMultiTargetResults.bind(CLASHRolls);
  
  // Expose healing functions
  game.clash.performStabilization = CLASHHealing.performStabilization.bind(CLASHHealing);
  game.clash.performPoweredHealing = CLASHHealing.performPoweredHealing.bind(CLASHHealing);
  game.clash.treatInjury = CLASHHealing.treatInjury.bind(CLASHHealing);
  
  // Expose injury and exhaustion functions
  game.clash.applyInjury = CLASHInjuries.applyInjury.bind(CLASHInjuries);
  game.clash.addExhaustion = CLASHInjuries.addExhaustion.bind(CLASHInjuries);
  game.clash.removeInjury = CLASHInjuries.removeInjury.bind(CLASHInjuries);
  game.clash.reduceExhaustion = CLASHInjuries.reduceExhaustion.bind(CLASHInjuries);
  game.clash.getTotalInjuryPenalty = CLASHInjuries.getTotalInjuryPenalty.bind(CLASHInjuries);
  game.clash.getTotalExhaustion = CLASHInjuries.getTotalExhaustion.bind(CLASHInjuries);
  
  // Expose dialog functions
  game.clash.skillDialog = CLASHDialogs.skillDialog.bind(CLASHDialogs);
  game.clash.createTechniqueDialog = CLASHDialogs.createTechniqueDialog.bind(CLASHDialogs);
  game.clash.stabilizationDialog = CLASHDialogs.stabilizationDialog.bind(CLASHDialogs);
  game.clash.healingDialog = CLASHDialogs.healingDialog.bind(CLASHDialogs);
  game.clash.techniqueModifierBuilder = CLASHDialogs.techniqueModifierBuilder.bind(CLASHDialogs);
  
  // Expose resource functions
  game.clash.spendShine = CLASHResources.spendShine.bind(CLASHResources);
  game.clash.takeBreak = CLASHResources.takeBreak.bind(CLASHResources);
  game.clash.takeCoreRest = CLASHResources.takeCoreRest.bind(CLASHResources);
  game.clash.partyBreak = CLASHResources.partyBreak.bind(CLASHResources);
  game.clash.partyCoreRest = CLASHResources.partyCoreRest.bind(CLASHResources);
  game.clash.shakeItOff = CLASHResources.shakeItOff.bind(CLASHResources);
  game.clash.resetShine = CLASHResources.resetShine.bind(CLASHResources);
  game.clash.resetPartyShine = CLASHResources.resetPartyShine.bind(CLASHResources);
  
  // Expose group functions
  game.clash.initiateGroupClash = CLASHGroup.initiateGroupClash.bind(CLASHGroup);
  game.clash.groupClash = CLASHGroup.groupClash.bind(CLASHGroup);
  game.clash.resolveGroupClash = CLASHGroup.resolveGroupClash.bind(CLASHGroup);
  
  // Expose environmental functions
  game.clash.environmentalClash = CLASHEnvironmental.environmentalClash.bind(CLASHEnvironmental);
  game.clash.createEnvironmentalPreset = CLASHEnvironmental.createEnvironmentalPreset.bind(CLASHEnvironmental);
  game.clash.quickEnvironmentalChallenge = CLASHEnvironmental.quickEnvironmentalChallenge.bind(CLASHEnvironmental);
  
  // Expose initiative functions
  game.clash.rerollInitiative = CLASHInitiative.rerollInitiative.bind(CLASHInitiative);
  game.clash.setInitiativeSkill = CLASHInitiative.setInitiativeSkill.bind(CLASHInitiative);
  game.clash.initiativeSkillDialog = CLASHInitiative.initiativeSkillDialog.bind(CLASHInitiative);
  game.clash.rollInitiativeForCombatant = CLASHInitiative.rollInitiativeForCombatant.bind(CLASHInitiative);
  game.clash.displayInitiativeOrder = CLASHInitiative.displayInitiativeOrder.bind(CLASHInitiative);
  game.clash.clearInitiative = CLASHInitiative.clearInitiative.bind(CLASHInitiative);
  
  // Expose standalone functions
  game.clash.createStandaloneSkill = CLASHStandalone.createStandaloneSkill.bind(CLASHStandalone);
  game.clash.createStandaloneTechnique = CLASHStandalone.createStandaloneTechnique.bind(CLASHStandalone);
  game.clash.createFromTemplate = CLASHStandalone.createFromTemplate.bind(CLASHStandalone);
  game.clash.duplicateItem = CLASHStandalone.duplicateItem.bind(CLASHStandalone);
  game.clash.createFromActorItem = CLASHStandalone.createFromActorItem.bind(CLASHStandalone);
  game.clash.bulkCreateFromActor = CLASHStandalone.bulkCreateFromActor.bind(CLASHStandalone);
  
  // Expose GM management functions
  game.clash.gmManagement = CLASHGMManagement;
  game.clash.manageInjuries = CLASHGMManagement.manageInjuries.bind(CLASHGMManagement);
  game.clash.manageExhaustion = CLASHGMManagement.manageExhaustion.bind(CLASHGMManagement);
  game.clash.resetAllInjuries = CLASHGMManagement.resetAllInjuries.bind(CLASHGMManagement);
  game.clash.resetExhaustion = CLASHGMManagement.resetExhaustion.bind(CLASHGMManagement);
  game.clash.addCustomInjury = CLASHGMManagement.addCustomInjury.bind(CLASHGMManagement);
  game.clash.setCustomExhaustion = CLASHGMManagement.setCustomExhaustion.bind(CLASHGMManagement);
  game.clash.manageProgress = CLASHGMManagement.manageProgress.bind(CLASHGMManagement);
  game.clash.adjustAttributeDie = CLASHGMManagement.adjustAttributeDie.bind(CLASHGMManagement);
  game.clash.adjustSkillLevel = CLASHGMManagement.adjustSkillLevel.bind(CLASHGMManagement);
  game.clash.adjustSuccesses = CLASHGMManagement.adjustSuccesses.bind(CLASHGMManagement);
  game.clash.clearAllSuccesses = CLASHGMManagement.clearAllSuccesses.bind(CLASHGMManagement);
  game.clash.clearAllPartySuccesses = CLASHGMManagement.clearAllPartySuccesses.bind(CLASHGMManagement);
  
  // Expose advancement functions
  game.clash.advancement = CLASHAdvancement;
  game.clash.trackSuccess = CLASHAdvancement.trackSuccess.bind(CLASHAdvancement);
  game.clash.advanceSkill = CLASHAdvancement.advanceSkill.bind(CLASHAdvancement);
  game.clash.advanceAttribute = CLASHAdvancement.advanceAttribute.bind(CLASHAdvancement);
  game.clash.openAdvancementDialog = CLASHAdvancement.openAdvancementDialog.bind(CLASHAdvancement);
  game.clash.displayAdvancementSummary = CLASHAdvancement.displayAdvancementSummary.bind(CLASHAdvancement);
  
  // Expose progress functions (breakthrough system)
  game.clash.progress = CLASHProgress;
  game.clash.attemptBreakthrough = CLASHProgress.attemptBreakthrough.bind(CLASHProgress);
  game.clash.showTrainingDialog = CLASHProgress.showTrainingDialog.bind(CLASHProgress);
  game.clash.displayProgressSummary = CLASHProgress.displayProgressSummary.bind(CLASHProgress);
  game.clash.clearBreakthrough = CLASHProgress.clearBreakthrough.bind(CLASHProgress);
  
  // Expose utility functions
  game.clash.utils = CLASHUtils;
  
  // Expose services
  game.clash.ModifierCalculator = ModifierCalculator;
  game.clash.CLASHResolver = CLASHResolver;
  game.clash.EffectManager = EffectManager;
  game.clash.ValidationService = ValidationService;
  game.clash.DialogBuilder = DialogBuilder;
  
  // Expose constants
  game.clash.CONSTANTS = CLASH_CONSTANTS;
  
  // Configure trackable attributes for token bars
  CONFIG.Actor.trackableAttributes = {
    character: {
      bar: ["resources.injuryPenalty", "resources.exhaustionPoints"],
      value: []
    },
    npc: {
      bar: ["resources.injuryPenalty", "resources.exhaustionPoints"],
      value: []
    }
  };
  
  // Initialize other system functions (to be implemented in separate modules)
  initializeSystemFunctions();
});

// Hook to sync token name changes with actor names (both linked and unlinked)
Hooks.on("updateToken", async (token, changes, options, userId) => {
  try {
    // Sync if the token name was updated and the token has an associated actor
    if (changes.name && token.actor) {
      await token.actor.update({ name: changes.name });
      
      // Notify the user
      if (game.user.id === userId) {
        const tokenType = token.actorLink ? "linked token" : "unlinked token";
        ui.notifications.info(`Actor name updated to match ${tokenType}: ${changes.name}`);
      }
    }
  } catch (error) {
    console.error("CLASH: Error syncing token name with actor:", error);
  }
});

/**
 * Automatically create folder structure for Items when world is ready
 * This ensures every new world using CLASH has organized folders
 */
Hooks.once("ready", async function() {
  // Only run for GMs and only if folders don't already exist
  if (!game.user.isGM) return;
  
  // Check if Skills folder already exists
  const existingSkillsFolder = game.folders.find(f => f.name === "Skills" && f.type === "Item");
  if (existingSkillsFolder) {
    console.log("CLASH: Skills folder structure already exists");
    return;
  }
  
  console.log("CLASH: Creating default folder structure for Items...");
  
  try {
    // Create main Skills folder
    const skillsFolder = await Folder.create({
      name: "Skills",
      type: "Item",
      color: "#4a9eff"
    });
    
    // Create category subfolders
    const categories = [
      { name: "Attack", color: "#ff6b6b" },
      { name: "Defense", color: "#4dabf7" },
      { name: "Healing", color: "#51cf66" },
      { name: "Stabilization", color: "#ffd43b" },
      { name: "Other", color: "#868e96" }
    ];
    
    const categoryFolders = {};
    for (const category of categories) {
      try {
        const folder = await Folder.create({
          name: category.name,
          type: "Item",
          folder: skillsFolder.id,
          color: category.color
        });
        categoryFolders[category.name.toLowerCase()] = folder;
        console.log(`CLASH: Created ${category.name} folder`);
      } catch (err) {
        console.error(`CLASH: Failed to create ${category.name} folder:`, err);
      }
    }
    
    // Create main Techniques folder
    const techniquesFolder = await Folder.create({
      name: "Techniques",
      type: "Item",
      color: "#9c36b5"
    });
    
    // Create technique type subfolders
    const techniqueTypes = [
      { name: "Passive", color: "#ae3ec9" },
      { name: "Trade-off", color: "#be4bdb" },
      { name: "Exhaustive", color: "#cc5de8" }
    ];
    
    const techniqueFolders = {};
    for (const type of techniqueTypes) {
      try {
        const folder = await Folder.create({
          name: type.name,
          type: "Item",
          folder: techniquesFolder.id,
          color: type.color
        });
        techniqueFolders[type.name.toLowerCase()] = folder;
        console.log(`CLASH: Created ${type.name} technique folder`);
      } catch (err) {
        console.error(`CLASH: Failed to create ${type.name} technique folder:`, err);
      }
    }
    
    console.log("CLASH: Default folder structure created successfully");
    
    // Now organize existing skills into folders
    const skills = game.items.filter(i => i.type === "skill");
    let movedSkills = 0;
    
    for (const skill of skills) {
      try {
        let targetFolder = null;
        // Handle both 'category' and 'type' fields for backward compatibility
        const skillCategory = skill.system.category || skill.system.type;
        
        // Determine which folder based on skill category
        if (skillCategory === "attack" && categoryFolders.attack) {
          targetFolder = categoryFolders.attack;
        } else if (skillCategory === "defense" && categoryFolders.defense) {
          targetFolder = categoryFolders.defense;
        } else if (skillCategory === "healing" && categoryFolders.healing) {
          targetFolder = categoryFolders.healing;
        } else if (skillCategory === "stabilization" && categoryFolders.stabilization) {
          targetFolder = categoryFolders.stabilization;
        } else if ((skill.name.toLowerCase().includes("heal") || 
                   skill.name.toLowerCase().includes("medical") ||
                   skill.name.toLowerCase().includes("first aid")) && categoryFolders.healing) {
          targetFolder = categoryFolders.healing;
        } else if (skill.name.toLowerCase().includes("stabil") && categoryFolders.stabilization) {
          targetFolder = categoryFolders.stabilization;
        } else if (categoryFolders.other) {
          targetFolder = categoryFolders.other;
        }
        
        // Move skill to the appropriate folder
        if (targetFolder) {
          await skill.update({ folder: targetFolder.id });
          movedSkills++;
        }
      } catch (err) {
        console.error(`CLASH: Failed to move skill "${skill.name}":`, err);
      }
    }
    
    // Organize existing techniques into folders
    const techniques = game.items.filter(i => i.type === "technique");
    let movedTechniques = 0;
    
    for (const technique of techniques) {
      try {
        let targetFolder = null;
        const techType = technique.system.techniqueType;
        
        if (techType === "passive" && techniqueFolders.passive) {
          targetFolder = techniqueFolders.passive;
        } else if (techType === "tradeoff" && techniqueFolders["trade-off"]) {
          targetFolder = techniqueFolders["trade-off"];
        } else if (techType === "exhaustive" && techniqueFolders.exhaustive) {
          targetFolder = techniqueFolders.exhaustive;
        }
        
        // Move technique to the appropriate folder
        if (targetFolder) {
          await technique.update({ folder: targetFolder.id });
          movedTechniques++;
        }
      } catch (err) {
        console.error(`CLASH: Failed to move technique "${technique.name}":`, err);
      }
    }
    
    ui.notifications.info(`CLASH System: Created folders and organized ${movedSkills} skills and ${movedTechniques} techniques`);
  } catch (error) {
    console.error("CLASH: Error creating folder structure:", error);
  }
});

/**
 * Automatically organize newly created skills and techniques into folders
 * This handles both world items and embedded items created on actors
 */
Hooks.on("createItem", async (item, options, userId) => {
  await organizeItemIntoFolder(item, options, userId);
});

/**
 * Handle embedded document creation (items created on actors)
 */
Hooks.on("createEmbeddedDocuments", async (documents, result, options, userId) => {
  // Only process if it's items being created
  if (documents[0]?.constructor.name === "Item") {
    for (const item of documents) {
      await organizeItemIntoFolder(item, options, userId);
    }
  }
});

/**
 * Common function to organize items into folders
 */
async function organizeItemIntoFolder(item, options, userId) {
  // Only run for GMs
  if (!game.user.isGM) return;
  
  // Only process skills and techniques
  if (item.type !== "skill" && item.type !== "technique") return;
  
  // Don't process if already in a folder
  if (item.folder) return;
  
  try {
    let targetFolder = null;
    
    if (item.type === "skill") {
      // Find the appropriate skill category folder
      // Handle both 'category' and 'type' fields for backward compatibility
      const skillCategory = item.system.category || item.system.type;
      
      if (skillCategory === "attack") {
        targetFolder = game.folders.find(f => 
          f.name === "Attack" && 
          f.type === "Item" && 
          f.folder?.name === "Skills"
        );
      } else if (skillCategory === "defense") {
        targetFolder = game.folders.find(f => 
          f.name === "Defense" && 
          f.type === "Item" && 
          f.folder?.name === "Skills"
        );
      } else if (skillCategory === "healing" || 
                 item.name.toLowerCase().includes("heal") || 
                 item.name.toLowerCase().includes("medical") ||
                 item.name.toLowerCase().includes("first aid")) {
        targetFolder = game.folders.find(f => 
          f.name === "Healing" && 
          f.type === "Item" && 
          f.folder?.name === "Skills"
        );
      } else if (skillCategory === "stabilization" || 
                 item.name.toLowerCase().includes("stabil")) {
        targetFolder = game.folders.find(f => 
          f.name === "Stabilization" && 
          f.type === "Item" && 
          f.folder?.name === "Skills"
        );
      } else {
        targetFolder = game.folders.find(f => 
          f.name === "Other" && 
          f.type === "Item" && 
          f.folder?.name === "Skills"
        );
      }
    } else if (item.type === "technique") {
      // Find the appropriate technique type folder
      const techType = item.system.techniqueType;
      
      if (techType === "passive") {
        targetFolder = game.folders.find(f => 
          f.name === "Passive" && 
          f.type === "Item" && 
          f.folder?.name === "Techniques"
        );
      } else if (techType === "tradeoff") {
        targetFolder = game.folders.find(f => 
          f.name === "Trade-off" && 
          f.type === "Item" && 
          f.folder?.name === "Techniques"
        );
      } else if (techType === "exhaustive") {
        targetFolder = game.folders.find(f => 
          f.name === "Exhaustive" && 
          f.type === "Item" && 
          f.folder?.name === "Techniques"
        );
      }
    }
    
    // Move to the appropriate folder
    if (targetFolder) {
      await item.update({ folder: targetFolder.id });
      console.log(`CLASH: Auto-organized "${item.name}" into ${targetFolder.name} folder`);
    }
  } catch (error) {
    console.error(`CLASH: Error auto-organizing item "${item.name}":`, error);
  }
}

/**
 * Initialize system-specific functions
 * This will be expanded as we create more modules
 */
function initializeSystemFunctions() {
  // Placeholder for other system functions
  // These will be moved to appropriate modules as we refactor
  
  // Get applicable modifiers - NOW USES ModifierCalculator service
  // Note: Import services at the top of system.js instead of runtime
  game.clash.getApplicableModifiers = function(actor, rollType = "any") {
    try {
      // These will be available from the imports at the top of system.js
      const ModifierCalculator = game.clash.ModifierCalculator;
      const calculateExhaustionPenalty = game.clash.utils.calculateExhaustionPenalty;
      const EffectManager = game.clash.EffectManager;
      
      if (!ModifierCalculator) {
        // Fallback for if services aren't loaded yet
        console.warn("CLASH: ModifierCalculator not yet loaded, using basic calculation");
        const injuryPenalty = Number(actor?.system?.resources?.injuryPenalty || 0);
        const exhaustionPoints = Number(actor?.system?.resources?.exhaustionPoints || 0);
        const exhaustionPenalty = CLASHUtils.calculateExhaustionPenalty(exhaustionPoints);
        
        return {
          injuryPenalty: injuryPenalty,
          exhaustionPenalty: exhaustionPenalty,
          bonuses: 0,
          extraDice: 0,
          upperHand: false,
          totalPenalty: injuryPenalty + exhaustionPenalty
        };
      }
      
      // Get penalties
      const injuryPenalty = Number(actor?.system?.resources?.injuryPenalty || 0);
      const exhaustionPoints = Number(actor?.system?.resources?.exhaustionPoints || 0);
      
      // Check if Shake It Off is active
      const effectiveExhaustionPenalty = EffectManager.hasShakeItOffActive(actor) 
        ? 0 
        : calculateExhaustionPenalty(exhaustionPoints);
      
      // Calculate technique modifiers using ModifierCalculator
      const modCalc = new ModifierCalculator(actor, rollType);
      const modifiers = modCalc.calculate();
      
      return {
        injuryPenalty: injuryPenalty,
        exhaustionPenalty: effectiveExhaustionPenalty,
        exhaustionPoints: exhaustionPoints,
        bonuses: modifiers.bonuses,
        extraDice: modifiers.extraDice,
        upperHand: modifiers.upperHand,
        totalPenalty: injuryPenalty + effectiveExhaustionPenalty,
        totalModifier: modifiers.bonuses - modifiers.penalties,
        sources: modifiers.sources
      };
    } catch (error) {
      console.error("CLASH: Error in getApplicableModifiers:", error);
      return {
        injuryPenalty: 0,
        exhaustionPenalty: 0,
        bonuses: 0,
        extraDice: 0,
        upperHand: false,
        totalPenalty: 0,
        totalModifier: 0,
        sources: []
      };
    }
  };
  
  // Placeholder for other functions that will be moved to modules
  
  
  
  
}

// Global chat hook to detect defense requests and GM dialog triggers
Hooks.on('createChatMessage', async (message) => {
  // Handle defense requests
  const request = message.getFlag('clash-system', 'defenseRequest');
  if (request) {
    await handleDefenseRequest(message, request);
    return;
  }
  
  // Handle GM dialog triggers
  const dialogTrigger = message.getFlag('clash-system', 'gmDialogTrigger');
  if (dialogTrigger && game.user.isGM) {
    console.log("CLASH: Processing GM dialog trigger from chat message");
    const { attacker, attackItem, attackTotal, attackerFormula, isUntrained } = dialogTrigger;
    
    // Get the attacker actor
    const attackerActor = game.actors.get(attacker);
    if (!attackerActor) {
      console.error("CLASH: Could not find attacker actor for GM defense dialog");
      return;
    }
    
    console.log("CLASH: Showing GM defense dialog for", attackerActor.name);
    // Show the GM defense dialog
    await CLASHCombat.showGMDefenseDialog({
      attacker: attackerActor,
      attackItem: attackItem,
      attackTotal: attackTotal,
      attackerFormula: attackerFormula,
      isUntrained: isUntrained
    });
    
    // Delete the trigger message
    try {
      await message.delete();
    } catch (e) {
      console.warn("CLASH: Could not delete GM dialog trigger message:", e);
    }
    return;
  }
  
  // Handle GM group opposition dialog triggers
  const groupOppositionTrigger = message.getFlag('clash-system', 'gmGroupOppositionTrigger');
  if (groupOppositionTrigger && game.user.isGM) {
    console.log("CLASH: Processing GM group opposition dialog trigger from chat message");
    const { groupClashId, groupClashData } = groupOppositionTrigger;
    
    // Show the GM group opposition dialog
    await CLASHGroup.setupOppositionDialog(groupClashId, groupClashData);
    
    // Delete the trigger message
    try {
      await message.delete();
    } catch (e) {
      console.warn("CLASH: Could not delete GM group opposition trigger message:", e);
    }
    return;
  }
  
  // Handle breakthrough request dialog triggers (for GM)
  const breakthroughRequest = message.getFlag('clash-system', 'breakthroughRequest');
  if (breakthroughRequest && game.user.isGM) {
    console.log("CLASH: Processing breakthrough request from chat message");
    
    // Show the GM breakthrough dialog
    await CLASHProgress.showGMBreakthroughDialog(breakthroughRequest);
    
    // Don't delete the message - leave it for reference
    return;
  }
});

// Handle defense request from chat message
async function handleDefenseRequest(message, request) {
  try {
    // Check if this message is actually meant for the current user
    if (message.whisper && message.whisper.length > 0) {
      // This is a whispered message - check if it's meant for us
      if (!message.whisper.includes(game.user.id)) {
        return; // Not meant for us, ignore
      }
    }
    
    // Get the defender actor - MUST use token actor for unlinked tokens
    let defenderActor = null;
    let defenderToken = null;
    
    // Always try to get the token actor first if we have token information
    console.log(`CLASH: Request has defenderTokenId: ${request.defenderTokenId}, defenderSceneId: ${request.defenderSceneId}`);
    
    if (request.defenderTokenId && request.defenderSceneId) {
      console.log(`CLASH: Attempting to get scene ${request.defenderSceneId}`);
      const scene = game.scenes.get(request.defenderSceneId);
      console.log(`CLASH: Scene found:`, scene ? `${scene.name} (id: ${scene.id})` : "null");
      
      if (scene) {
        console.log(`CLASH: Attempting to get token ${request.defenderTokenId}`);
        defenderToken = scene.tokens.get(request.defenderTokenId);
        console.log(`CLASH: Token found:`, defenderToken ? `${defenderToken.name} (actorLink: ${defenderToken.actorLink})` : "null");
        
        if (defenderToken) {
          // CRITICAL: Use token.actor which gives us the synthetic actor for unlinked tokens
          defenderActor = defenderToken.actor;
          const actorType = defenderToken.actorLink === false ? "UNLINKED token (synthetic actor)" : "linked token";
          console.log(`CLASH: Found ${actorType}: ${defenderToken.name}`);
          console.log(`CLASH: Token actor isToken: ${defenderActor?.isToken}, UUID: ${defenderActor?.uuid}`);
        } else {
          console.warn(`CLASH: Token ${request.defenderTokenId} not found in scene ${request.defenderSceneId}`);
        }
      } else {
        console.warn(`CLASH: Scene ${request.defenderSceneId} not found`);
      }
    } else {
      console.log(`CLASH: No token information in request, will use base actor`);
    }
    
    // Fall back to base actor if we couldn't get the token actor
    if (!defenderActor) {
      console.log(`CLASH: Token lookup failed or no token info, falling back to base actor`);
      defenderActor = game.actors.get(request.defenderId);
    }
    
    if (!defenderActor) {
      console.warn("CLASH: Could not find defender actor for defense request");
      return;
    }
    
    // Check if current user should handle this defense
    let shouldHandle = false;
    
    console.log(`CLASH: Processing defense request for ${defenderActor.name} (type: ${defenderActor.type}) by user ${game.user.name} (GM: ${game.user.isGM})`);
    
    if (defenderActor.type === "npc") {
      // NPCs should only be controlled by GM
      shouldHandle = game.user.isGM;
      console.log(`CLASH: NPC defense - should handle: ${shouldHandle}`);
    } else {
      // Player characters should only be controlled by their owner
      shouldHandle = defenderActor.testUserPermission(game.user, "OWNER");
      console.log(`CLASH: Player character defense - should handle: ${shouldHandle}`);
    }
    
    if (!shouldHandle) {
      console.log(`CLASH: User ${game.user.name} should not handle this defense, ignoring`);
      return; // Not our character, ignore
    }
    
    console.log(`CLASH: User ${game.user.name} will handle this defense`);
    
    // Get defense items
    const defenseItems = defenderActor.items.filter(i => 
      i.type === "skill" && i.system.category === "defense"
    );
    
    // ALWAYS show defense dialog (which now includes untrained options)
    // This gives players a choice even when they have no defense skills
    const defenseChoice = await CLASHCombat.promptDefender({
      defender: defenderActor,
      defenseItems: defenseItems, // Can be empty array - dialog handles it
      attackerName: request.attackerName,
      attackName: request.attackName,
      attackerFormula: request.attackerFormula
    });
    
    if (defenseChoice) {
      // NOW: Perform the CLASH resolution using the system (following CLASH rules)
      const defenseData = await CLASHCombat.resolveClashFromChoice({
        attackerFormula: request.attackerFormula,
        attackerName: request.attackerName,
        attackName: request.attackName,
        defender: defenderActor,
        defenseChoice: defenseChoice
      });
      
      if (defenseData) {
        // Apply injuries if the attack was successful
        // FIXED: Allow both GM and actor OWNER to apply injuries (PCs can injure themselves)
        if (defenseData.isSuccess && defenseData.damage > 0) {
          const canApplyInjury = game.user.isGM || defenderActor.testUserPermission(game.user, "OWNER");
          
          if (canApplyInjury) {
            // defenderActor is already the correct actor (token's synthetic actor if unlinked, or base actor if linked)
            const actorType = defenderToken?.actorLink === false ? "unlinked token" : defenderToken?.actorLink === true ? "linked token" : "base actor";
            console.log(`CLASH: Applying ${defenseData.damage} damage to ${defenderActor.name} (${actorType}) by user ${game.user.name}`);
            console.log(`CLASH: Actor ID: ${defenderActor.id}, UUID: ${defenderActor.uuid}`);
            
            await CLASHCombat.applyDamage(defenderActor, defenseData.damage, {name: request.attackName});
          } else {
            console.warn(`CLASH: User ${game.user.name} cannot apply injuries to ${defenderActor.name} (no permission)`);
          }
        }
        
        // If untrained defense succeeded, offer to create defense skill (per CLASH rules)
        // FIXED: Was checking !defenseData.isSuccess (failure), should be SUCCESS to learn
        if (defenseData.untrained && !defenseData.isSuccess && defenseData.attribute) {
          // Defender successfully defended! Offer to learn the skill
          const { CLASHDialogs } = await import('./modules/dialogs.js');
          await CLASHDialogs.offerDefenseSkillCreation(defenderActor, defenseData.attribute);
        }
        
        // Store response as a chat message flag
        await ChatMessage.create({
          content: `<em style="color: #6bb6ff;">${defenderActor.name} is defending...</em>`,
          flags: {
            'clash-system': {
              defenseResponse: {
                requestId: request.requestId,
                itemId: defenseData.item?.id || null,
                total: defenseData.total,
                attackerTotal: defenseData.attackerTotal,
                isSuccess: defenseData.isSuccess,
                damage: defenseData.damage
              }
            }
          }
        });
      }
    }
    
    // Delete the request message (only if we have permission)
    const messages = game.messages.contents.slice(-10);
    const requestMsgToDelete = messages.find(m => {
      const req = m.getFlag('clash-system', 'defenseRequest');
      return req && req.requestId === request.requestId;
    });
    
    if (requestMsgToDelete) {
      try {
        // Only try to delete if we have permission
        if (requestMsgToDelete.testUserPermission(game.user, "OWNER")) {
          await requestMsgToDelete.delete();
        }
      } catch (e) {
        // Ignore delete errors
        console.warn("CLASH: Could not delete defense request message:", e);
      }
    }
    
  } catch (error) {
    console.error("CLASH: Error handling defense request:", error);
  }
}

