# Missing Functionality Analysis

## Functions in Old System (system-backup.js) vs New System

### ✅ **IMPLEMENTED** (29 functions)
| Function | Status | Module |
|----------|--------|---------|
| `performStabilization` | ✅ | healing.js |
| `performPoweredHealing` | ✅ | healing.js |
| `rollItem` | ✅ | rolls.js |
| `performGenericRoll` | ✅ | rolls.js |
| `performMultiTargetClash` | ✅ | rolls.js |
| `performOpposedClash` | ✅ | rolls.js |
| `requestDefenseFromOwner` | ✅ | combat.js |
| `promptDefender` | ✅ | combat.js |
| `resolveClash` | ✅ | combat.js |
| `displayMultiTargetResults` | ✅ | rolls.js |
| `applyInjury` | ✅ | injuries.js |
| `addExhaustion` | ✅ | injuries.js |
| `rollUntrained` | ✅ | rolls.js |
| `treatInjury` | ✅ | healing.js |
| `getApplicableModifiers` | ✅ | system.js |

### ❌ **MISSING** (18 functions)
| Function | Status | Impact |
|----------|--------|---------|
| `stabilizationDialog` | ❌ | **HIGH** - No UI for stabilization |
| `healingDialog` | ❌ | **HIGH** - No UI for healing |
| `createSkillDialog` | ❌ | **HIGH** - No skill creation UI |
| `createTechniqueDialog` | ❌ | **HIGH** - No technique creation UI |
| `takeBreak` | ❌ | **MEDIUM** - No rest mechanics |
| `takeCoreRest` | ❌ | **MEDIUM** - No core rest mechanics |
| `partyBreak` | ❌ | **MEDIUM** - No party rest |
| `partyCoreRest` | ❌ | **MEDIUM** - No party core rest |
| `createStandaloneSkill` | ❌ | **LOW** - No standalone skill creation |
| `createStandaloneTechnique` | ❌ | **LOW** - No standalone technique creation |
| `rollClash` | ❌ | **MEDIUM** - No generic CLASH roll |
| `environmentalClashFromSkill` | ❌ | **MEDIUM** - No environmental challenges |
| `initiateGroupClash` | ❌ | **MEDIUM** - No group CLASH initiation |
| `environmentalClash` | ❌ | **MEDIUM** - No environmental CLASH |
| `groupClash` | ❌ | **MEDIUM** - No group CLASH resolution |
| `spendShine` | ❌ | **MEDIUM** - No SHINE mechanic |
| `rerollInitiative` | ❌ | **LOW** - No initiative reroll |
| `shakeItOff` | ❌ | **MEDIUM** - No shake it off mechanic |

## Impact Assessment

### **HIGH IMPACT MISSING** (4 functions)
These are critical UI functions that players need:

1. **`stabilizationDialog`** - Players can't access stabilization UI
2. **`healingDialog`** - Players can't access healing UI  
3. **`createSkillDialog`** - Players can't create new skills
4. **`createTechniqueDialog`** - Players can't create new techniques

### **MEDIUM IMPACT MISSING** (10 functions)
These are important gameplay mechanics:

1. **`takeBreak`** - No individual rest mechanics
2. **`takeCoreRest`** - No core rest mechanics
3. **`partyBreak`** - No party rest mechanics
4. **`partyCoreRest`** - No party core rest mechanics
5. **`rollClash`** - No generic CLASH roll option
6. **`environmentalClashFromSkill`** - No environmental challenges
7. **`initiateGroupClash`** - No group CLASH initiation
8. **`environmentalClash`** - No environmental CLASH
9. **`groupClash`** - No group CLASH resolution
10. **`spendShine`** - No SHINE mechanic
11. **`shakeItOff`** - No shake it off mechanic

### **LOW IMPACT MISSING** (3 functions)
These are convenience features:

1. **`createStandaloneSkill`** - No standalone skill creation
2. **`createStandaloneTechnique`** - No standalone technique creation
3. **`rerollInitiative`** - No initiative reroll

## Current Placeholder Status

The new system has placeholder functions for some of these:
```javascript
// These are currently just placeholders
game.clash.createSkillDialog = async function(actor) {
  ui.notifications.info("Skill creation dialog - to be implemented in dialogs module");
};

game.clash.createTechniqueDialog = async function(actor) {
  ui.notifications.info("Technique creation dialog - to be implemented in dialogs module");
};

game.clash.rollClash = async function({actor=null}={}) {
  ui.notifications.info("CLASH roll - to be implemented in rolls module");
};

game.clash.groupClash = async function() {
  ui.notifications.info("Group CLASH - to be implemented in group module");
};

game.clash.spendShine = async function(actor) {
  ui.notifications.info("SHINE - to be implemented in resources module");
};

game.clash.shakeItOff = async function(actor) {
  ui.notifications.info("Shake it off - to be implemented in resources module");
};

game.clash.takeBreak = async function(actor) {
  ui.notifications.info("Take break - to be implemented in resources module");
};

game.clash.takeCoreRest = async function(actor) {
  ui.notifications.info("Core rest - to be implemented in resources module");
};
```

## Recommendation

**Priority 1 (Critical)**: Implement the 4 HIGH IMPACT missing functions
**Priority 2 (Important)**: Implement the 10 MEDIUM IMPACT missing functions  
**Priority 3 (Nice to have)**: Implement the 3 LOW IMPACT missing functions

The refactor successfully preserved the core combat and injury systems but excluded significant UI and gameplay mechanics that players expect to use.
