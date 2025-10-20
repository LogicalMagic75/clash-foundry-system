# CLASH Injury and Exhaustion Subsystem

## Overview
The CLASH system now includes comprehensive subsystems for automatically applying injuries and tracking exhaustion. These systems integrate seamlessly with combat, healing, and character management.

## New Module: `injuries.js`

### Core Functions

#### **Automatic Injury Application**
```javascript
// Automatically applied when damage is dealt in combat
game.clash.applyInjury({
  actor: defender,
  severity: "Moderate",    // Minor, Moderate, Severe
  penalty: 2,              // Penalty to all rolls
  injuryDie: 10,           // Die size for healing rolls
  source: "Sword Attack"   // What caused the injury
});
```

#### **Exhaustion Management**
```javascript
// Add exhaustion points (from techniques, environmental effects, etc.)
game.clash.addExhaustion(actor, 3, "Fireball Technique");

// Reduce exhaustion (from rest, healing, etc.)
game.clash.reduceExhaustion(actor, 2);
```

#### **Injury Management**
```javascript
// Remove specific injury
game.clash.removeInjury(actor, injuryId);

// Get total injury penalty
const totalPenalty = game.clash.getTotalInjuryPenalty(actor);

// Get total exhaustion
const totalExhaustion = game.clash.getTotalExhaustion(actor);
```

## Injury Severity System

### **Automatic Severity Calculation**
Injuries are automatically calculated based on damage vs. defender's resilience:

| Damage vs Resistance | Severity | Penalty | Injury Die |
|---------------------|----------|---------|------------|
| ≥ 2x Resistance     | Severe   | -3      | d12        |
| ≥ 1x Resistance     | Moderate | -2      | d10        |
| ≥ 0.5x Resistance   | Minor    | -1      | d8         |
| < 0.5x Resistance   | None     | 0       | -          |

### **Resistance Calculation**
```
Resistance = Resilience Attribute Die + Resilience Skill Level
```

## Exhaustion System

### **Exhaustion Penalties**
- **Every 3 exhaustion points = -1 penalty to all rolls**
- **Maximum 12 exhaustion points**
- **Exhaustion affects all CLASH rolls**

### **Common Exhaustion Sources**
- Exhaustive techniques (automatic)
- Environmental effects
- Sustained effort
- Failed healing attempts

## Integration with Combat

### **Automatic Damage Application**
When combat damage is dealt:
1. **Calculate injury severity** based on damage vs resistance
2. **Apply injury** if severity threshold met
3. **Update total penalty** automatically
4. **Check for incapacitation** (≥4 total penalty)
5. **Display notifications** to all players

### **Incapacitation System**
- **Total injury penalty ≥ 4** = Incapacitated
- **Cannot take actions** until injuries treated
- **Clear visual indicators** in chat and UI

## Integration with Healing

### **Enhanced Healing Calculations**
- Uses **total injury penalty** for accurate healing rolls
- **Proper injury die sizes** based on severity
- **Automatic penalty updates** after healing

### **Stabilization System**
- **Stabilized injuries** improve with CORE REST
- **Unstabilized injuries** worsen with CORE REST
- **Visual tracking** of injury status

## UI Integration

### **Character Sheet Updates**
- **Real-time penalty display** in injury section
- **Exhaustion counter** with penalty calculation
- **Injury list** with severity and status
- **Visual indicators** for incapacitation

### **Chat Notifications**
- **Damage dealt** notifications
- **Injury sustained** alerts
- **Exhaustion gained** warnings
- **Incapacitation** announcements

## Data Structure

### **Injury Object**
```javascript
{
  id: "unique_id",
  description: "Moderate injury from Sword Attack",
  severity: "Moderate",
  penalty: 2,
  injuryDie: 10,
  treated: false,
  stabilized: false,
  healed: false,
  timestamp: 1234567890
}
```

### **Actor System Updates**
```javascript
{
  system: {
    injuries: [/* array of injury objects */],
    resources: {
      injuryPenalty: 3,        // Total penalty from all injuries
      exhaustionPoints: 6,     // Current exhaustion
      shineAvailable: true
    }
  }
}
```

## API Reference

### **Public Functions**
```javascript
// Injury Management
game.clash.applyInjury({actor, severity, penalty, injuryDie, source})
game.clash.removeInjury(actor, injuryId)
game.clash.getTotalInjuryPenalty(actor)

// Exhaustion Management
game.clash.addExhaustion(actor, points, source)
game.clash.reduceExhaustion(actor, points)
game.clash.getTotalExhaustion(actor)

// Damage Application (automatic in combat)
game.clash.applyDamage(defender, damage, attackItem, source)
```

### **Helper Functions**
```javascript
// Calculate injury severity from damage
CLASHInjuries.calculateInjurySeverity(damage, defender)

// Get injury die size from total penalty
CLASHInjuries.getInjuryDieSize(totalPenalty)

// Handle incapacitation
CLASHInjuries.handleIncapacitation(actor, totalPenalty)
```

## Examples

### **Combat Damage**
```javascript
// Player attacks NPC for 8 damage
// NPC has Resilience d8 + Level 2 = 10 resistance
// 8 damage vs 10 resistance = Minor injury (-1 penalty, d8)
await game.clash.applyDamage(npc, 8, swordAttack, "Sword Strike");
```

### **Technique Exhaustion**
```javascript
// Player uses Fireball (exhaustive technique)
await game.clash.addExhaustion(player, 5, "Fireball");
// Player now has 5 exhaustion = -1 penalty to all rolls
```

### **Healing Process**
```javascript
// Healer stabilizes injury
await game.clash.performStabilization(healer, target, stabilizationSkill, injury);
// Injury marked as stabilized, will improve with CORE REST
```

## Benefits

### **Automatic Tracking**
- ✅ **No manual penalty calculation** required
- ✅ **Real-time updates** to character sheets
- ✅ **Consistent application** across all systems

### **Enhanced Gameplay**
- ✅ **Meaningful consequences** for combat
- ✅ **Strategic resource management** (exhaustion)
- ✅ **Clear progression** through injury recovery

### **GM Tools**
- ✅ **Automatic incapacitation** handling
- ✅ **Clear visual feedback** for all players
- ✅ **Comprehensive injury tracking**

## Backward Compatibility
- ✅ **Existing characters** automatically get injury tracking
- ✅ **Old injury data** preserved and migrated
- ✅ **No breaking changes** to existing functionality

The injury and exhaustion subsystems provide a complete, automated solution for tracking character condition and consequences in the CLASH system!
