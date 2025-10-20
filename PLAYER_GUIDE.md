# CLASH System - Player Guide

Welcome to the CLASH system for Foundry VTT! This guide will help you get started playing CLASH in Foundry.

---

## Quick Start

### 1. Creating Your Character

1. Create a new Actor (Character type)
2. Fill in your character's **Name** and **Concept**
3. Allocate your **Attributes** (Force, Resilience, Deftness, Reason, Will, Acuity)
   - Each attribute has a die size (d4, d6, d8, d10, d12, d20)
   - Higher die = better at that attribute
4. Create your **Skills** (click "+ New Skill")
   - Start with 6 skills at Level 2
   - Each skill uses an attribute for its die size
   - Watch your skill slots - you can only have so many skills per attribute!
5. Create your **Techniques** (click "+ New Technique")
   - Start with 2 techniques
   - Choose type: Passive, Trade-off, or Exhaustive

### 2. Understanding Your Character Sheet

**Attributes Section:**
- Click an attribute name to roll it untrained (1d[attribute])
- The number shows your die size
- Slots show how many skills/techniques you can have for that attribute

**Injury & Exhaustion:**
- Injury Penalty: Total penalty from all injuries
- Exhaustion: Points accumulated (every 3 points = -1 penalty)
- Click "Injury Penalty" to scroll to your injuries list

**Skills & Techniques:**
- Click a skill/technique name to use it (initiates a CLASH)
- Edit icon: Open the item sheet to view/edit details
- Trash icon: Delete the item

---

## Core Mechanics

### Rolling Skills

1. **Click the skill name** on your character sheet
2. The system will:
   - Calculate your dice pool (level + modifiers)
   - Add your attribute die size
   - Apply penalties (injury + exhaustion)
   - Automatically find an opponent (target or GM)
3. Both sides roll simultaneously
4. Higher total wins!
5. If you tie, the system automatically rerolls until someone wins

### CLASH Types

**Attack Skills:**
- Select a target token first
- Click the attack skill
- Defender will be prompted to choose defense
- Winner is determined, injuries applied automatically

**Defense Skills:**
- You'll be prompted when someone attacks you
- Choose your defense skill
- Roll happens automatically

**Other Skills:**
- Environmental challenges
- GM responds with difficulty
- Success/failure narrated

### Modifiers

Your rolls are modified by:
- **Passive Techniques:** Automatic bonuses (e.g., +1 to dodge)
- **Upper Hand:** Check the box for +1 die to all rolls
- **Injuries:** Subtract from your rolls (cumulative)
- **Exhaustion:** -1 for every 3 exhaustion points
- **Shake It Off:** Temporarily ignore exhaustion penalties

---

## Using Techniques

### Passive Techniques
- Always active, no cost
- Example: "Quick Reflexes" gives +1 to dodge rolls
- Set the "Applies To" field (e.g., "defense" or specific skill name)

### Exhaustive Techniques
- Cost exhaustion points when used
- Click the technique to activate
- Exhaustion is deducted BEFORE the roll
- Cannot use if it would exceed 12 exhaustion

### Trade-Off Techniques
- Grant powerful bonuses but with drawbacks
- Track the drawback manually or with active effects
- Example: "+2 to attack but -2 to defense for 2 rounds"

---

## Managing Resources

### SHINE (Once Per Session)
- Click the "✨ SHINE" button
- Auto-succeed on a critical roll
- Use it wisely - only one per session!
- GM resets it between sessions

### Shake It Off
- Click "💪 Shake It Off" button
- Ignore exhaustion penalties temporarily
- Choose 1 round (automatic) or attempt Resilience CLASH for 2 rounds
- Great for critical moments when exhausted

### BREAK (Short Rest ~1 Hour)
- Click "😴 Take BREAK" button
- Reduces exhaustion by half (minimum 3 points)
- Can only take ONE break between CORE RESTss
- If you try again, GM can override for "significant circumstance"

### CORE REST (Long Rest ~8 Hours)
- Click "🌙 Take CORE REST" button
- Resets exhaustion to 0
- Heals stabilized injuries by 1 penalty level
- Worsens failed stabilization injuries by 1 level
- Resets BREAK cooldown

---

## Combat

### Initiative
1. Combat starts - everyone rolls initiative
2. By default uses 1d[Deftness]
3. You can set an Initiative Skill in your character sheet to use that instead
4. Initiative rerolls each round (GM can trigger)

### Taking Your Turn
1. Describe your action cinematically!
2. Click the appropriate skill/technique
3. System handles the CLASH
4. Results appear in chat

### Defending
1. When attacked, a dialog pops up
2. Choose your defense skill
3. Roll happens automatically
4. If you have no defense skills, you roll untrained (1d[Deftness])

### Injuries
- Automatically applied when you lose combat
- Severity based on damage margin
- Each injury has a penalty (stacks with others)
- At -6 total penalty, you're incapacitated!

### Healing
- **Stabilization:** Someone with medical skills stabilizes your injury (prevents worsening)
- **Powered Healing:** Magic/tech healing reduces injury immediately (costs exhaustion)
- **Natural Healing:** Stabilized injuries improve by 1 level per CORE REST

---

## Advanced Features

### Group CLASH
1. One player checks "👥 GROUP CLASH MODE" box
2. Click their skill to lead the group challenge
3. Other players receive support prompts
4. Roll 1d[appropriate attribute]
5. Successes (meeting cutoff) add to leader's total
6. If >50% supporters fail, complication occurs!

### Untrained Rolls
- If you don't have a skill for something, roll untrained
- Click an attribute name to roll 1d[that attribute]
- On success, GM may let you learn the skill at Level 2!

### Environmental Challenges
- GM sets up environmental opposition (doors, traps, etc.)
- You roll your skill
- GM rolls the environmental difficulty
- Higher total wins

---

## Tips & Tricks

### Character Building
- **Balanced Approach:** Spread attributes for versatility
- **Specialized Build:** Max one attribute for expertise
- **Track Slots:** Watch your skill slots per attribute
- **Defense is Important:** Always have at least one defense skill!

### Combat Tactics
- **Target Selection:** Click token before attacking
- **Upper Hand:** Use it when you have advantages (better positioning, etc.)
- **Group CLASH:** Great for tough challenges the party tackles together
- **Save SHINE:** Use it for life-or-death moments, not minor rolls

### Resource Management
- **Don't Overuse Exhaustive Techniques:** They add up fast
- **BREAK Wisely:** You only get one per CORE REST
- **Shake It Off:** Great when you need a burst of energy
- **CORE REST Regularly:** Don't let injuries pile up

### Advancement
- **Use Your Skills:** Every successful use counts toward advancement
- **Check Progress:** Ask GM to run `game.clash.displayAdvancementSummary(actor)`
- **Plan Ahead:** Know what skills you want to focus on

---

## Common Questions

**Q: I clicked a skill but nothing happened?**
- Make sure you're not incapacitated (check injury penalty)
- For attacks, make sure you selected a target
- Check the console (F12) for error messages

**Q: My modifiers aren't applying?**
- Check your technique's "Applies To" field
- Make sure it matches the skill category or name you're using
- Example: "defense" applies to all defense skills

**Q: Can I use multiple exhaustive techniques in one turn?**
- No - one action per turn. But you could activate one, then use it.

**Q: What happens if I reach -6 injury penalty?**
- You're incapacitated and cannot take actions
- You need healing to reduce penalties below -6
- Your character may be dying!

**Q: How do I heal?**
- Find someone with stabilization skills (First Aid, Medical, etc.)
- They target you and click their stabilization skill
- Or use powered healing (magic/tech) if available
- Then take CORE RESTs to gradually heal

**Q: Can I use SHINE in combat?**
- Yes! Declare it before rolling
- Click the SHINE button
- Auto-succeed on your action
- Great for clutch moments

---

## Keyboard Shortcuts

- **T:** Target token
- **Spacebar:** Pause/unpause (GM only)
- **Double-click actor:** Open character sheet

---

## Macros You Can Use

Ask your GM to share these useful macros:

```javascript
// Roll Initiative for Selected
game.clash.rerollInitiative()

// Take BREAK
game.clash.takeBreak(actor)

// Take CORE REST
game.clash.takeCoreRest(actor)

// Spend SHINE
game.clash.spendShine(actor)

// Shake It Off
game.clash.shakeItOff(actor)

// Advancement Dialog
game.clash.openAdvancementDialog(actor)
```

---

## Getting Help

- **Check Chat:** Most results appear in chat
- **Hover Tooltips:** Hover over fields for help
- **Ask GM:** They have additional tools and information
- **Console Errors:** Press F12 to see detailed error messages

---

## Have Fun!

CLASH is designed for dramatic, high-stakes storytelling. Be bold with your actions, describe them cinematically, and remember: every roll matters!

**May your dice roll high and your CLASHes be legendary!**

