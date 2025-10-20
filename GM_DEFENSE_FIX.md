# GM Defense Prompt Fix

## Issue
The gamemaster was not receiving prompts when no player owns a token or character during combat defense requests.

## Root Cause
The original `requestDefenseFromOwner` function in the combat module only looked for players who had the defender as their character (`u.character === defender`). This meant:

1. **NPCs** without player owners would fail to prompt anyone
2. **Unassigned characters** would not prompt the GM
3. **Token ownership** was not being checked properly

## Solution
Updated the `requestDefenseFromOwner` function in `scripts/modules/combat.js` to:

### 1. Enhanced Owner Detection
```javascript
// Find the owner of the defender
let owner = game.users.find(u => u.character === defender);

// Also check for token ownership if we have a token
if (!owner && defenderToken) {
  owner = game.users.find(u => u.id === defenderToken.actorLink ? defender.ownership[u.id] : defenderToken.ownership[u.id]);
}
```

### 2. GM Fallback Logic
```javascript
// If no player owns this character, check if it's an NPC or GM-controlled
if (!owner) {
  // Check if this is an NPC (type === "npc")
  if (defender.type === "npc") {
    // For NPCs, the GM should handle the defense
    if (game.user.isGM) {
      return await this.promptDefender({defender, defenseItems, attackerName, attackName});
    } else {
      // Non-GM players can't control NPCs, so we'll use a default defense
      return await this.getDefaultDefense(defender, defenseItems);
    }
  } else {
    // For characters without owners, check if GM should handle it
    if (game.user.isGM) {
      return await this.promptDefender({defender, defenseItems, attackerName, attackName});
    } else {
      ui.notifications.warn(`No player controls ${defender.name}. Only the GM can handle this defense.`);
      return null;
    }
  }
}
```

### 3. Improved Defense Dialog
Enhanced the `promptDefender` function to:
- Check user permissions properly
- Show clear GM indicators in the dialog
- Handle both player and GM-controlled characters

### 4. Default Defense for NPCs
Added `getDefaultDefense` method that automatically rolls defense for NPCs when non-GM players can't control them.

## Behavior After Fix

### For NPCs:
- **GM**: Gets a defense dialog to choose and roll defense
- **Players**: NPC automatically defends using first available defense skill

### For Unassigned Characters:
- **GM**: Gets a defense dialog to control the character
- **Players**: Gets a warning that only GM can handle the defense

### For Player-Owned Characters:
- **Owner**: Gets the defense dialog as before
- **Others**: Gets permission warning

## Testing
To test the fix:

1. **Create an NPC** without assigning it to any player
2. **Attack the NPC** with a player character
3. **Verify** that the GM receives a defense prompt
4. **Test** with different user roles (GM vs Player)

## Files Modified
- `scripts/modules/combat.js` - Main fix implementation
- `GM_DEFENSE_FIX.md` - This documentation

## Backward Compatibility
This fix is fully backward compatible and doesn't change the behavior for existing player-owned characters.
