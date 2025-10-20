# CLASH System - Game Master Guide

Welcome, Game Master! This guide covers everything you need to run CLASH games in Foundry VTT.

---

## Quick Reference

### Essential GM Commands

```javascript
// Environmental CLASH
game.clash.environmentalClash()

// Group CLASH (GM tool)
game.clash.groupClash()

// Party Management
game.clash.partyBreak()
game.clash.partyCoreRest()
game.clash.resetPartyShine()

// Initiative Management
game.clash.rerollInitiative()
game.clash.displayInitiativeOrder()

// Injury/Exhaustion Management
game.clash.manageInjuries()
game.clash.manageExhaustion()
game.clash.addCustomInjury(actor, severity, penalty, description)
game.clash.setCustomExhaustion(actor, points)

// Item Creation
game.clash.createStandaloneSkill()
game.clash.createStandaloneTechnique()
```

---

## Running Combat

### Setup
1. Create combat encounter from combat tracker
2. Add combatants (drag tokens or actors)
3. Start combat
4. Initiative rolls automatically (or use `game.clash.rerollInitiative()`)

### Combat Flow
1. **Player's Turn:**
   - Player selects target (if attacking)
   - Player clicks skill on their sheet
   - If attacking, defender is prompted automatically
   - Results appear in chat
   - Injuries applied automatically

2. **NPC Turn:**
   - You control the NPC
   - Select target
   - Click NPC's skill
   - Same flow as player

3. **Environmental Challenges:**
   - Player attempts action
   - You respond with difficulty
   - Use `game.clash.environmentalClash()` for guided setup

### Automatic Features
- ✅ Initiative rolled automatically
- ✅ Defense prompts sent to correct player
- ✅ Injuries calculated and applied
- ✅ Ties automatically rerolled
- ✅ Incapacitation tracked

---

## Managing NPCs

### Creating NPCs
1. Create new Actor (NPC type)
2. Set attributes (die sizes)
3. Add skills and techniques
4. Set initiative skill if desired

### NPC Combat
- You defend for all NPCs
- Defense prompts come to you as GM
- Choose NPC's defense or roll untrained
- Injuries applied automatically

### Quick NPC Creation
- Use compendium packs for premade skills
- Drag skills from compendium to NPC sheet
- Adjust levels as needed
- Copy skills between NPCs

---

## Environmental CLASH

### When to Use
- Doors, locks, traps
- Natural hazards
- Abstract obstacles
- Non-combat challenges

### Running Environmental CLASH

**Method 1: From Player Action**
- Player rolls their skill
- You see the result in chat
- Respond with opposition
- Compare totals

**Method 2: GM Tool**
```javascript
game.clash.environmentalClash()
```
- Enter player's roll details
- Enter environmental opposition
- System calculates result

**Quick Presets:**
- Easy: 2d6 (average 7)
- Moderate: 3d8 (average 13.5)
- Hard: 4d10 (average 22)
- Extreme: 5d12 (average 32.5)

---

## Group CLASH

### When to Use
- Party working together on one task
- Lifting heavy objects
- Solving complex puzzles
- Holding a position

### Running Group CLASH

**Player-Initiated:**
1. Lead player checks "👥 GROUP CLASH MODE"
2. Lead clicks their skill
3. Support requests sent to other players
4. You set opposition
5. System calculates with cutoff and complications

**GM Tool:**
```javascript
game.clash.groupClash()
```
Manually set up lead, supporters, and opposition

**Cutoff Rules:**
- Support succeeds if roll ≥ (opposition die / 2)
- Example: vs d8 opposition, cutoff is 4

**Complications:**
- If >50% supporters fail, add a complication
- Even if group succeeds, something goes wrong
- Use for narrative tension

---

## Injury & Damage

### How Injuries Work
1. Attacker wins CLASH
2. Margin of victory = damage
3. Damage determines injury severity:
   - 1-4: Minor (-1 penalty, d4)
   - 5-8: Moderate (-2 penalty, d6)
   - 9-12: Serious (-3 penalty, d8)
   - 13-16: Severe (-4 penalty, d10)
   - 17-20: Critical (-5 penalty, d12)
   - 21+: Lethal (-6 penalty, cannot be healed normally)

### Injury Progression
1. **Untreated:** Injury needs stabilization
2. **Stabilized:** Will improve 1 level per CORE REST
3. **Failed Stabilization:** Will worsen 1 level per CORE REST
4. **Healed:** Removed when penalty reaches 0

### Managing Injuries

**View Injuries:**
- Open actor sheet
- Scroll to bottom
- See all injuries with severities and penalties

**Manual Management:**
```javascript
// Open injury manager
game.clash.manageInjuries(actor)

// Add custom injury
game.clash.addCustomInjury(actor, "Severe", 4, "Broken leg")

// Reset all injuries
game.clash.resetAllInjuries(actor)
```

### Incapacitation
- At -6 total injury penalty, character is incapacitated
- Cannot take actions until healed below -6
- May be dying or dead (your narrative choice)

---

## Exhaustion Management

### How Exhaustion Accumulates
- Using exhaustive techniques (costs vary)
- Powered healing (healer: 3 per level, patient: 1 per level)
- Narrative sources (swimming for hours, etc.)

### Exhaustion Effects
- Every 3 points = -1 to all rolls
- Max: 12 points (-4 penalty)
- Stacks with injury penalties

### Recovery Options
1. **Shake It Off:** Ignore penalties for 1-2 rounds (combat action)
2. **BREAK:** Reduce by half, min 3 (1 hour, once per CORE REST)
3. **CORE REST:** Reset to 0 (8 hours)

### Manual Management
```javascript
// Set exhaustion
game.clash.setCustomExhaustion(actor, 6)

// Add exhaustion
await actor.update({"system.resources.exhaustionPoints": current + 3})

// Reset exhaustion
game.clash.resetExhaustion(actor)
```

---

## Party Management

### Party Rest
```javascript
// Apply BREAK to all PCs
game.clash.partyBreak()

// Apply CORE REST to all PCs
game.clash.partyCoreRest()
```

### Resetting Between Sessions
```javascript
// Reset SHINE for all PCs
game.clash.resetPartyShine()

// Or individually
await actor.update({"system.resources.shineAvailable": true})
```

---

## Creating Content

### Creating Skills (Items Directory)
```javascript
game.clash.createStandaloneSkill()
```
- Creates a skill in the Items directory
- Players can drag to their sheets
- Great for common skills

### Creating Techniques (Items Directory)
```javascript
game.clash.createStandaloneTechnique()
```
- Creates a technique in the Items directory
- Set modifiers, costs, effects

### Technique Modifiers

**Applies To Field:**
- `"all"` - Applies to all rolls
- `"defense"` - Applies to all defense rolls
- `"attack"` - Applies to all attack rolls
- `"Swordplay"` - Applies only to that specific skill
- `"dodge*"` - Applies to skills starting with "dodge"

**Bonus Types:**
- Set numerical bonus (e.g., +2)
- Set extra dice (e.g., +1 die)
- Grant Upper Hand (checkbox)

### Using Compendium Packs
- Example skills and techniques included
- Drag from compendium to actor sheets
- Edit as needed for your game

---

## Advanced GM Tools

### Responding to Player Actions

**Environmental Opposition:**
1. Player clicks "Other" category skill
2. You see their roll in chat
3. Respond with opposition:
   - Fixed difficulty (e.g., "beat 15")
   - Roll environmental dice
   - Narrative success/failure

**GM Defense Dialog:**
- When players use non-attack skills
- Choose opposition type:
  - Opposing Skill
  - Opposing Attribute
  - Fixed Difficulty
  - Auto Success

### Initiative Management

**Reroll Initiative:**
```javascript
game.clash.rerollInitiative()
```
- Rerolls for all combatants
- Use at start of each round (optional)

**Set Initiative Skill:**
- Players can set custom initiative skills
- Uses that skill's level and attribute die
- Falls back to 1d[Deftness] if no skill set

**Display Initiative Order:**
```javascript
game.clash.displayInitiativeOrder()
```
- Shows current combat order in chat

### Custom Challenges

**Create Environmental Presets:**
```javascript
game.clash.createEnvironmentalPreset()
```
- Save common challenges
- Reuse across sessions

**Quick Environmental Challenge:**
```javascript
game.clash.quickEnvironmentalChallenge()
```
- Fast setup for on-the-fly challenges

---

## Troubleshooting

### Common Issues

**Player can't roll:**
- Check if incapacitated (injury penalty ≥ 6)
- Check if target is selected (for attacks)
- Check console for errors (F12)

**Injuries not applying:**
- Only GM can apply injuries to NPCs
- Check permissions
- Verify damage > 0

**Modifiers not working:**
- Check technique "Applies To" field matches skill
- Verify technique type (passive/tradeoff apply automatically, exhaustive on use)
- Check if Upper Hand checkbox is on

**Group CLASH not working:**
- Make sure Group CLASH Mode is checked
- Click a skill (not technique) to initiate
- Support players must respond to prompts

### Error Recovery

**Reset Actor State:**
```javascript
const actor = game.actors.getName("Character Name")
await actor.update({
  "system.resources.exhaustionPoints": 0,
  "system.resources.injuryPenalty": 0,
  "system.injuries": [],
  "system.upperHand": false,
  "system.groupClashMode": false
})
```

**Force Delete Active Effects:**
```javascript
const actor = game.actors.getName("Character Name")
await actor.deleteEmbeddedDocuments('ActiveEffect', actor.effects.map(e => e.id))
```

---

## Best Practices

### Pacing Combat
- Use initiative reroll for dramatic moments
- Let players describe actions cinematically
- Don't rush - CLASH thrives on tension

### Narrating Results
- Describe margin of victory/defeat
- Make failures interesting, not just "you miss"
- Use injury descriptions for narrative flavor

### Managing Resources
- Track sessions for SHINE resets
- Remind players of BREAK cooldowns
- Encourage CORE REST after tough fights

### Balancing Encounters
- NPCs follow same rules as PCs
- Adjust NPC skill levels for difficulty
- Use environmental opposition for non-combat

---

## Session Checklist

### Session Start
- [ ] Reset SHINE for all players
- [ ] Review any ongoing injuries/exhaustion
- [ ] Check for advancement opportunities
- [ ] Prepare environmental challenges

### During Session
- [ ] Apply injuries automatically from combat
- [ ] Track exhaustion from techniques
- [ ] Respond to environmental challenges
- [ ] Manage initiative each round

### Session End
- [ ] Award advancement if using that system
- [ ] Note any cliffhanger states (injuries, exhaustion)
- [ ] Plan rest opportunities for next session

---

## API Quick Reference

All commands accessible via `game.clash.*`:

### Combat
- `rollItem({actor, item})`
- `rollUntrained({actor, attributeKey})`
- `performMultiTargetClash({attacker, attackItem, defenders})`

### Resources
- `spendShine(actor)`
- `shakeItOff(actor)`
- `takeBreak(actor)`
- `takeCoreRest(actor)`
- `partyBreak()`
- `partyCoreRest()`

### Injuries
- `applyInjury({actor, severity, penalty, injuryDie, source})`
- `addExhaustion(actor, points, source)`
- `removeInjury(actor, injuryId)`
- `treatInjury(actor, injuryId)`

### Initiative
- `rerollInitiative()`
- `setInitiativeSkill(actor, skillName)`
- `displayInitiativeOrder()`

### Advancement
- `openAdvancementDialog(actor)`
- `advanceSkill(actor, skill)`
- `advanceAttribute(actor, attributeKey)`
- `displayAdvancementSummary(actor)`

### Environmental
- `environmentalClash()`
- `quickEnvironmentalChallenge()`
- `createEnvironmentalPreset()`

### Group
- `groupClash()`
- `initiateGroupClash({actor, item})`

---

## Customization

### House Rules
- Adjust constants in `scripts/modules/constants.js`
- Modify advancement thresholds
- Change injury thresholds
- Customize exhaustion mechanics

### Extensions
The system emits hooks for extensions:
- `clash.preRoll` - Before any roll
- `clash.postRoll` - After any roll
- `clash.clashResolved` - After CLASH resolution
- `clash.injuryApplied` - When injury applied
- `clash.restTaken` - When rest taken

Example:
```javascript
Hooks.on('clash.clashResolved', (result) => {
  console.log('CLASH resolved:', result);
  // Your custom logic here
});
```

---

## Tips for Great Sessions

1. **Let CLASH shine:** Don't skip rolls for drama
2. **Use Group CLASH:** Great for climactic moments
3. **Narrate injuries:** Make them feel real and consequential
4. **Track exhaustion:** It creates interesting choices
5. **Environmental challenges:** Vary gameplay beyond combat
6. **SHINE sparingly:** Keep it special
7. **Advancement:** Reward consistent skill use

---

**Happy Gaming, GM!**

