# CLASH Foundry VTT System Architecture

## Overview
The CLASH system has been refactored from a monolithic structure into a modular, maintainable architecture that follows Foundry VTT best practices.

## File Structure

```
scripts/
├── system-new.js          # Main system file (replaces system.js)
└── modules/
    ├── actors.js          # Actor sheet and actor management
    ├── items.js           # Item sheet and item management
    ├── rolls.js           # Dice rolling and CLASH mechanics
    ├── combat.js          # Combat resolution and defense
    ├── healing.js         # Stabilization and healing mechanics
    └── utils.js           # Common utility functions
```

## Module Responsibilities

### `system-new.js`
- Main system entry point
- Registers Handlebars helpers
- Coordinates module initialization
- Exposes public API through `game.clash`

### `actors.js` - ClashActorSheet
- Manages character and NPC sheets
- Handles actor data initialization and migration
- Processes skills/techniques and slot calculations
- Manages UI event listeners for actor actions

### `items.js` - ClashItemSheet
- Manages skill and technique item sheets
- Handles dynamic form fields for techniques
- Provides item-specific UI interactions

### `rolls.js` - CLASHRolls
- Core dice rolling mechanics
- Handles different roll types (attack, environmental, etc.)
- Manages multi-target and opposed CLASH resolution
- Provides untrained attribute rolls

### `combat.js` - CLASHCombat
- Defense request and response handling
- CLASH resolution between attacker and defender
- Damage application and combat results display
- Multi-target combat coordination

### `healing.js` - CLASHHealing
- Stabilization mechanics
- Powered healing with exhaustion costs
- Injury management and treatment
- Healing result display and tracking

### `utils.js` - CLASHUtils
- Common utility functions
- Data validation and sanitization
- Dice formula formatting
- Attribute and skill calculations

## Data Structures

### Actor System Data
```javascript
{
  attributes: {
    force: { die: 6 },
    resilience: { die: 6 },
    deftness: { die: 6 },
    reason: { die: 6 },
    will: { die: 6 },
    acuity: { die: 6 }
  },
  resources: {
    injuryPenalty: 0,
    exhaustionPoints: 0,
    shineAvailable: true
  },
  activeItems: [],
  carriedItems: [],        // Unified carried items (migrated from left/right)
  injuries: [],
  breakthrough: "",
  initiativeSkill: "deftness"
}
```

### Skill System Data
```javascript
{
  description: "",
  attribute: "force",      // Base attribute for die size
  level: 2,               // Number of dice (2-6)
  category: "other",      // attack, defense, stabilization, healing, other
  range: "adjacent",      // adjacent, distant
  targets: "single",      // single, multiple
  source: "mundane",      // mundane, power
  successes: 0
}
```

### Technique System Data
```javascript
{
  description: "",
  attribute: "force",      // Base attribute for die size
  level: 1,               // Number of dice (1-6)
  category: "other",      // attack, defense, stabilization, healing, other
  techniqueType: "passive", // passive, tradeoff, exhaustive
  targets: "single",      // single, multiple
  duration: "instant",    // instant, 1round, 2rounds, 3rounds, scene
  range: "adjacent",      // adjacent, distant, scene
  exhaustionCost: 0,      // For exhaustive techniques
  tradeoffDescription: "", // For tradeoff techniques
  effect: "",
  modifiers: {
    appliesTo: "",
    bonusType: "",
    bonusValue: 0,
    grantsUpperHand: false,
    extraDice: 0
  }
}
```

## Key Improvements

### 1. Modular Architecture
- Separated concerns into logical modules
- Reduced monolithic file size from 4,700+ lines to manageable chunks
- Improved maintainability and debugging

### 2. Data Structure Consistency
- Fixed template.json to match actual implementation
- Unified carried items structure
- Corrected skill/technique field naming
- Proper default values for all fields

### 3. Error Handling
- Comprehensive try-catch blocks throughout
- Proper error logging and user notifications
- Data validation and sanitization
- Graceful failure handling

### 4. CSS Consistency
- Fixed class naming conflicts
- Aligned CSS selectors with template usage
- Consistent styling patterns

### 5. Foundry Integration
- Proper module imports/exports
- Correct hook usage and lifecycle management
- Clean separation of concerns
- Follows Foundry VTT best practices

## API Reference

### Public API (game.clash)
```javascript
// Rolling
game.clash.rollItem({actor, item})
game.clash.rollUntrained({actor, attributeKey})
game.clash.performGenericRoll({actor, item})

// Combat
game.clash.requestDefenseFromOwner({defender, defenseItems, ...})
game.clash.resolveClash({attacker, attackItem, ...})
game.clash.performMultiTargetClash({attacker, attackItem, defenders})

// Healing
game.clash.performStabilization(healer, target, skill, injury)
game.clash.performPoweredHealing(healer, target, technique, injury)
game.clash.treatInjury(actor, injuryId)

// Utilities
game.clash.getApplicableModifiers(actor, rollType)
game.clash.utils.attributeDie(actor, key)
game.clash.utils.skillLevel(actor, name)
```

## Migration Notes

### From Old System
- `system.js` → `system-new.js` + modules
- `carriedItemsLeft`/`carriedItemsRight` → `carriedItems`
- `type` field in skills → `category` field
- Inconsistent dice handling → unified level + attribute die system

### Breaking Changes
- Module structure requires ES6 imports
- Some function signatures may have changed
- Data structure migrations handled automatically

## Future Enhancements

### Planned Modules
- `dialogs.js` - Skill/technique creation dialogs
- `resources.js` - SHINE, exhaustion, and resource management
- `group.js` - Group CLASH mechanics
- `initiative.js` - Proper initiative system implementation

### Additional Features
- Comprehensive unit tests
- Enhanced error reporting
- Performance optimizations
- Additional validation layers

## Development Guidelines

### Adding New Features
1. Create appropriate module or extend existing one
2. Follow established patterns for error handling
3. Add proper data validation
4. Update documentation
5. Test thoroughly

### Code Standards
- Use ES6+ features
- Follow Foundry VTT conventions
- Include comprehensive error handling
- Document public APIs
- Maintain backward compatibility where possible
