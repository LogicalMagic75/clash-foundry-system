# Session Change Log

## Overview
This document tracks all changes and fixes made during the current development session.

---

## 1. Untrained Rolls Implementation

### **Problem**: Missing untrained roll functionality
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/rolls.js`
- `scripts/modules/dialogs.js`
- `scripts/modules/actors.js`
- `scripts/modules/combat.js`
- `scripts/system.js`

### **Changes Made**:
- ✅ Added untrained roll buttons to each attribute on character sheet
- ✅ Added untrained roll option to CLASH dialog with attribute selection
- ✅ Implemented skill creation dialog on untrained roll success
- ✅ Made initiative default to Deftness if no initiative skill exists
- ✅ Added 'initiative' as skill/technique category

### **CLASH Rules Compliance**:
- Untrained actions roll single die based on attribute's die size
- Success allows learning new skill at Level 2
- Initiative uses Deftness for untrained characters

---

## 2. Untrained CLASH Integration

### **Problem**: Untrained rolls were simple dice rolls, not proper CLASH mechanics
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/rolls.js`
- `scripts/modules/combat.js`
- `scripts/system.js`

### **Changes Made**:
- ✅ Modified untrained rolls to initiate CLASH with GM
- ✅ Added action type selection (Generic Action vs Attack)
- ✅ Implemented GM defense dialog with flexible response options
- ✅ Added CLASH resolution integration with proper mechanics
- ✅ Maintained skill creation on success

### **User Experience**:
- Player clicks untrained roll → Chooses action type → GM gets response dialog
- GM can set opposition (skill/attribute/fixed/none) and describe outcomes
- Full CLASH mechanics with proper resolution

---

## 3. Flexible GM Response System

### **Problem**: GM defense dialog was too focused on combat, couldn't handle environmental/social challenges
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`

### **Changes Made**:
- ✅ Added challenge type selection (Combat, Environmental, Social, Investigation, Other)
- ✅ Enhanced opposition options (Skill, Attribute, Fixed, No Opposition)
- ✅ Added custom success/failure descriptions
- ✅ Implemented challenge-specific outcome handling
- ✅ Added visual result indicators with color coding

### **Challenge Types Supported**:
- **Combat**: Damage/injury mechanics
- **Environmental**: Success/failure (climbing, jumping, etc.)
- **Social**: Influence/resistance (persuasion, intimidation, etc.)
- **Investigation**: Discovery/clue mechanics
- **Other**: Any other challenge type

---

## 4. Simultaneous Dice Rolling Fix

### **Problem**: Untrained CLASH was rolling dice sequentially instead of simultaneously
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/rolls.js`
- `scripts/modules/combat.js`

### **Changes Made**:
- ✅ Modified untrained CLASH to pass attacker formula instead of rolling immediately
- ✅ Updated GM dialog to roll both dice simultaneously when GM responds
- ✅ Fixed CLASH rules compliance for simultaneous rolling
- ✅ Updated chat messages to show attacker formula instead of total
- ✅ Ensured fair resolution with no premature dice rolling

### **CLASH Rules Compliance**:
- Both attacker and opposition dice roll at the same time
- No sequential rolling that could influence outcomes
- Proper CLASH mechanics maintained

---

## 5. Locked Attribute Skill Creation

### **Problem**: Skill creation dialog allowed changing attribute from the one initially rolled
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/dialogs.js`

### **Changes Made**:
- ✅ Locked attribute field when called from untrained success
- ✅ Added visual indicators (disabled field, explanatory text)
- ✅ Updated dialog title to show specific attribute
- ✅ Added hidden input to ensure correct attribute submission
- ✅ Maintained normal functionality for regular skill creation

### **User Experience**:
- **From Untrained Success**: Attribute locked, title shows "Create New [Attribute] Skill"
- **Normal Creation**: Fully editable attribute field
- **Visual Feedback**: Clear indication of why attribute is locked

---

## 6. Name Synchronization System

### **Problem**: Token names and character sheet names were not syncing properly
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/actors.js`
- `scripts/system.js`

### **Changes Made**:
- ✅ Implemented bidirectional name sync between character sheets and tokens
- ✅ Added proper handling for linked vs unlinked tokens
- ✅ Created simplified sync logic (linked tokens only)
- ✅ Added token update hooks for name changes
- ✅ Maintained independence for unlinked tokens (mooks)

### **Token Types**:
- **Linked Tokens**: Sync bidirectionally with their actor
- **Unlinked Tokens**: Self-contained, no sync needed

---

## 7. Dialog Height Improvements

### **Problem**: Dialog fields were too small to properly display text
**Date**: Current Session  
**Files Modified**: 
- `styles/clash.css`

### **Changes Made**:
- ✅ Increased minimum height for dialog inputs, selects, and textareas
- ✅ Improved line height for better text readability
- ✅ Added specific styling for select options with proper padding
- ✅ Enhanced dialog window content with better height management
- ✅ Added word wrapping for long text in select options

---

## 8. GM Management System

### **Problem**: No way for GM to manually modify NPC injury and exhaustion
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/gm-management.js` (new file)
- `scripts/system.js`

### **Changes Made**:
- ✅ Created comprehensive GM management module
- ✅ Added injury management (view, reset, add custom injuries)
- ✅ Added exhaustion management (view, reset, set custom values)
- ✅ Implemented user-friendly dialog interfaces
- ✅ Added proper error handling and validation

---

## 9. Healing System Fixes

### **Problem**: Healing subsystem wasn't applying healing to injury penalties
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/healing.js`

### **Changes Made**:
- ✅ Fixed injury data access (direct access instead of nested)
- ✅ Updated injury penalty recalculation after healing
- ✅ Added logic to remove completely healed injuries
- ✅ Fixed injury removal integration with CLASHInjuries module
- ✅ Maintained proper healing mechanics

---

## 10. Die Size Attribute Linking

### **Problem**: Die type for CLASH dice pools was unlinked from attributes
**Date**: Current Session  
**Files Modified**: 
- `templates/items/skill-sheet.hbs`
- `templates/items/technique-sheet.hbs`
- `styles/clash.css`

### **Changes Made**:
- ✅ Removed redundant "Die Size" dropdown from item sheets
- ✅ Added read-only die size display derived from selected attribute
- ✅ Added CSS styling for die display elements
- ✅ Maintained attribute-determined die size mechanics
- ✅ Improved user interface clarity

---

## 11. Level 2 Default Implementation

### **Problem**: Skills and techniques weren't defaulting to level 2 as per CLASH rules
**Date**: Current Session  
**Files Modified**: 
- `template.json`
- `templates/items/skill-sheet.hbs`
- `templates/items/technique-sheet.hbs`
- `scripts/modules/dialogs.js`
- `scripts/modules/standalone.js`

### **Changes Made**:
- ✅ Updated template.json to default techniques to level 2
- ✅ Changed minimum level from 1 to 2 in item sheets
- ✅ Updated creation dialogs to default to level 2
- ✅ Maintained CLASH rules compliance for skill progression

---

## 12. Level Field Conflict Resolution

### **Problem**: Level field appeared in both character sheet and item sheets, causing conflicts
**Date**: Current Session  
**Files Modified**: 
- `templates/actors/character-sheet.hbs`

### **Changes Made**:
- ✅ Made level field read-only on character sheet
- ✅ Kept level field editable only on item sheets
- ✅ Maintained proper data flow and user experience
- ✅ Resolved editing conflicts between sheets

---

## 13. Injury System Compliance Fix

### **Problem**: Injury and damage subsystem didn't follow CLASH core rules
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/injuries.js`

### **Changes Made**:
- ✅ Rewrote injury severity calculation to follow CLASH Injury Severity Table
- ✅ Removed incorrect resilience-based resistance
- ✅ Implemented direct damage-to-injury conversion
- ✅ Updated injury notifications to remove resistance references
- ✅ Maintained proper CLASH rules compliance

---

## 14. Tie Handling Implementation

### **Problem**: System wasn't rerolling ties in CLASH as per core rules
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`

### **Changes Made**:
- ✅ Implemented tie detection and reroll mechanics
- ✅ Added roll history tracking for rerolls
- ✅ Updated result display to show reroll information
- ✅ Maintained proper CLASH tie handling rules
- ✅ Added comprehensive tie resolution system

---

## Session Summary

### **Total Files Modified**: 15
### **New Files Created**: 1 (gm-management.js)
### **Major Features Implemented**: 14
### **CLASH Rules Compliance**: ✅ All changes maintain proper CLASH mechanics

### **Key Achievements**:
- Complete untrained roll system with CLASH integration
- Flexible GM response system for all challenge types
- Proper simultaneous dice rolling mechanics
- Comprehensive name synchronization
- Full GM management tools
- Complete healing and injury system fixes
- Attribute-die size linking
- Level 2 defaults for skills/techniques
- Resolved level field conflicts
- CLASH-compliant injury system
- Proper tie handling
- Enhanced dialog usability

---

## 15. NPC Attack and Permission Fixes

### **Problem**: Two critical issues with NPC attacks
1. **Missing GM CLASH Response Dialog**: When players attack NPCs, GM wasn't getting defense dialog
2. **Permission Error**: Players were trying to apply injuries to NPCs, causing permission errors

**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`
- `scripts/modules/injuries.js`

### **Changes Made**:
- ✅ **Fixed GM Defense Request**: Modified `requestDefenseFromOwner` to always request GM response for NPCs
- ✅ **Added `requestGMDefenseForNPC`**: New function to properly notify GM when players attack NPCs
- ✅ **Added Permission Checks**: Added GM-only restrictions for injury application to NPCs
- ✅ **Enhanced Error Handling**: Added proper warnings and notifications for permission violations
- ✅ **Maintained Player Functionality**: Players can still attack NPCs, but GM handles defense and injuries

### **Technical Details**:
- **GM Defense Request**: NPCs now always trigger GM defense dialog regardless of who initiated attack
- **Permission Validation**: Both `applyDamage` and `applyInjury` functions check GM permissions for NPCs
- **User Experience**: Clear notifications inform users about permission restrictions
- **Chat Integration**: GM gets proper chat messages requesting defense for NPCs

### **User Experience**:
- **Player Attacks NPC**: Player rolls attack → GM gets defense request → GM handles defense and injuries
- **Permission Protection**: Players cannot modify NPC data, preventing permission errors
- **Clear Feedback**: Users get appropriate warnings when attempting unauthorized actions

---

## 16. Complete CLASH System Rewrite

### **Problem**: The entire CLASH resolution system was broken and not following proper flow
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/rolls.js`
- `scripts/modules/combat.js`

### **Changes Made**:
- ✅ **Unified CLASH Flow**: All ability rolls now initiate CLASH (no more separate handling)
- ✅ **Proper Response Logic**: 
  - Non-target abilities → GM always responds
  - Target = NPC → GM responds
  - Target = Player → That player responds
- ✅ **Simultaneous Dice Rolling**: Both attacker and defender roll at the same time
- ✅ **Automated Resolution**: GM handles all resulting actions (injuries, exhaustion, etc.)
- ✅ **Enhanced User Experience**: Clear CLASH result display with proper formatting

### **Technical Implementation**:
- **`rollItem`**: Now always calls `initiateClash` for all abilities
- **`initiateClash`**: Determines who should respond based on target type
- **`performClash`**: Handles the actual CLASH with proper responder routing
- **`performSimultaneousClash`**: New function for simultaneous dice rolling
- **`displayClashResult`**: Enhanced result display with damage information

### **CLASH Flow Now**:
1. **Player/GM rolls ability** → `rollItem` → `initiateClash`
2. **Determine responder** → Non-target/NPC = GM, Player = that player
3. **Simultaneous rolling** → Both sides roll dice at same time
4. **Automated resolution** → GM applies injuries, exhaustion, etc.
5. **Clear results** → Enhanced chat display with success/failure

### **User Experience**:
- **Consistent Flow**: All abilities follow the same CLASH process
- **Proper Role Separation**: GM handles NPCs, players handle their characters
- **Simultaneous Rolling**: No more sequential dice rolling
- **Automated Actions**: GM automatically applies results
- **Clear Feedback**: Enhanced result display with damage information

---

## 17. CLASH Response Routing Fixes

### **Problem**: Two issues with CLASH response routing
1. **GM attacking player**: GM was receiving the CLASH response prompt instead of the player
2. **Player attacking NPC**: Getting "Only the GM can handle untrained CLASH defense" message

**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`

### **Changes Made**:
- ✅ **Fixed GM Defense Request**: Removed check for current user being GM in `requestDefenseFromGM`
- ✅ **Fixed Player Defense Routing**: Modified `requestDefenseFromOwner` to only show dialog to defender's owner
- ✅ **Enhanced Permission Logic**: Updated `promptDefender` to properly check ownership vs GM control
- ✅ **Improved User Experience**: Added proper notifications for defense requests

### **Technical Details**:
- **`requestDefenseFromGM`**: Now checks for active GM availability instead of current user being GM
- **`requestDefenseFromOwner`**: Only shows dialog to defender's owner, sends notification to others
- **`promptDefender`**: Distinguishes between owner control and GM control of NPCs
- **Permission Logic**: Proper separation between player ownership and GM control

### **User Experience**:
- **GM Attacks Player**: Defense request sent to player, not shown to GM
- **Player Attacks NPC**: GM gets proper defense request without permission errors
- **Clear Notifications**: Users get appropriate feedback about defense requests
- **Proper Role Separation**: Each user only sees dialogs for characters they control

---

## 18. Restored Working CLASH Defense System

### **Problem**: The refactored CLASH system was broken compared to the working backup system
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`
- `scripts/system.js`

### **Changes Made**:
- ✅ **Restored Flag-Based System**: Brought back the working chat-based flag system from backup
- ✅ **Restored Chat Hook**: Added `createChatMessage` hook to automatically detect defense requests
- ✅ **Restored Polling System**: Brought back the robust polling mechanism for defense responses
- ✅ **Enhanced Cross-User Communication**: Proper Foundry messaging system for defense requests
- ✅ **Automatic Defense Dialogs**: Defense dialogs now appear automatically for the right user

### **Technical Implementation**:
- **`requestDefenseFromOwner`**: Restored flag-based system with chat messages and polling
- **`handleDefenseRequest`**: New chat hook handler for automatic defense dialog display
- **Chat Message Flags**: Uses Foundry's built-in flag system for cross-user communication
- **Polling Mechanism**: Robust 60-second timeout with 500ms polling intervals
- **Automatic Cleanup**: Request messages are automatically deleted after processing

### **How It Works Now**:
1. **Attack Initiated** → Defense request sent via chat message with flags
2. **Chat Hook Detects** → `createChatMessage` hook automatically triggers
3. **Permission Check** → Only the defender's owner sees the dialog
4. **Defense Dialog** → Automatically appears for the right user
5. **Response Sent** → Defense response sent back via chat message flags
6. **Polling Detects** → Original requester polls for and receives response
7. **CLASH Resolved** → Simultaneous rolling and proper resolution

### **User Experience**:
- **Automatic Dialogs**: Defense dialogs appear automatically for the right user
- **No Manual Steps**: No need to open character sheets or manually trigger responses
- **Cross-User Communication**: Works seamlessly between different users
- **Robust System**: Handles timeouts, errors, and edge cases gracefully
- **Clean Interface**: Request messages are automatically cleaned up

---

## 19. Fixed CLASH Defense Dialog Permissions

### **Problem**: Defense dialogs were showing to the wrong users
1. **NPC attacks player**: Both player AND GM saw the defense dialog (should be only player)
2. **Player attacks NPC**: Only player saw the defense dialog (should be only GM)

**Date**: Current Session  
**Files Modified**: 
- `scripts/system.js`

### **Changes Made**:
- ✅ **Fixed Permission Logic**: Updated `handleDefenseRequest` to use proper role-based permissions
- ✅ **NPC Defense**: Only GM can handle NPC defense dialogs
- ✅ **Player Defense**: Only the player who owns the character can handle their defense dialogs
- ✅ **Clear Role Separation**: Eliminated dual dialog display issues

### **Technical Details**:
- **Previous Logic**: `defenderActor.testUserPermission(game.user, "OWNER") || (game.user.isGM && defenderActor.type === "npc")`
- **New Logic**: 
  - If NPC → Only GM can handle
  - If Player Character → Only owner can handle
- **Result**: Each defense dialog shows to exactly one user

### **User Experience**:
- **NPC Attacks Player**: Only the player sees the defense dialog
- **Player Attacks NPC**: Only the GM sees the defense dialog
- **No Target Actions**: Only the GM sees the defense dialog
- **Clean Interface**: No duplicate dialogs or confusion about who should respond

---

## 20. Debugging CLASH Defense Dialog Permissions

### **Problem**: Defense dialogs still showing to wrong users despite permission fixes
**Date**: Current Session  
**Files Modified**: 
- `scripts/system.js`

### **Changes Made**:
- ✅ **Added Whisper Check**: Added check to ensure defense requests are only processed by intended recipients
- ✅ **Added Debug Logging**: Added console logging to track which users are processing defense requests
- ✅ **Enhanced Message Filtering**: Improved filtering to prevent cross-user dialog display

### **Technical Details**:
- **Whisper Validation**: Check if message.whisper includes current user ID before processing
- **Debug Logging**: Track which users are processing defense requests and why
- **Message Filtering**: Only process defense requests meant for the current user

### **Debugging Approach**:
- Added console logs to track defense request processing
- Monitor which users receive and process defense requests
- Identify if the issue is in message delivery or dialog display

---

## 21. Fixed CLASH Defense Permission and Notification Errors

### **Problem**: Defense system working correctly but with permission and notification errors
**Date**: Current Session  
**Files Modified**: 
- `scripts/system.js`
- `scripts/modules/combat.js`

### **Issues Identified**:
1. **Permission Error**: Player couldn't delete chat messages they didn't own
2. **Notification Error**: `Cannot set properties of null (setting 'hidden')` in notification system
3. **Cross-User Notifications**: Notifications showing to wrong users

### **Changes Made**:
- ✅ **Fixed Message Deletion**: Added permission check before attempting to delete chat messages
- ✅ **Enhanced Error Handling**: Added proper error handling for message deletion failures
- ✅ **Cleaned Up Debug Logging**: Removed debug console logs that were cluttering output
- ✅ **Improved Notification Logic**: Clarified notification flow and timing

### **Technical Details**:
- **Message Deletion**: Only attempt to delete messages if user has OWNER permission
- **Error Handling**: Graceful handling of permission errors with console warnings
- **Notification Flow**: Notifications shown to attacker, not defender
- **Permission Validation**: Proper permission checks before all operations

### **User Experience**:
- **No More Permission Errors**: Players can't accidentally try to delete messages they don't own
- **Clean Console Output**: No more debug spam or error messages
- **Proper Notifications**: Notifications appear to the right users at the right time
- **Smooth Operation**: Defense system works without errors or warnings

---

## 22. Fixed NPC Defense Request Routing

### **Problem**: When player attacks NPC, the player was getting the defense dialog instead of the GM
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`

### **Root Cause**: The `requestDefenseFromOwner` function was using generic ownership logic that didn't properly distinguish between NPCs and player characters

### **Changes Made**:
- ✅ **Explicit NPC Handling**: NPCs now always route defense requests to GM
- ✅ **Explicit Player Handling**: Player characters route to their owners
- ✅ **Clear Type-Based Logic**: Defense routing now based on defender type, not generic ownership
- ✅ **Proper Fallback**: Player characters without owners still fall back to GM

### **Technical Details**:
- **Previous Logic**: Generic ownership check that could incorrectly identify players as NPC owners
- **New Logic**: 
  - If `defender.type === "npc"` → Always send to GM
  - If `defender.type === "character"` → Send to player owners, fallback to GM
- **Result**: Proper role separation for defense requests

### **User Experience**:
- **Player Attacks NPC**: Only GM sees the defense dialog
- **NPC Attacks Player**: Only player sees the defense dialog
- **Player Attacks Player**: Only the target player sees the defense dialog
- **No Target Actions**: Only GM sees the defense dialog

---

## 23. Fixed Injury Application in CLASH System

### **Problem**: System was not applying injuries after successful CLASH attacks
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`

### **Root Cause**: Injury application was happening in the wrong place and with incorrect permission checks

### **Changes Made**:
- ✅ **Fixed Injury Application Location**: Moved injury application to `requestDefenseFromOwner` response handling
- ✅ **Proper GM-Only Logic**: Only GM can apply injuries when processing defense responses
- ✅ **Correct Timing**: Injuries applied after CLASH resolution, not during simultaneous rolling
- ✅ **Enhanced Logging**: Added debug logging for injury application

### **Technical Details**:
- **Previous Issue**: `performSimultaneousClash` was trying to apply injuries but with wrong user context
- **New Logic**: Injuries applied in `requestDefenseFromOwner` when GM processes defense response
- **Permission Check**: `game.user.isGM` ensures only GM can apply injuries
- **Proper Flow**: Player attacks → GM gets defense dialog → GM responds → GM applies injuries

### **User Experience**:
- **Player Attacks NPC**: Player initiates attack, GM handles defense and applies injuries
- **NPC Attacks Player**: NPC initiates attack, player handles defense, GM applies injuries
- **Proper Role Separation**: Only GM can modify character injury states
- **Automatic Application**: Injuries applied automatically after successful attacks

---

## 24. Fixed Injury Application to Token Instances

### **Problem**: System was applying injuries to base actors instead of specific token instances
**Date**: Current Session  
**Files Modified**: 
- `scripts/modules/combat.js`

### **Root Cause**: Injury application was using the base actor instead of the specific token's actor instance

### **Changes Made**:
- ✅ **Token Instance Targeting**: Injuries now applied to specific token instances, not base actors
- ✅ **Unlinked Token Support**: Proper handling of unlinked tokens with independent injury states
- ✅ **Fallback Logic**: Falls back to base actor if token instance not found
- ✅ **Enhanced Logging**: Added debug logging to show which actor is being targeted

### **Technical Details**:
- **Previous Issue**: `defender` parameter was the base actor, affecting all instances
- **New Logic**: Uses `defenderTokenId` and `defenderSceneId` to find specific token instance
- **Token Retrieval**: `scene.tokens.get(defenderTokenId).actor` gets the token's actor
- **Independent States**: Each unlinked token now has its own injury state

### **User Experience**:
- **Multiple NPCs**: Each "Enemy 2" token has independent injuries
- **Unlinked Tokens**: Mooks and NPC instances maintain separate injury states
- **Proper Targeting**: Injuries applied to the specific token that was attacked
- **No Cross-Contamination**: Attacking one token doesn't affect other instances

---

### **System Status**: ✅ Fully functional CLASH system with proper token instance injury application
