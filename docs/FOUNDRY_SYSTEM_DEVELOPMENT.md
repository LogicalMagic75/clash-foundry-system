# Foundry VTT System Development Guide

Source: https://foundryvtt.com/article/system-development/

## Overview

This page provides an overview and tutorial of the basic steps required to create an entire Game System from scratch as a module which can be used for your homebrew games or shared with other players.

**Example Reference:** D&D5e system (open source): https://github.com/foundryvtt/dnd5e

## Before You Begin

Game system development in Foundry Virtual Tabletop is both rewarding and challenging. Consider the following advice:

### Prerequisites
- **Skills Required:** Basic knowledge of JavaScript, HTML, and CSS
- **Time Investment:** Weeks to months (not days)
- **Development Approach:** Make progress one piece at a time
- **Recommendation:** Consider using "Simple Worldbuilding" system as a stop-gap during development

### System File Structure

Each game system is a subdirectory within `{userData}/Data/systems/` path.

**Standard Example Structure:**
```plaintext
{userData}/Data/systems/mysystem/
├── system.json
├── mysystem.mjs
├── module/
│   ├── data-models.mjs
│   └── documents.mjs
├── styles/
│   └── system-styles.css
├── packs/
│   ├── monsters/
│   └── items/
└── lang/
    └── en.json
```

### Distribution Methods

1. **Manual Install:** Package directory as .zip file
2. **Manifest Install:** Host .zip publicly and provide manifest URL
3. **Foundry Package Browser:** Submit to website listing for one-click install

---

## The System Manifest

### Required File: `system.json`

Must be included at root level of system folder. The folder name must match the `"id"` attribute in the manifest.

### Example Manifest

```json
{
  "id": "mysystem",
  "title": "Minimal World Building",
  "description": "A human-readable description of your system.",
  "version": "1.0.0",
  "compatibility": {
    "minimum": 12,
    "verified": 12
  },
  "authors": [{
    "name": "me",
    "url": "YOUR WEBSITE ADDRESS HERE",
    "email": "YOUR EMAIL ADDRESS HERE",
    "discord": "YOUR DISCORD USERNAME HERE"
  }],
  "esmodules": ["mysystem.mjs"],
  "styles": ["styles/system-styles.css"],
  "packs": [{
    "name": "monsters",
    "label": "My Monsters",
    "type": "Actor"
  },
  {
    "name": "items",
    "label": "My Items",
    "type": "Item"
  }],
  "languages": [{
    "lang": "en",
    "name": "English",
    "path": "lang/en.json"
  }],
  "documentTypes": {
    "Actor": {
      "hero": { "htmlFields": ["background.biography"] },
      "villain": { "htmlFields": ["background.biography"] },
      "pawn": {}
    },
    "Item": {
      "weapon": {},
      "spell": {}
    }
  },
  "socket": false,
  "initiative": "1d20",
  "grid": {
    "distance": 10,
    "units": "ft"
  },
  "primaryTokenAttribute": "resources.health",
  "secondaryTokenAttribute": "resources.power",
  "url": "https://your/hosted/system/repo/",
  "manifest": "https://your/hosted/system/repo/system.json",
  "download": "https://your/packaged/download/archive.zip"
}
```

---

## Manifest Attributes Reference

### Required Attributes

#### `id`
- Unique system identifier
- All lowercase, no special characters
- Must match parent directory name

#### `title`
- Human-readable title
- Displayed in World creation menu

#### `description`
- Lengthy description of game system
- Used for help/contact information
- Good place for licensing/attribution

#### `version`
- Can be number or string
- Use preferred versioning scheme

### Optional Attributes

#### `compatibility`
Object defining version compatibility:
```json
"compatibility": {
  "minimum": 9,    // Will not function before this
  "verified": 11,  // Verified compatible up to this
  "maximum": 11    // Will not function after this
}
```

#### `authors`
Array of author objects:
```json
"authors": [{
  "id": "Atropos",
  "discord": "Atropos",
  "url": "https://foundryvtt.com"
}]
```

#### `scripts`
- Less common with ESModules adoption
- Array of JavaScript file paths
- Loaded in listed order

#### `esmodules`
- **Preferred method** for including JavaScript
- Array of ES6 module files
- Correctly loaded as modules, not scripts

#### `styles`
- Array of CSS file paths
- Loaded in listed order
- Best practice: serve from `styles/` subdirectory

---

## Data Models

### Introduction

Data Models define the structure and validation for Document sub-types in your system.

### Example: Actor Data Models

```javascript
import { ImportantActorDataModel } from "./important-actor-data-model.mjs";

export class HeroDataModel extends ImportantActorDataModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      goodness: new SchemaField({
        value: new NumberField({ 
          required: true, 
          integer: true, 
          min: 0, 
          initial: 5 
        }),
        max: new NumberField({ 
          required: true, 
          integer: true, 
          min: 0, 
          initial: 10 
        })
      }),
      progress: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 0, 
        max: 150 
      })
    };
  }
}

export class VillainDataModel extends ImportantActorDataModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      wickedness: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 10 
      })
    };
  }
}

export class PawnDataModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      resources: new SchemaField({
        health: new SchemaField({
          value: new NumberField({ 
            required: true, 
            integer: true, 
            min: 0, 
            initial: 10 
          }),
          min: new NumberField({ 
            required: true, 
            integer: true, 
            min: 0, 
            initial: 0 
          }),
          max: new NumberField({ 
            required: true, 
            integer: true, 
            min: 0, 
            initial: 10 
          })
        }),
        power: new SchemaField({
          value: new NumberField({ 
            required: true, 
            integer: true, 
            min: 0, 
            initial: 3 
          }),
          min: new NumberField({ 
            required: true, 
            integer: true, 
            min: 0, 
            initial: 0 
          }),
          max: new NumberField({ 
            required: true, 
            integer: true, 
            min: 0, 
            initial: 3 
          })
        })
      })
    };
  }
}
```

### Example: Item Data Models

```javascript
export class WeaponDataModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      rarity: new StringField({ 
        required: true, 
        initial: "common" 
      }),
      damage: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 5 
      }),
      price: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 20 
      })
    };
  }
}

export class SpellDataModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      cost: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 2 
      }),
      damage: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 10 
      }),
      price: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 100 
      })
    };
  }
}
```

### Using Data Models

Test Document creation:
```javascript
const item = await Item.implementation.create({
  name: "Test Weapon", 
  type: "weapon"
});
console.log(item);
```

Result:
```json
{
  "_id": "e6c7US1VK2cqejVJ",
  "name": "Test Weapon",
  "permission": {
    "default": 0
  },
  "system": {
    "rarity": "common",
    "damage": 5
  },
  "flags": {},
  "type": "weapon",
  "img": "icons/svg/sword.svg"
}
```

---

## Data Model Migrations

### Purpose
Handle changes to data structure during system development.

### Simple Changes
- Adding/removing fields: Modify `defineSchema` method
- Changes automatically reflected on existing/new Documents

### Complex Migrations
Use `migrateData` method for moving data or changing types:

```javascript
export class HeroDataModel extends ImportantActorDataModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      goodness: new SchemaField({
        value: new NumberField({ 
          required: true, 
          integer: true, 
          min: 0, 
          initial: 5 
        }),
        max: new NumberField({ 
          required: true, 
          integer: true, 
          min: 0, 
          initial: 10 
        })
      }),
      progress: new NumberField({ 
        required: true, 
        integer: true, 
        min: 0, 
        initial: 0, 
        max: 150 
      })
    };
  }

  static migrateData(source) {
    // Migrate level to progress (5 progress points per level)
    if (Number.isNumeric(source.level)) {
      source.progress = source.level * 5;
    }
    return super.migrateData(source);
  }
}
```

### Important Notes
- `migrateData` runs on Document updates
- `source` is update delta only, not full Document source
- Be careful with field absence checks

---

## Custom Document Implementations

### Purpose
Define bespoke logic and rules for Document types.

### Example: Custom Actor

```javascript
export class SystemActor extends Actor {
  async applyDamage(damage) {
    // Always take minimum 1 damage, round to nearest integer
    damage = Math.round(Math.max(1, damage));

    // Update health
    const { value } = this.system.resources.health;
    await this.update({ 
      "system.resources.health.value": value - damage 
    });

    // Log message
    await ChatMessage.implementation.create({
      content: `${this.name} took ${damage} damage!`
    });
  }
}
```

### Example: Custom Item

```javascript
export class SystemItem extends Item {
  get isFree() {
    return this.price < 1;
  }
}
```

### Enabling Custom Implementations

```javascript
CONFIG.Actor.documentClass = SystemActor;
CONFIG.Item.documentClass = SystemItem;
```

### Usage Example

```javascript
const actor = await Actor.implementation.create({
  name: "Hero",
  type: "hero"
});
console.log(actor.system.resources.health.value); // 10
await actor.applyDamage(7);
console.log(actor.system.resources.health.value); // 3

const item = await Item.implementation.create({
  name: "Item",
  type: "weapon"
});
console.log(item.system.price); // 20
console.log(item.isFree); // false
```

---

## Preparing and Deriving Data

### Purpose
Calculate properties automatically based on source data.

### Preparation Methods

1. **`prepareBaseData`**: Called before embedded children and ActiveEffects
2. **`prepareDerivedData`**: Called after embedded children and ActiveEffects

### Example: Actor Preparation

```javascript
export class SystemActor extends Actor {
  async applyDamage(damage) { 
    // Omitted for brevity 
  }

  prepareDerivedData() {
    super.prepareDerivedData();

    // Clamp health within appropriate range
    const { health } = this.system.resources;
    health.value = Math.clamp(health.value, health.min, health.max);
  }
}
```

### Example: Data Model Preparation

```javascript
export class HeroDataModel extends ImportantActorDataModel {
  static defineSchema() { 
    // Omitted for brevity 
  }

  prepareDerivedData() {
    super.prepareDerivedData();

    // Determine hero's current level
    this.level = Math.floor(this.progress / 5);
  }
}
```

---

## Putting It All Together

### System Entry Point: `mysystem.mjs`

```javascript
import { SystemActor, SystemItem } from "./module/documents.mjs";
import { 
  HeroDataModel, 
  VillainDataModel, 
  PawnDataModel, 
  WeaponDataModel, 
  SpellDataModel 
} from "./module/data-models.mjs";

Hooks.once("init", () => {
  // Configure custom Document implementations
  CONFIG.Actor.documentClass = SystemActor;
  CONFIG.Item.documentClass = SystemItem;

  // Configure System Data Models
  CONFIG.Actor.dataModels = {
    hero: HeroDataModel,
    villain: VillainDataModel,
    pawn: PawnDataModel
  };
  CONFIG.Item.dataModels = {
    weapon: WeaponDataModel,
    spell: SpellDataModel
  };

  // Configure trackable attributes
  CONFIG.Actor.trackableAttributes = {
    hero: {
      bar: ["resources.health", "resources.power", "goodness"],
      value: ["progress"]
    },
    pawn: {
      bar: ["resources.health", "resources.power"],
      value: []
    }
  };
});
```

---

## Best Practices Summary

1. **Start with data model** - define minimum attributes first
2. **Use ESModules** over scripts
3. **Follow naming conventions** - lowercase hyphen-separated names
4. **Implement data preparation** for derived values
5. **Use migrations** for data structure changes
6. **Custom implementations** for game-specific logic
7. **Test incrementally** as you build

---

## Additional Resources

- **Example System:** [D&D5e on GitHub](https://github.com/foundryvtt/dnd5e)
- **Official Documentation:** [Foundry VTT API](https://foundryvtt.com/api/)
- **Community Resources:** Foundry VTT Discord and Forums

---

*Document saved from: https://foundryvtt.com/article/system-development/*
*Date: 2025-10-17*

