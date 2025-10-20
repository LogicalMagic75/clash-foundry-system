# Mook Name Sync Final Fix

## Problem Identified
When changing the name in a mook's character sheet, it was updating ALL mook tokens created from the same original actor, instead of just the specific mook that opened the sheet.

## Root Cause
- Unlinked tokens (mooks) share the same `actor.id` but have unique `token.id`
- My previous code was finding ALL tokens with the same `actor.id` and updating them all
- I needed to identify which specific token opened the character sheet

## Solution

### 1. Use `this.token` Property
Foundry VTT provides a `token` property on actor sheets that references the specific token that opened the sheet.

### 2. Smart Token Update Logic
**File**: `scripts/modules/actors.js`

```javascript
async updateTokenName(newName) {
  // Check if this actor sheet is associated with a specific token
  if (this.token) {
    // This is an unlinked token (mook) - only update the specific token that opened this sheet
    await this.token.update({ name: newName });
    ui.notifications.info(`Updated token name: ${newName}`);
    return;
  }
  
  // If no associated token, this is likely a linked actor sheet
  // Find all linked tokens associated with this actor
  const linkedTokens = [];
  for (const scene of game.scenes) {
    if (scene.tokens) {
      for (const token of scene.tokens) {
        if (token.actor && token.actor.id === this.actor.id && token.actorLink) {
          linkedTokens.push({ scene: scene, token: token });
        }
      }
    }
  }
  
  // Update all linked tokens
  for (const { scene, token } of linkedTokens) {
    await token.update({ name: newName });
  }
}
```

## Expected Behavior

### Linked Tokens
- ✅ Change actor name → Updates all linked tokens with the same `actor.id`
- ✅ Change token name → Updates the actor name
- ✅ Perfect bidirectional sync for all linked tokens

### Unlinked Tokens (Mooks)
- ✅ Change actor name → Updates only the specific token that opened the sheet (`this.token`)
- ✅ Change token name → Updates the actor name
- ✅ Each mook is completely independent
- ✅ No interference between different mooks

## Key Insight
The `this.token` property on actor sheets is the key to identifying which specific token opened the sheet. This allows us to update only the correct token for unlinked tokens (mooks) while still updating all linked tokens for regular actors.

## Result
Now the system provides the correct behavior:
- **Mook independence**: Each mook's name changes only affect that specific mook
- **Linked token sync**: All linked tokens stay synchronized with their actor
- **Bidirectional sync**: Changes in either direction (sheet ↔ token) work correctly
- **Standard Foundry behavior**: Matches what users expect from Foundry VTT systems
