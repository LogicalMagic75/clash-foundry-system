# CLASH System - GM Macros & Commands

This document provides useful macros and commands for Game Masters running CLASH in Foundry VTT.

## Rest Management

### Party BREAK (All Players)
Applies a BREAK (~1 hour rest) to all player characters. Reduces exhaustion by half (minimum 3).

**Macro:**
```javascript
game.clash.partyBreak();
```

### Party CORE REST (All Players)
Applies a CORE REST (~8 hours) to all player characters. Resets exhaustion and heals stabilized injuries.

**Macro:**
```javascript
game.clash.partyCoreRest();
```

### Selected Tokens BREAK
Applies BREAK to currently selected token(s).

**Macro:**
```javascript
game.clash.takeBreak();
```

### Selected Tokens CORE REST
Applies CORE REST to currently selected token(s).

**Macro:**
```javascript
game.clash.takeCoreRest();
```

### Specific Actor BREAK
```javascript
const actor = game.actors.getName("Character Name");
game.clash.takeBreak(actor);
```

### Specific Actor CORE REST
```javascript
const actor = game.actors.getName("Character Name");
game.clash.takeCoreRest(actor);
```

## Combat Management

### Environmental CLASH
For challenges against environmental/abstract opposition (doors, traps, poison, etc.) as seen in the core rules example with Nedra forcing open a door.

**Automatic Trigger:**
When a player clicks on a skill with `"type": "other"` (like Athletics, Stealth, Knowledge, etc.), the system:
1. **Posts player info to chat** (name, skill, dice pool, Upper Hand status)
2. **Opens GM opposition dialog** directly
3. **Rolls both sides** and shows results

**Manual GM Macro:**
```javascript
game.clash.environmentalClash();
```

This opens a two-step dialog:
1. **Player Info**: Name, skill, dice pool
2. **Opposition Info**: Name (e.g., "Heavy Stone Door"), dice pool (e.g., 3d12)
3. Both rolls are made and result is shown with success/failure

**Example Use Cases:**
- Forcing open a stuck door (3d12)
- Resisting poison (2d8)
- Navigating a trap (4d10)
- Withstanding environmental effects
- Climbing a wall (Athletics)
- Sneaking past guards (Stealth)
- Researching information (Knowledge)

### Group CLASH
For collaborative challenges where multiple characters work together (lifting heavy objects, complex tasks, etc.).

**How it works:**
1. **Player toggles Group CLASH mode** on their character sheet
2. **Player clicks a skill/technique** → System initiates Group CLASH
3. **Other players get support prompts** → They choose to support or decline
4. **GM sets opposition** → System rolls all together
5. **Results show** lead roll + support rolls + complications (if >50% supporters fail)

**Example Use Cases:**
- Lifting a heavy boulder (Force-based)
- Hacking a complex system (Reason-based)
- Moving stealthily as a group (Deftness-based)
- Intimidating a crowd (Will-based)

### Reroll Initiative
Re-rolls initiative for all combatants in the active combat.

**Macro:**
```javascript
game.clash.rerollInitiative();
```

## Injury & Exhaustion Management

### Add Exhaustion to Selected Token
```javascript
const actor = canvas.tokens.controlled[0]?.actor;
if (actor) {
  game.clash.addExhaustion(actor, 3, "strenuous activity");
}
```

### Manual Injury Application
```javascript
const actor = canvas.tokens.controlled[0]?.actor;
if (actor) {
  game.clash.applyInjury({
    actor: actor,
    severity: "Moderate",
    penalty: -2,
    injuryDie: 8,
    source: "Trap damage"
  });
}
```

## Item Creation

### Create Standalone Skill
Opens dialog to create a skill item in the Items directory.

**Macro:**
```javascript
game.clash.createStandaloneSkill();
```

### Create Standalone Technique
Opens dialog to create a technique item in the Items directory.

**Macro:**
```javascript
game.clash.createStandaloneTechnique();
```

## Utility Commands

### Check Actor Status
```javascript
const actor = game.actors.getName("Character Name");
console.log("Injury Penalty:", actor.system.resources.injuryPenalty);
console.log("Exhaustion:", actor.system.resources.exhaustionPoints);
console.log("Injuries:", actor.system.injuries);
```

### Clear All Injuries (Emergency)
```javascript
const actor = canvas.tokens.controlled[0]?.actor;
if (actor) {
  await actor.update({
    "system.injuries": [],
    "system.resources.injuryPenalty": 0
  });
  ui.notifications.info("All injuries cleared.");
}
```

### Reset Exhaustion to Zero
```javascript
const actor = canvas.tokens.controlled[0]?.actor;
if (actor) {
  await actor.update({"system.resources.exhaustionPoints": 0});
  ui.notifications.info("Exhaustion reset.");
}
```

## How to Create Macros

1. Right-click on the macro hotbar
2. Click "Create Macro"
3. Set Type to "Script"
4. Paste the code from above
5. Name it appropriately
6. Click "Execute Script" (or drag to hotbar)

## Tips

- **Token Selection**: Many functions work on selected tokens when no actor is specified
- **Party Functions**: `partyBreak()` and `partyCoreRest()` affect ALL player characters
- **Chat Output**: Most functions post results to chat for transparency
- **Error Handling**: Functions will notify you if something goes wrong

## Quick Reference

| Function | Purpose |
|----------|---------|
| `game.clash.environmentalClash()` | CLASH vs environment/abstract opposition |
| Group CLASH Toggle | Toggle on character sheet for collaborative challenges |
| `game.clash.partyBreak()` | BREAK for all players |
| `game.clash.partyCoreRest()` | CORE REST for all players |
| `game.clash.takeBreak()` | BREAK for selected token(s) |
| `game.clash.takeCoreRest()` | CORE REST for selected token(s) |
| `game.clash.rerollInitiative()` | Reroll initiative in combat |
| `game.clash.createStandaloneSkill()` | Create skill item |
| `game.clash.createStandaloneTechnique()` | Create technique item |
| `game.clash.addExhaustion(actor, points, source)` | Add exhaustion manually |
| `game.clash.applyInjury({...})` | Apply injury manually |

