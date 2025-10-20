# CLASH System (Foundry VTT)

**Version 0.2.1** - Production Ready

A fully-featured Foundry VTT system for the CLASH TTRPG with robust architecture, complete rules implementation, and all core mechanics functional. All critical bugs fixed, all CLASH rules implemented, and ready for production use.

## 🎯 Core Features

### Character System
- **Six Attributes:** Force, Resilience, Deftness, Reason, Will, Acuity (d4–d20 die sizes)
- **Skills:** Levels 2-6 with attribute-based dice pools
- **Techniques:** Passive (always on), Trade-off (bonus + drawback), Exhaustive (costs exhaustion)
- **Skill Slots:** Attribute-based limits (d4→4 slots, +1 per die size up to d20→9 slots)
- **Advancement:** Success-based skill leveling and attribute progression

### Combat System  
- **Automatic CLASH Resolution:** Simultaneous opposed rolls with tie handling
- **Smart Defense Prompts:** Automatically sent to correct player or GM
- **Dynamic Modifiers:** Technique bonuses, penalties, Upper Hand all calculated automatically
- **Injury System:** Automatic severity calculation and application based on damage
- **Incapacitation:** Enforced at -6 penalty - characters cannot act until healed
- **Multi-Target Attacks:** Full support for area effect abilities

### Resource Management
- **SHINE:** One auto-success per session per actor
- **Exhaustion:** Max 12 points, -1 penalty per 3 points
- **Shake It Off:** Ignore exhaustion penalties for 1-2 rounds (uses Active Effects)
- **BREAK:** Reduce exhaustion by half (min 3), cooldown enforced
- **CORE REST:** Reset exhaustion, heal stabilized injuries, worsen failed stabilization

### Advanced Features
- **Group CLASH:** Full implementation with support rolls, cutoff calculation, complications
- **Environmental CLASH:** Opposition builder for non-combat challenges
- **Dynamic Initiative:** Per-round rolling using custom initiative skills
- **Untrained Rolls:** Roll 1d[attribute], learn skill on success
- **Active Effects:** Technique durations tracked in combat tracker

### GM Tools
- Party-wide rest management
- Environmental challenge presets
- Manual injury/exhaustion adjustment
- Initiative management and reroll
- Item creation helpers
- Compendium packs with examples
- **Automatic Folder Organization:** Skills and Techniques folders auto-created on first launch

## Install
1. Copy this folder to `Data/systems/clash-system` (or install the ZIP).
2. Create/Launch a world and choose **CLASH System**.
3. The system will automatically create organized folders for Skills and Techniques on first launch.

## Automatic Folder Organization

When you create a new world with the CLASH System, the following folder structure is **automatically created** in your Items Directory:

```
📁 Skills (blue)
  ├── 📁 Attack (red)
  ├── 📁 Defense (light blue)
  ├── 📁 Healing (green)
  ├── 📁 Stabilization (yellow)
  └── 📁 Other (gray)

📁 Techniques (purple)
  ├── 📁 Passive (purple)
  ├── 📁 Trade-off (purple)
  └── 📁 Exhaustive (purple)
```

This happens automatically the first time a GM logs into a new world. The folders are color-coded for easy identification and provide a clean, organized structure for managing your Skills and Techniques.

**Auto-Organization:** When you create a new skill or technique in the **Items Directory**, it's automatically placed in the correct folder based on its category:
- **Skills** are sorted by their `category` field (attack, defense, healing, stabilization, other) and name
- **Techniques** are sorted by their `techniqueType` field (passive, tradeoff, exhaustive)
- Existing items are also organized when the folders are first created

**Important:** There are two ways to create skills/techniques:
1. **Items Directory** (recommended): Creates world items that appear in folders and can be shared
2. **Character Sheet**: Creates owned items that belong only to that character (don't appear in folders)

To get items in folders, create them in the Items Directory, then drag them to character sheets as needed.

## Usage Notes
- **Combat**: Click attack skills on character sheet → System automatically prompts defender → Both roll → Results shown with injuries/successes
- **Environmental CLASH**: Player clicks "Other" type skill → System posts player info to chat → GM sets opposition → CLASH resolves
- **Group CLASH**: Toggle Group CLASH mode → Click skill → Other players get support prompts → GM sets opposition → All roll together
- **Untrained Rolls**: 1d[attribute] with optional Upper Hand
- **SHINE**: One per session per actor; marks SHINE spent and posts to chat
- **Shake It Off**: Ignore exhaustion penalties for 1-2 rounds (Resilience CLASH vs exhaustion die)
- **Injuries**: Applied automatically when losing combat; GM finalizes with description; treatment system included
- **Global Penalty** = `injuryPenalty + floor(exhaustionPoints/3)` unless temporarily ignored via Shake It Off
- **Injury Threshold**: When penalty reaches 6+, character is incapacitated/dying per rules

## Documentation

### For Players & GMs
- **PLAYER_GUIDE.md** - Complete guide for players
- **GM_GUIDE.md** - Complete guide for Game Masters
- **GM_MACROS.md** - All GM commands and macros
- **CHANGELOG.md** - Complete version history and changes

### For Developers
- **SYSTEM_ARCHITECTURE.md** - System architecture overview
- **IMPLEMENTATION_SUMMARY.md** - Technical implementation details
- **PROGRESS_SYSTEM_SUMMARY.md** - Advancement system documentation
- **COMPREHENSIVE_CODE_REVIEW.md** - Code analysis and review
- **DEFENSE_TESTING_CHECKLIST.md** - Testing scenarios

### Quick GM Commands
- Party rest management: `game.clash.partyBreak()`, `game.clash.partyCoreRest()`
- Environmental CLASH: `game.clash.environmentalClash()`
- Manual injury/exhaustion: `game.clash.manageInjuries()`, `game.clash.manageExhaustion()`
- Initiative management: `game.clash.rerollInitiative()`
- Item creation: `game.clash.createSkillDialog(actor)`, `game.clash.createTechniqueDialog(actor)`
