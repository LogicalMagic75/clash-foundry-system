# CLASH Foundry VTT System - Comprehensive Code Review

**Review Date:** October 16, 2025  
**System Version:** 0.1.0  
**Foundry Compatibility:** v11-v14

---

## Executive Summary

The CLASH system for Foundry VTT has undergone significant refactoring from a monolithic structure to a modular architecture. While many core mechanics are implemented and functional, there are **critical bugs**, **missing features**, **Foundry integration issues**, and **code quality concerns** that need to be addressed for production readiness.

**Overall Assessment:**
- ✅ **Strengths:** Modular architecture, comprehensive injury/exhaustion system, good error handling
- ⚠️ **Concerns:** Incomplete CLASH rules implementation, modifier system not functional, several critical bugs
- ❌ **Critical Issues:** Modifier calculation placeholder, technique effects not applied, missing core features

---

## Table of Contents

1. [Critical Problems & Bugs](#1-critical-problems--bugs)
2. [Foundry VTT Integration Issues](#2-foundry-vtt-integration-issues)
3. [Missing CLASH Core Features](#3-missing-clash-core-features)
4. [Code Quality & Optimization Issues](#4-code-quality--optimization-issues)
5. [Data Structure Problems](#5-data-structure-problems)
6. [Unused Code & Dead Features](#6-unused-code--dead-features)
7. [Security & Permission Issues](#7-security--permission-issues)
8. [Recommendations & Priority](#8-recommendations--priority)

---

## 1. Critical Problems & Bugs

### 🔴 CRITICAL: Modifier System Non-Functional

**Location:** `scripts/system.js:176-201`

**Problem:** The `getApplicableModifiers()` function is a **placeholder** that doesn't actually calculate bonuses from techniques, items, or other sources.

```javascript
getApplicableModifiers = function(actor, rollType = "any") {
  // ...
  // TODO: Add proper bonus calculation from techniques, items, etc.
  const bonuses = 0;  // ⚠️ HARDCODED TO ZERO - BONUSES NEVER APPLIED!
  // ...
}
```

**Impact:** 
- **SEVERE** - Technique modifiers (bonuses, extra dice, Upper Hand) are NEVER applied to rolls
- Players cannot benefit from passive techniques
- Trade-off techniques provide no mechanical advantage
- Upper Hand from techniques is ignored
- This breaks the entire modifier system described in CLASH rules

**Example Failure:**
A player with "Quick Reflexes" technique (+1 to dodge) gets **NO BONUS** when rolling dodge.

**Fix Required:** Implement full modifier calculation that:
1. Scans actor's techniques for applicable modifiers
2. Checks technique `modifiers.appliesTo` field
3. Sums all `bonusValue`, `extraDice`, and `grantsUpperHand` flags
4. Returns properly structured modifier object

---

### 🔴 CRITICAL: Technique Effects Not Applied

**Location:** `scripts/modules/rolls.js:12-26`

**Problem:** When rolling items (skills/techniques), the system doesn't check or apply technique-specific effects or exhaustion costs.

```javascript
static async rollItem({actor=null, item=null}={}) {
  // ...
  await this.initiateClash({actor, item});
  // ⚠️ No check for exhaustive techniques
  // ⚠️ No application of technique modifiers
  // ⚠️ No deduction of exhaustion costs
}
```

**Impact:**
- Exhaustive techniques don't cost exhaustion when used
- Technique bonuses/penalties never apply
- Trade-off effects aren't tracked
- Passive techniques provide no benefit

**Fix Required:** Add pre-roll check that:
1. Detects if item is technique
2. Applies exhaustion cost BEFORE rolling
3. Applies modifiers to the formula
4. Tracks active trade-off effects

---

### 🔴 CRITICAL: Group CLASH Incomplete

**Location:** `scripts/modules/group.js`

**Problem:** Group CLASH mechanics are partially implemented but **never integrated** into the main roll flow.

**Issues:**
1. `initiateGroupClash()` exists but is never called from the roll system
2. The `groupClashMode` checkbox on character sheet does nothing
3. Support request buttons in chat don't have event listeners bound
4. Global state tracking (`window._clashGroupClashes`) can cause memory leaks
5. No integration with the standard CLASH resolution system

**Impact:** 
- Group CLASH feature advertised in README **DOES NOT WORK**
- Players clicking Group CLASH mode will see no difference
- Core CLASH rule (Chapter 1) is not implemented

---

### 🔴 CRITICAL: Initiative Calculation Inconsistent

**Location:** `scripts/modules/initiative.js:76-114`

**Problem:** Initiative calculation has multiple inconsistencies:

```javascript
static calculateInitiative(actor) {
  const deftDie = CLASHUtils.attributeDie(actor, "deftness") || 6;
  const penalty = CLASHUtils.globalPenalty(actor);
  const chosenSkill = (actor.system?.initiativeSkill || "").trim();
  
  // ⚠️ Uses deftness die even when using a different attribute skill
  // ⚠️ Should use skill's attribute die, not deftness
}
```

**Issue:** If a player sets their initiative skill to "Tactical Awareness" (Reason-based), it still uses their Deftness die instead of Reason die.

**CLASH Rules:** Initiative should use the skill's attribute die, not always Deftness.

---

### 🟠 HIGH: Ties in CLASH Not Handled

**Location:** `scripts/modules/combat.js` and `scripts/modules/rolls.js`

**Problem:** CLASH rules state: "If both totals are identical, the roll is repeated until a clear winner is determined."

**Current Implementation:** Ties are **not** rerolled automatically. The system proceeds with a tie result.

**Impact:** Violates core CLASH mechanic. Players expect automatic reroll on ties.

**Fix Required:** Implement `resolveClashWithTies()` properly and use it everywhere CLASH occurs.

---

### 🟠 HIGH: Untrained Roll Skill Creation Broken

**Location:** `scripts/modules/dialogs.js:575-623`

**Problem:** The `offerDefenseSkillCreation()` function doesn't check for available skill slots before offering to create a defense skill.

**Impact:**
- Players may create skills that exceed their attribute slot limit
- No warning or validation
- Could lead to invalid character builds

**CLASH Rules:** "To gain a new skill, a character must have an empty slot for that ATTRIBUTE or choose to forget a previously learned SKILL."

---

### 🟠 HIGH: Unlinked Token Injury Tracking Issues

**Location:** Multiple files, especially `scripts/system.js:150-434`

**Problem:** While there is extensive logging for unlinked token support, there are still potential issues:

1. Defense request messages include both `defenderTokenId` and `defenderId` but fallback logic might apply injuries to base actor instead of token actor
2. No verification that injury was applied to correct actor (token vs base)
3. UI notification warns about unlinked tokens, but doesn't prevent the common mistake

**Impact:** 
- Mooks (unlinked tokens) might not properly track individual injuries
- GM might accidentally modify base actor instead of specific token

---

### 🟡 MEDIUM: SHINE Reset Not Automated

**Location:** `scripts/modules/resources.js:10-58`

**Problem:** SHINE is tracked per-session but there's no automatic reset between sessions. Only manual reset functions exist (`resetShine`, `resetPartyShine`).

**CLASH Rules:** "Each player (and the GM) has one SHINE per session."

**Impact:** 
- GM must manually remember to reset SHINE for all actors each session
- Easy to forget, leading to inconsistent game state
- No session tracking or auto-reset on combat end

**Fix Suggestion:** Hook into Foundry's world time/rest mechanics or add session management.

---

### 🟡 MEDIUM: Shake It Off Duration Not Tracked

**Location:** `scripts/modules/resources.js:128-215`

**Problem:** When Shake It Off is activated, there's no tracking of:
- How many rounds the effect lasts (1 or 2)
- When it expires
- What turn/round it was activated

**Current Implementation:** Just posts to chat and updates a flag, but no combat tracker integration.

**Impact:** 
- Players must manually remember when Shake It Off expires
- No automatic re-application of exhaustion penalties
- Could be easily forgotten or exploited

---

### 🟡 MEDIUM: Exhaustion from Healing Not Applied

**Location:** `scripts/modules/healing.js:80-184`

**Problem:** Powered healing calculates exhaustion costs correctly but there's a logic issue:

```javascript
// Calculate exhaustion costs
const healerExhaustionCost = 3 * healingAmount;
const recipientExhaustionCost = healingAmount;
const totalHealerExhaustion = healerExhaustionCost + (healer === target ? recipientExhaustionCost : 0);

// ⚠️ But what if healer and target are both different AND at exhaustion max?
// The recipient cost application could fail silently
```

**Impact:** In edge cases, exhaustion costs might not apply correctly.

---

### 🟡 MEDIUM: No Incapacitation Enforcement

**Location:** `scripts/modules/injuries.js:211-236`

**Problem:** When a character reaches -6 or higher injury penalty (incapacitation threshold), the system:
- Displays a warning message
- Shows chat notification
- But does NOT prevent the character from taking actions

**CLASH Rules:** "Characters may become incapacitated or die when their cumulative penalty reaches -6 or higher."

**Impact:** No mechanical enforcement of incapacitation. Players can still roll and act.

---

## 2. Foundry VTT Integration Issues

### ⚠️ Chat Message Hooks Not Properly Filtered

**Location:** `scripts/system.js:211-218`

**Problem:** The `createChatMessage` hook fires for **ALL** chat messages, but only processes defense requests. This is inefficient.

```javascript
Hooks.on('createChatMessage', async (message) => {
  const request = message.getFlag('clash-system', 'defenseRequest');
  if (request) {
    await handleDefenseRequest(message, request);
    return;
  }
  // ⚠️ Hook fires for every chat message but does nothing most of the time
});
```

**Impact:** Performance degradation with heavy chat usage.

**Fix:** Use more specific hook or add early return with flag check.

---

### ⚠️ No Combat Tracker Integration

**Problem:** The system doesn't integrate with Foundry's combat tracker for:
- Shake It Off duration (should show as effect)
- Technique durations (1 round, 2 rounds, 3 rounds, scene)
- Trade-off effects
- Active effects tracking

**Impact:** 
- No visual indication of active effects in combat tracker
- Players must manually track everything
- Misses Foundry's built-in Active Effects system

---

### ⚠️ Initiative Formula Not Used

**Location:** `system.json:38-40`

```json
"initiative": {
  "formula": "",
  "decimals": 0
}
```

**Problem:** The initiative formula is empty. The system manually rolls initiative but doesn't use Foundry's initiative formula system.

**Impact:** 
- Foundry's built-in initiative roller won't work
- Right-clicking combatants and selecting "Roll Initiative" won't work correctly
- Doesn't follow Foundry best practices

---

### ⚠️ Template Paths Hardcoded

**Location:** Throughout codebase

**Problem:** Template paths use hardcoded system name:
```javascript
template: "systems/clash-system/templates/actors/character-sheet.hbs"
```

**Impact:** If system ID ever changes, all paths break. Should use dynamic path resolution.

**Best Practice:** Use `game.system.id` or CONFIG constants.

---

### ⚠️ No Active Effects Support

**Problem:** The system doesn't use Foundry's Active Effects system at all.

**CLASH Context:** Techniques with durations (1round, 2rounds, etc.) should be tracked as Active Effects.

**Impact:**
- Can't use Foundry's built-in effect tracking
- Can't visually see active technique effects
- Manual tracking required

---

### ⚠️ No Compendium Pack Initialization

**Location:** `system.json:22-36`

**Problem:** The system declares two compendium packs but there's no code to:
- Validate pack contents on startup
- Handle missing packs
- Migrate old pack data
- Rebuild corrupted packs

**Impact:** If packs become corrupted, no recovery mechanism exists.

---

## 3. Missing CLASH Core Features

### ❌ MISSING: THE UPPER HAND Implementation

**CLASH Rules (Chapter 1):** "THE UPPER HAND adds one extra die to the SKILL DICE POOL."

**Current State:**
- Global "Upper Hand" checkbox exists on character sheet
- BUT: It's never actually applied to rolls
- The modifier calculation placeholder ignores it

**Impact:** Core CLASH mechanic not implemented.

---

### ❌ MISSING: Technique Modifier Application

**CLASH Rules:** Techniques can provide:
- Bonus dice
- Die size increases
- Flat bonuses
- THE UPPER HAND

**Current State:**
- Technique sheet has `modifiers` object with these fields
- But modifiers are NEVER applied to rolls
- `getApplicableModifiers()` returns hardcoded 0

**Missing Techniques:**
- Passive bonuses (e.g., "+1 to dodge")
- Extra dice from techniques
- THE UPPER HAND grants

---

### ❌ MISSING: Group CLASH Mechanics

**CLASH Rules (Chapter 1):** Detailed group CLASH mechanics with:
- Lead character rolls full pool
- Support characters roll 1d[attribute]
- Cutoff value = half the opposition die size
- Complications if >50% supporters fail

**Current State:**
- Code exists in `group.js` but never integrated
- `groupClashMode` checkbox does nothing
- Feature advertised in README but non-functional

---

### ❌ MISSING: Untrained Skill Learning

**CLASH Rules (Chapter 1):** "If the character succeeds in this untrained ACTION, the GM may rule that they have taken the first step toward learning the associated SKILL. The SKILL begins at Level 2."

**Current State:**
- Untrained rolls work
- Defense creation offer works
- BUT: No automatic skill learning on success for other actions
- Only defense skills get the offer

**Missing:** Generic untrained success → skill creation flow.

---

### ❌ MISSING: BREAK Rest Mechanics

**CLASH Rules (Chapter 4):** 
- "BREAK: Taking about an hour to rest reduces exhaustion by half (min 3 points)"
- "A character cannot benefit from a second BREAK until after a CORE REST or significant change"

**Current State:**
- `takeBreak()` exists and works
- BUT: No tracking of "already taken break" status
- Players can spam breaks with no cooldown

---

### ❌ MISSING: CORE REST Injury Healing

**CLASH Rules (Chapter 4):** "A CORE REST... allows them to heal one penalty level for all treated injuries."

**Current State:**
- `takeCoreRest()` resets exhaustion
- BUT: Does NOT heal stabilized injuries by 1 level
- Critical healing mechanic missing

**Impact:** Players can't naturally heal from injuries over time as per rules.

---

### ❌ MISSING: Untreated Injury Worsening

**CLASH Rules (Chapter 4):** "On a failure, the INJURY is not stabilized and will worsen, increasing by one penalty level each CORE REST until it is successfully treated."

**Current State:**
- Stabilization failure is tracked (`stabilizationFailed` flag)
- BUT: No automatic worsening on CORE REST
- GM must manually increase penalty

---

### ❌ MISSING: Environmental CLASH from Character Sheet

**README Claims:** "Environmental CLASH: Player clicks 'Other' type skill → System posts player info to chat → GM sets opposition → CLASH resolves"

**Current State:**
- `environmentalClash()` exists as GM tool
- `environmentalClashFromSkill()` function is declared but empty
- Clicking "Other" type skill does nothing special

---

### ❌ MISSING: Multiple Target CLASH

**CLASH Rules:** Skills can have `targets: "multiple"`

**Current State:**
- Multi-target logic exists in code
- BUT: Never tested, incomplete implementation
- `displayMultiTargetResults()` not fully functional

---

### ❌ MISSING: Advancement/Leveling System

**CLASH Rules (Chapter 7):** Character advancement with attribute increases, skill level increases.

**Current State:**
- No advancement mechanics at all
- No XP tracking
- No level-up system
- Attributes and skills can be manually edited only

---

### ❌ MISSING: Technique Success Tracking

**Data Structure:** Skills and techniques have `successes` field

**Purpose:** Likely for advancement (CLASH rules: skills improve with use)

**Current State:**
- Field exists but never incremented
- No tracking of successful uses
- No advancement based on successes

---

### ❌ MISSING: EMPOWER Skills

**CLASH Rules (Chapter 1):** EMPOWER SKILLS unlock power techniques and grant attack skills.

**Current State:**
- No special handling for EMPOWER skills
- No validation that power techniques require EMPOWER skill
- No automatic attack skill grants
- Source field exists but not validated

---

### ❌ MISSING: Slot Overflow Prevention

**CLASH Rules:** "To gain a new skill, a character must have an empty slot for that ATTRIBUTE or choose to forget a previously learned SKILL."

**Current State:**
- Slot calculation works and displays
- BUT: No prevention of adding skills beyond slot limit
- No prompt to forget a skill when slots full

---

## 4. Code Quality & Optimization Issues

### 🔧 Inconsistent Error Handling

**Problem:** Some functions have comprehensive try-catch blocks, others have none.

**Examples:**
- `rolls.js` - Full error handling with user notifications
- `combat.js:requestDefenseFromOwner()` - Some error handling
- `items.js` - Minimal error handling

**Impact:** Inconsistent user experience when errors occur.

---

### 🔧 Magic Numbers Throughout Code

**Examples:**
```javascript
// injuries.js:67-93
if (damage >= 21) { /* Lethal */ }
else if (damage >= 17) { /* Critical */ }
else if (damage >= 13) { /* Severe */ }
// etc...
```

**Problem:** These thresholds should be constants.

```javascript
// utils.js:226-235
case 1: return 4;  // Minor injury - d4
case 2: return 6;  // Moderate injury - d6
```

**Fix:** Create constants object:
```javascript
const CLASH_CONSTANTS = {
  INJURY_THRESHOLDS: {
    LETHAL: 21,
    CRITICAL: 17,
    SEVERE: 13,
    SERIOUS: 9,
    MODERATE: 5,
    MINOR: 1
  },
  // etc...
};
```

---

### 🔧 Duplicate Code: Dialog Creation

**Problem:** Dialog creation code is repeated with slight variations in:
- `dialogs.js` - Skill/technique creation
- `standalone.js` - Standalone skill/technique creation
- `environmental.js` - Environmental challenge
- `group.js` - Group CLASH
- `initiative.js` - Initiative skill selection

**Impact:**
- Hard to maintain
- Inconsistent styling
- Bug fixes must be applied multiple times

**Fix:** Create `DialogBuilder` utility class.

---

### 🔧 Inefficient Array Operations

**Location:** Multiple files

**Example:**
```javascript
// actors.js:104-114
skills.forEach(s => {
  const k = (s.system.attribute||"").toLowerCase().trim();
  if (skillsByAttr[k]) skillsByAttr[k].push(s);
});

techniques.forEach(t => {
  const k = (t.system.attribute||"").toLowerCase().trim();
  if (techniquesByAttr[k]) techniquesByAttr[k].push(t);
});
```

**Issue:** Could be combined into single iteration.

---

### 🔧 No Input Validation

**Location:** Dialog callbacks throughout

**Problem:** User inputs from dialogs are not validated before use.

**Example:**
```javascript
// dialogs.js:97-101
const name = dlg.find('[name="name"]').val().trim();
if (!name) {
  ui.notifications.warn("Skill name is required.");
  return;
}
// ⚠️ No check for: length, special chars, duplicates, etc.
```

---

### 🔧 Inconsistent Naming Conventions

**Problem:** Mix of naming styles:
- `performStabilization()` - camelCase
- `CLASHUtils.globalPenalty()` - camelCase
- `game.clash.rollItem()` - camelCase
- But data fields use snake_case in some places

**Example:**
```javascript
// Inconsistent between:
system.injuryPenalty  // camelCase
system.initiative_skill // Would be snake_case if consistent
```

---

### 🔧 Commented-Out Code

**Location:** Various files

**Problem:** No commented-out code found, which is good! But there are placeholder comments that should be removed:

```javascript
// system.js:204
// Placeholder for other functions that will be moved to modules
```

These TODOs should either be implemented or removed.

---

### 🔧 Global State Pollution

**Location:** `scripts/modules/group.js:100`

```javascript
if (!window._clashGroupClashes) window._clashGroupClashes = new Map();
window._clashGroupClashes.set(groupClashId, groupClashData);
```

**Problem:** Using global window object for state management.

**Impact:**
- Memory leaks possible
- No cleanup on scene change
- Not following Foundry best practices

**Fix:** Use `game.clash.activeGroupClashes` or session storage.

---

### 🔧 Unused Imports

**Location:** Several modules

**Example:**
```javascript
// combat.js:7
import { CLASHInjuries } from './injuries.js';
// ⚠️ Used in combat.js, but could be used more directly
```

**Note:** This is actually used, so this is not a problem. But code review should check for truly unused imports.

---

### 🔧 Magic Strings for Event Selectors

**Location:** Throughout actor/item sheets

**Problem:** Hardcoded action strings:
```javascript
html.find('[data-action="create-skill"]').on('click', ...);
html.find('[data-action="create-technique"]').on('click', ...);
html.find('[data-action="roll-item"]').on('click', ...);
```

**Fix:** Define action constants.

---

## 5. Data Structure Problems

### 📊 Misaligned template.json and Actual Usage

**Location:** `template.json`

**Issue 1:** `initiativeSkill` default value mismatch

```json
// template.json:39
"initiativeSkill": ""

// But actors.js:58-60 sets it to:
"initiativeSkill": "deftness"
```

**Issue 2:** Missing `upperHand` field in template

Template doesn't define `system.upperHand` but character sheet uses it:
```html
<!-- character-sheet.hbs:83 -->
<input type="checkbox" name="system.upperHand" {{#if system.upperHand}}checked{{/if}}/>
```

**Issue 3:** Missing `groupClashMode` field

Template doesn't define it but sheet uses it.

**Impact:** Fields not in template.json won't be properly initialized or saved.

---

### 📊 Injury Data Structure Lacks Uniqueness

**Location:** `scripts/modules/injuries.js:114-125`

**Problem:** Injuries use timestamp-based IDs:
```javascript
id: CLASHUtils.generateId(),
// utils.js:72-74
static generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}
```

**Issue:** While unlikely, collisions are possible if two injuries are added in the same millisecond.

**Fix:** Use `foundry.utils.randomID()` instead.

---

### 📊 Technique Modifiers Not Fully Defined

**Location:** `template.json:102-109`

```json
"modifiers": {
  "appliesTo": "",      // ⚠️ No description of format
  "bonusType": "",      // ⚠️ No enum of valid types
  "bonusValue": 0,
  "grantsUpperHand": false,
  "extraDice": 0
}
```

**Problem:** 
- No documentation on what valid values are for `appliesTo`
- No enum for `bonusType`
- No validation of these fields

**Impact:** Users can enter anything, system can't parse it.

---

### 📊 Resource Caps Not Enforced

**Problem:** Template.json defines resources but doesn't enforce caps:

```json
"exhaustionPoints": 0  // Should have max: 12
"injuryPenalty": 0     // Should have max
```

**Current State:** Code enforces caps in some places but not systematically.

---

## 6. Unused Code & Dead Features

### 💀 Unused Functions

**Location:** `scripts/modules/rolls.js`

**Functions Declared but Never Called:**
1. `handleAttackRoll()` - Lines 217-245
2. `handleStabilizationRoll()` - Lines 250-270
3. `handleHealingRoll()` - Lines 275-295

**Reason:** The system uses a unified `rollItem()` → `initiateClash()` flow instead.

**Fix:** Remove these functions or integrate them.

---

### 💀 Unused Environmental Challenge Preset System

**Location:** `scripts/modules/environmental.js:198-313`

**Functions:**
- `createEnvironmentalPreset()`
- Creates journal entries for challenges
- Never called from anywhere
- Not exposed in UI

**Impact:** Dead code taking up space.

---

### 💀 Unused Fields in Data Model

**Skill/Technique Fields Never Used:**
- `successes` - Tracked but never read or displayed
- `activeItems` in actor - Never populated or used
- `carriedItems` - Migrated from old structure but never actually used

---

### 💀 Duplicate Initiative Functions

**Location:** `scripts/modules/initiative.js`

**Problem:** Multiple functions do similar things:
- `calculateInitiative()` - Returns formula
- `rollInitiativeForCombatant()` - Rolls for one combatant
- `rerollInitiative()` - Rolls for all combatants

**Issue:** Could be consolidated into single function with parameters.

---

### 💀 System Backup File

**Location:** `scripts/system-backup.js`

**Issue:** This is the old monolithic system kept as backup. It's 4,700+ lines and should be removed from production.

**Recommendation:** Keep in version control history, remove from distribution.

---

## 7. Security & Permission Issues

### 🔒 NPC Defense Handling

**Location:** `scripts/system.js:276-293`

**Issue:** Complex permission checking for NPC defenses:

```javascript
if (defenderActor.type === "npc") {
  shouldHandle = game.user.isGM;
} else {
  shouldHandle = defenderActor.testUserPermission(game.user, "OWNER");
}
```

**Potential Issue:** What if an NPC has explicit OWNER permissions granted to a player? The check would still require GM.

**Fix:** Use consistent `testUserPermission` for all actors.

---

### 🔒 Chat Message Whisper Bypass

**Location:** `scripts/system.js:223-229`

**Problem:** Defense request handling checks whisper permissions:

```javascript
if (message.whisper && message.whisper.length > 0) {
  if (!message.whisper.includes(game.user.id)) {
    return; // Not meant for us, ignore
  }
}
```

**Issue:** What if `message.whisper` includes both player and GM, but the handler runs on player's client first? Could cause race conditions.

---

### 🔒 GM Management Functions Exposed

**Location:** `scripts/modules/gm-management.js`

**Problem:** Functions check `game.user.isGM` internally but are exposed globally:

```javascript
game.clash.resetAllInjuries = CLASHGMManagement.resetAllInjuries.bind(CLASHGMManagement);
```

**Issue:** Players can call these from console. While they'll get a warning, it's not ideal.

**Fix:** Don't expose GM-only functions globally, or use proper permission decorators.

---

### 🔒 No Audit Trail

**Problem:** When GM manually modifies injuries/exhaustion, there's no log of who made the change or when.

**Impact:** In games with multiple GMs, hard to track who did what.

---

## 8. Recommendations & Priority

### 🔴 PRIORITY 1 - Critical Fixes (Must Fix Before Use)

1. **Implement Modifier System**
   - Fix `getApplicableModifiers()` to actually calculate bonuses
   - Apply technique modifiers to rolls
   - Estimated Effort: 8 hours
   - Impact: HIGH - Core system functionality

2. **Apply Exhaustion Costs for Exhaustive Techniques**
   - Add pre-roll check in `rollItem()`
   - Deduct exhaustion before roll
   - Estimated Effort: 4 hours
   - Impact: HIGH - Balance/fairness

3. **Fix Initiative Attribute Die**
   - Use skill's attribute die, not always Deftness
   - Estimated Effort: 2 hours
   - Impact: MEDIUM - Correctness

4. **Implement Automatic Tie Rerolls**
   - Create `resolveClashWithTies()` function
   - Use throughout combat system
   - Estimated Effort: 6 hours
   - Impact: MEDIUM - Core rules compliance

5. **Add Skill Slot Validation**
   - Prevent creating skills beyond slot limit
   - Offer to forget skill when full
   - Estimated Effort: 4 hours
   - Impact: MEDIUM - Character validity

### 🟠 PRIORITY 2 - High Priority (Should Fix Soon)

6. **Integrate Group CLASH**
   - Connect `groupClashMode` checkbox to actual functionality
   - Bind support button event listeners
   - Test full flow
   - Estimated Effort: 12 hours
   - Impact: HIGH - Missing advertised feature

7. **Implement CORE REST Healing**
   - Auto-heal stabilized injuries by 1 level per rest
   - Auto-worsen failed stabilization injuries
   - Estimated Effort: 6 hours
   - Impact: HIGH - Core healing mechanic

8. **Track Shake It Off Duration**
   - Add combat tracker integration
   - Auto-expire after 1-2 rounds
   - Re-apply exhaustion penalty
   - Estimated Effort: 8 hours
   - Impact: MEDIUM - Gameplay clarity

9. **Validate THE UPPER HAND Application**
   - Ensure checkbox actually adds die to rolls
   - Test with modifier system
   - Estimated Effort: 4 hours
   - Impact: HIGH - Core mechanic

10. **Implement BREAK Cooldown**
    - Track "break taken" status
    - Prevent multiple breaks
    - Reset on CORE REST
    - Estimated Effort: 4 hours
    - Impact: MEDIUM - Rule compliance

### 🟡 PRIORITY 3 - Medium Priority (Quality of Life)

11. **Add Active Effects Integration**
    - Use Foundry Active Effects for technique durations
    - Visual indicators in combat tracker
    - Estimated Effort: 16 hours
    - Impact: MEDIUM - UX improvement

12. **Environmental CLASH from Character Sheet**
    - Implement `environmentalClashFromSkill()`
    - Trigger when "Other" skill clicked
    - Estimated Effort: 8 hours
    - Impact: MEDIUM - Workflow improvement

13. **Fix Template.json Inconsistencies**
    - Add missing fields: `upperHand`, `groupClashMode`, `initiativeSkill` default
    - Align with actual usage
    - Estimated Effort: 2 hours
    - Impact: LOW - Data integrity

14. **Create Modifier Builder UI**
    - Dialog to help create technique modifiers
    - Validate modifier structure
    - Estimated Effort: 12 hours
    - Impact: MEDIUM - Usability

15. **Implement Untrained Success → Skill Learning**
    - Offer skill creation on any untrained success
    - Not just defense
    - Estimated Effort: 6 hours
    - Impact: LOW - Complete implementation

### 🟢 PRIORITY 4 - Low Priority (Nice to Have)

16. **Add Advancement System**
    - Track skill successes
    - Level-up mechanics
    - Attribute increases
    - Estimated Effort: 40+ hours
    - Impact: LOW - Not in current scope

17. **Refactor Dialog Creation**
    - Create DialogBuilder utility
    - Reduce code duplication
    - Estimated Effort: 16 hours
    - Impact: LOW - Code quality

18. **Add Incapacitation Enforcement**
    - Disable actions when incapacitated
    - Mechanical enforcement
    - Estimated Effort: 8 hours
    - Impact: LOW - Optional strict mode

19. **Remove Dead Code**
    - Remove unused functions
    - Remove system-backup.js
    - Clean up TODOs
    - Estimated Effort: 4 hours
    - Impact: LOW - Maintenance

20. **Create Constants File**
    - Extract magic numbers
    - Define CLASH_CONSTANTS
    - Estimated Effort: 4 hours
    - Impact: LOW - Code quality

---

## Testing Recommendations

### Critical Test Cases

1. **Modifier Application**
   - Create passive technique with +2 bonus
   - Roll with technique
   - Verify bonus appears in formula and total

2. **Group CLASH Flow**
   - Toggle Group CLASH mode
   - Click skill
   - Verify support prompts sent
   - Verify cutoff calculation
   - Verify complication logic

3. **Initiative Attribute**
   - Create Reason-based initiative skill
   - Set as initiative skill
   - Roll initiative
   - Verify uses Reason die, not Deftness

4. **CLASH Ties**
   - Force tie result (GM and player roll same total)
   - Verify automatic reroll prompt
   - Verify reroll until winner determined

5. **Exhaustive Techniques**
   - Create exhaustive technique (cost 3)
   - Use technique
   - Verify exhaustion increased before roll
   - Verify cannot use if exhaustion would exceed 12

6. **CORE REST Healing**
   - Create character with stabilized injury (penalty -3)
   - Take CORE REST
   - Verify injury reduced to -2
   - Take another CORE REST
   - Verify injury reduced to -1
   - Take another CORE REST
   - Verify injury removed

7. **Skill Slot Limits**
   - Create character with Force d6 (5 slots)
   - Add 5 Force skills
   - Try to add 6th Force skill
   - Verify prevented or prompts to forget

### Performance Testing

1. **Large Combat**
   - Create combat with 20+ combatants
   - Roll initiative for all
   - Verify performance acceptable

2. **Many Injuries**
   - Apply 10+ injuries to one character
   - Verify sheet performance
   - Verify injury total calculation

3. **Chat Message Load**
   - Generate 100+ chat messages
   - Verify hook performance doesn't degrade

---

## Architecture Recommendations

### Suggested Refactors

1. **Create Modifier Calculator Service**
   ```javascript
   class ModifierCalculator {
     constructor(actor, rollType) {
       this.actor = actor;
       this.rollType = rollType;
     }
     
     calculate() {
       // Scan techniques
       // Check modifiers.appliesTo
       // Sum bonuses
       // Return structured object
     }
   }
   ```

2. **Create CLASH Resolver Class**
   ```javascript
   class CLASHResolver {
     constructor(attacker, defender, attackItem, defenseItem) {
       // Setup
     }
     
     async resolve() {
       // Build formulas with modifiers
       // Roll both sides
       // Handle ties
       // Apply results
     }
   }
   ```

3. **Create Effect Manager**
   ```javascript
   class EffectManager {
     static addTechniqueEffect(actor, technique) {
       // Create Active Effect
       // Set duration
       // Apply
     }
     
     static expireEffects(actor) {
       // Check combat round
       // Remove expired
     }
   }
   ```

4. **Create Constants Module**
   ```javascript
   export const CLASH_CONSTANTS = {
     INJURY_THRESHOLDS: { /*...*/ },
     EXHAUSTION_MAX: 12,
     SKILL_LEVEL_MIN: 2,
     SKILL_LEVEL_MAX: 6,
     // etc.
   };
   ```

---

## Documentation Gaps

### Missing Documentation

1. **Technique Modifier Format**
   - No guide on how to create technique modifiers
   - What values are valid for `appliesTo`?
   - What are valid `bonusType` values?

2. **GM Macro Guide Incomplete**
   - README mentions "See GM_MACROS.md"
   - Some functions not documented there

3. **No Developer Documentation**
   - No guide for extending the system
   - No API reference
   - No module interaction diagram

4. **No Migration Guide**
   - No guide for users upgrading from old system
   - No data migration scripts

---

## Conclusion

The CLASH system has a **solid foundation** with good modular architecture and comprehensive error handling in many areas. However, there are **critical functionality gaps** that prevent core CLASH mechanics from working as designed.

### Immediate Priorities:

1. Fix the modifier system (CRITICAL)
2. Apply exhaustion costs for techniques (CRITICAL)
3. Integrate Group CLASH (HIGH)
4. Implement CORE REST healing (HIGH)
5. Fix initiative attribute usage (MEDIUM)

### Recommended Timeline:

- **Week 1-2:** Critical fixes (Priority 1)
- **Week 3-4:** High priority features (Priority 2)
- **Week 5-6:** Medium priority improvements (Priority 3)
- **Ongoing:** Low priority enhancements (Priority 4)

### Estimated Total Effort:

- **Priority 1:** ~24 hours
- **Priority 2:** ~42 hours
- **Priority 3:** ~48 hours
- **Priority 4:** ~72+ hours
- **Total:** ~186+ hours of development work

With focused effort on Priority 1 and 2 items, the system can be made **production-ready in 4-6 weeks** of part-time development.

---

**End of Report**

