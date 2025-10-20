# CLASH Defense System - Testing Checklist

**Date:** October 16, 2025  
**Purpose:** Verify defense request logic and untrained defense work correctly

---

## Critical Fixes Made

1. ✅ **requestDefenseFromOwner no longer returns null** when defenseItems is empty
2. ✅ **promptDefender always offers untrained defense options** (6 attributes to choose from)
3. ✅ **Untrained defense success** correctly offers skill creation (was backwards - offered on failure)
4. ✅ **Defense dialog includes untrained options** even when character has defense skills
5. ✅ **Whisper logic sends to correct players** based on actor ownership

---

## Test Scenarios

### Test 1: Player with Defense Skills vs Player Attack
**Setup:**
- Player A attacks Player B
- Player B HAS defense skills (e.g., "Dodging")

**Expected Behavior:**
1. ✅ Player B gets whispered defense request
2. ✅ Dialog appears automatically to Player B
3. ✅ Dialog shows defense skills
4. ✅ Dialog also shows untrained options (below separator)
5. ✅ Player B can choose either skill or untrained
6. ✅ CLASH resolves correctly
7. ✅ Results appear in chat

**Test Command:**
```javascript
// As Player A (attacker):
// 1. Select Player B's token
// 2. Click an attack skill
// Player B should get dialog
```

---

### Test 2: Player with NO Defense Skills vs Player Attack
**Setup:**
- Player A attacks Player C
- Player C has NO defense skills

**Expected Behavior:**
1. ✅ Player C gets whispered defense request
2. ✅ Dialog appears automatically to Player C
3. ✅ Warning message shows "No Defense Skills" 
4. ✅ Dialog ONLY shows untrained options (6 attributes)
5. ✅ Player C chooses an attribute (e.g., Deftness)
6. ✅ CLASH resolves with untrained defense
7. ✅ If Player C wins (defense succeeds), offered to create defense skill
8. ✅ New skill locked to chosen attribute

**Test Command:**
```javascript
// As Player A:
// 1. Select Player C's token (player with NO defense skills)
// 2. Click an attack skill
// Player C should get dialog with ONLY untrained options
```

---

### Test 3: Player Attacks GM's NPC
**Setup:**
- Player attacks NPC
- NPC has defense skills

**Expected Behavior:**
1. ✅ GM gets whispered defense request
2. ✅ Dialog appears automatically to GM
3. ✅ Dialog shows NPC's defense skills
4. ✅ Dialog also shows untrained options
5. ✅ GM chooses defense
6. ✅ CLASH resolves
7. ✅ Injuries applied to NPC if hit

**Test Command:**
```javascript
// As Player:
// 1. Select GM's NPC token
// 2. Click an attack skill
// GM should get the dialog
```

---

### Test 4: Player Attacks NPC with NO Defense Skills
**Setup:**
- Player attacks NPC
- NPC has NO defense skills

**Expected Behavior:**
1. ✅ GM gets whispered defense request
2. ✅ Warning shows "NPC has no defense skills"
3. ✅ Dialog shows ONLY untrained options
4. ✅ GM chooses attribute for NPC
5. ✅ CLASH resolves with untrained
6. ✅ If NPC wins, GM may be offered to create defense skill

**Test Command:**
```javascript
// As Player:
// 1. Select NPC with no defense skills
// 2. Click an attack skill
// GM should get dialog with untrained options only
```

---

### Test 5: GM NPC Attacks Player with Defense
**Setup:**
- GM's NPC attacks Player
- Player has defense skills

**Expected Behavior:**
1. ✅ Player gets whispered defense request
2. ✅ Dialog appears to player
3. ✅ Shows player's defense skills + untrained options
4. ✅ Player chooses
5. ✅ CLASH resolves
6. ✅ Injuries applied if player loses

**Test Command:**
```javascript
// As GM:
// 1. Select player's token
// 2. Open NPC sheet, click attack skill
// Player should get dialog
```

---

### Test 6: GM NPC Attacks Player with NO Defense
**Setup:**
- GM's NPC attacks Player
- Player has NO defense skills

**Expected Behavior:**
1. ✅ Player gets whispered defense request
2. ✅ Warning shows "No defense skills"
3. ✅ Dialog shows ONLY untrained options (6 attributes)
4. ✅ Player chooses attribute
5. ✅ CLASH resolves
6. ✅ If player wins, offered to create defense skill

**Test Command:**
```javascript
// As GM:
// 1. Create/select player with NO defense skills
// 2. Select their token
// 3. Open NPC sheet, click attack skill
// Player should get dialog with untrained only
```

---

### Test 7: Whisper Permissions
**Setup:**
- 3+ players in game
- Player A attacks Player B

**Expected Behavior:**
1. ✅ ONLY Player B sees defense request (whispered)
2. ✅ Player C does NOT see the request
3. ✅ GM does NOT see the request (unless no player owner)
4. ✅ Only Player B's client shows the dialog

**Test Command:**
```javascript
// Have 3 players connected
// Player A attacks Player B
// Verify only Player B gets dialog
```

---

### Test 8: Untrained Defense Success → Skill Learning
**Setup:**
- Player with NO defense skills
- Successfully defends with untrained Deftness

**Expected Behavior:**
1. ✅ Player chooses "Untrained Deftness" from dialog
2. ✅ Defense roll happens
3. ✅ CLASH resolves - player WINS (defense succeeds)
4. ✅ Dialog appears: "Would you like to create a defense skill?"
5. ✅ If yes, skill creation dialog opens
6. ✅ Attribute locked to Deftness
7. ✅ Category pre-selected to "defense"
8. ✅ New skill starts at Level 2
9. ✅ Skill added to character

**Test Command:**
```javascript
// Set up character with no defense skills
// Get attacked
// Choose untrained defense
// Win the CLASH
// Should be offered skill creation
```

---

### Test 9: Multiple Defense Options
**Setup:**
- Character has multiple defense skills
- Also has untrained options available

**Expected Behavior:**
1. ✅ Dialog shows all defense skills at top
2. ✅ Separator line: "───── Untrained Options ─────"
3. ✅ All 6 attribute untrained options below
4. ✅ Can choose any option
5. ✅ Chosen option resolves correctly

**Visual Check:**
```
[Dodging (3d8)]
[Blocking (2d6)]
───── Untrained Options ─────
[Untrained Deftness (1d8)]
[Untrained Resilience (1d6)]
[Untrained Force (1d6)]
...
```

---

## Common Issues & Solutions

### Issue: Dialog doesn't appear
**Cause:** User is not the owner
**Check:** 
- Is the user the OWNER of the defender?
- For NPCs, is the user a GM?
- Check console for "should not handle this defense" message

**Fix:** Ensure proper permissions on actors

---

### Issue: Multiple players get the dialog
**Cause:** Multiple users have OWNER permission
**Check:** Actor permissions
**Fix:** Only one player should have OWNER permission (or all GMs for NPCs)

---

### Issue: No untrained options showing
**Cause:** Code bug (should be fixed now)
**Check:** Console for errors
**Fix:** Verify promptDefender includes untrained options

---

### Issue: Skill creation not offered after untrained success
**Cause:** Logic was backwards (offered on failure)
**Check:** defenseData.untrained flag and !defenseData.isSuccess
**Fix:** Applied - now correctly offers on defense success

---

## Debug Commands

### Check Who Owns Actor
```javascript
const actor = game.actors.getName("Character Name")
console.log("Type:", actor.type)
console.log("Owners:", game.users.filter(u => actor.testUserPermission(u, "OWNER")).map(u => u.name))
```

### Check Defense Items
```javascript
const actor = game.actors.getName("Character Name")
const defenseItems = actor.items.filter(i => i.type === "skill" && i.system.category === "defense")
console.log("Defense skills:", defenseItems.map(i => i.name))
```

### Manually Trigger Defense Request
```javascript
const defender = game.actors.getName("Defender Name")
const defenseItems = defender.items.filter(i => i.type === "skill" && i.system.category === "defense")
await game.clash.requestDefenseFromOwner({
  defender: defender,
  defenseItems: defenseItems,
  attackerName: "Test Attacker",
  attackName: "Test Attack",
  attackerFormula: "3d8"
})
```

---

## Expected Console Messages (for debugging)

When defense request is sent:
```
CLASH: Defender [Name] has type: [character/npc]
CLASH: [character/npc] detected, [routing to GM / finding owners]
CLASH: Final defender owners: [names]
CLASH: Whispering defense request to: [names]
```

When defense request is received:
```
CLASH: Processing defense request for [Name] (type: [type]) by user [User] (GM: [true/false])
CLASH: [NPC/Player character] defense - should handle: [true/false]
CLASH: User [Name] will handle this defense
```

If user should NOT handle:
```
CLASH: User [Name] should not handle this defense, ignoring
```

---

## Verification Checklist

After testing, verify:

- [ ] Players get defense dialogs for their own characters
- [ ] Players do NOT get dialogs for other players' characters
- [ ] GM gets dialogs for all NPCs
- [ ] Untrained options ALWAYS available in defense dialog
- [ ] Untrained options work correctly when chosen
- [ ] Skill creation offered on untrained defense success
- [ ] No permission errors in console
- [ ] Whispers go to correct users only
- [ ] Multiple owners handled correctly
- [ ] No defense skills = dialog still appears with untrained only

---

## Success Criteria

✅ **All test scenarios pass**  
✅ **No console errors**  
✅ **Right players get right dialogs**  
✅ **Untrained defense always available**  
✅ **Skill learning on success works**

---

*Use this checklist to systematically test the defense system after the fixes*

