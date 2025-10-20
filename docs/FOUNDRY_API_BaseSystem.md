# Foundry VTT API - BaseSystem Class

Source: https://foundryvtt.com/api/classes/foundry.packages.BaseSystem.html
Version: 13.350 Stable

## Overview

The data schema used to define System manifest files. Extends the basic PackageData schema with some additional system-specific fields.

### Hierarchy
```
BasePackage
  └─ BaseSystem
       └─ System
```

---

## Constructors

### `constructor`

```typescript
new BaseSystem(
  data: PackageManifestData,
  options?: object = {}
): BaseSystem
```

**Parameters:**
- `data: PackageManifestData` - Source data for the package
- `options: object = {}` - Options which affect DataModel construction

**Returns:** `BaseSystem`

*Inherited from BasePackage.constructor*

---

## Properties

### Instance Properties

#### `_source`
```typescript
_source: SystemManifestData
```
The source data object for this DataModel instance. Once constructed, the source object is sealed such that no keys may be added nor removed.

*Inherited from BasePackage._source*

#### `availability`
```typescript
availability: number
```
An availability code in `PACKAGE_AVAILABILITY_CODES` which defines whether this package can be used.

*Inherited from BasePackage.availability*

#### `exclusive`
```typescript
exclusive: boolean
```
A flag which tracks whether this package is a free Exclusive pack.

*Inherited from BasePackage.exclusive*

#### `hasStorage`
```typescript
hasStorage: boolean
```
A flag which tracks if this package has files stored in the persistent storage folder.

*Inherited from BasePackage.hasStorage*

#### `locked`
```typescript
locked: boolean
```
A flag which tracks whether this package is currently locked.

*Inherited from BasePackage.locked*

#### `owned`
```typescript
owned: null | boolean
```
A flag which tracks whether this package is owned, if it is protected.

*Inherited from BasePackage.owned*

#### `parent`
```typescript
parent: null | DataModel<object, DataModelConstructionContext>
```
An immutable reverse-reference to a parent DataModel to which this model belongs.

*Inherited from BasePackage.parent*

#### `strictDataCleaning`
```typescript
strictDataCleaning: boolean = false
```
**System-Specific Property**

Does the system template request strict type checking of data compared to template.json inferred types.

#### `tags`
```typescript
tags: string[]
```
A set of Tags that indicate what kind of Package this is, provided by the Website.

*Inherited from BasePackage.tags*

### Static Properties

#### `_schema` (Internal)
```typescript
static _schema: SchemaField
```
The defined and cached Data Schema for all instances of this DataModel.

*Inherited from BasePackage._schema*

#### `icon`
```typescript
static icon: string = "fa-dice"
```
**System-Specific Property**

The default icon used for this type of Package.

#### `LOCALIZATION_PREFIXES`
```typescript
static LOCALIZATION_PREFIXES: string[] = ...
```
*Inherited from BasePackage.LOCALIZATION_PREFIXES*

#### `type`
```typescript
static type: string = "system"
```
*Overrides BasePackage.type*

---

## Accessors

All accessors are inherited from BasePackage:

### `incompatibleWithCoreVersion`
```typescript
get incompatibleWithCoreVersion(): boolean
```
Is this Package incompatible with the currently installed core Foundry VTT software version?

*Inherited from BasePackage.incompatibleWithCoreVersion*

### `invalid`
```typescript
get invalid(): boolean
```
Is the current state of this DataModel invalid?

*Inherited from BasePackage.invalid*

### `schema`
```typescript
get schema(): SchemaField
```
Define the data schema for this document instance.

*Inherited from BasePackage.schema*

### `type`
```typescript
get type(): string
```
The type of this package instance. A value in `CONST.PACKAGE_TYPES`.

*Inherited from BasePackage.type*

### `unavailable`
```typescript
get unavailable(): boolean
```
A flag which defines whether this package is unavailable to be used.

*Inherited from BasePackage.unavailable*

### `validationFailures`
```typescript
get validationFailures(): {
  fields: null | DataModelValidationFailure;
  joint: null | DataModelValidationFailure;
}
```
An array of validation failure instances which may have occurred when this instance was last validated.

*Inherited from BasePackage.validationFailures*

### Static Accessors

#### `collection`
```typescript
static get collection(): string
```
The named collection to which this package type belongs.

*Inherited from BasePackage.collection*

#### `schema`
```typescript
static get schema(): SchemaField
```
The Data Schema for all instances of this DataModel.

*Inherited from BasePackage.schema*

---

## Methods

### Instance Methods

Most methods are inherited from BasePackage. See BasePackage documentation for details on:
- `_testRequiredDependencies`
- `_testSupportedSystems`
- `clone`
- `reset`
- `toJSON`
- `toObject`
- `updateSource`
- `validate`

### Static Methods

#### `defineSchema`
```typescript
static defineSchema(): {
  // BasePackage fields
  authors: SetField;
  bugs: StringField;
  changelog: StringField;
  compatibility: PackageCompatibility;
  description: HTMLField;
  download: StringField;
  esmodules: SetField;
  exclusive: BooleanField;
  flags: ObjectField;
  id: StringField;
  languages: SetField;
  license: StringField;
  manifest: StringField;
  media: SetField;
  packFolders: SetField;
  packs: PackageCompendiumPacks;
  persistentStorage: BooleanField;
  protected: BooleanField;
  readme: StringField;
  relationships: PackageRelationships;
  scripts: SetField;
  socket: BooleanField;
  styles: ArrayField<SchemaField>;
  title: StringField;
  url: StringField;
  version: StringField;
} & {
  // System-specific fields
  background: StringField;
  documentTypes: AdditionalTypesField;
  grid: SchemaField;
  initiative: StringField;
  primaryTokenAttribute: StringField;
  secondaryTokenAttribute: StringField;
}
```

Define the data schema for system manifest files. Extends BasePackage schema with system-specific fields.

**System-Specific Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `background` | StringField | Background image or color for the system |
| `documentTypes` | AdditionalTypesField | Custom document type definitions for Actor/Item sub-types |
| `grid` | SchemaField | Default grid configuration (distance, units) |
| `initiative` | StringField | Initiative formula (e.g., "1d20") |
| `primaryTokenAttribute` | StringField | Primary token bar attribute path (e.g., "resources.health") |
| `secondaryTokenAttribute` | StringField | Secondary token bar attribute path (e.g., "resources.power") |

**Example:**
```javascript
class SomeModel extends foundry.abstract.DataModel {
  static defineSchema() {
    return {
      foo: new foundry.data.fields.StringField()
    }
  }
}

class AnotherModel extends SomeModel {
  static defineSchema() {
    // Inheritance and OOP principles apply to schema definition
    const schema = super.defineSchema()
    schema.bar = new foundry.data.fields.NumberField()
    return schema;
  }
}
```

*Overrides BasePackage.defineSchema*

#### `migrateData`
```typescript
static migrateData(data: any, options: any): object
```
Migrate candidate source data for this DataModel which may require initial cleaning or transformations.

**Parameters:**
- `data: any` - The candidate source data from which the model will be constructed
- `options: any` - Migration options

**Returns:** Migrated source data, which is the same object as the `source` argument

*Overrides BasePackage.migrateData*

#### `shimData`
```typescript
static shimData(data: any, options: any): object
```
Take data which conforms to the current data schema and add backwards-compatible accessors to it in order to support older code which uses this data.

**Parameters:**
- `data: any` - Data which matches the current schema
- `options: any` - Additional shimming options

**Returns:** Data with added backwards-compatible properties, which is the same object as the `data` argument

*Overrides BasePackage.shimData*

#### Other Static Methods

The following methods are inherited from BasePackage without modification:
- `fromJSON` - Create instance from JSON string
- `fromRemoteManifest` - Retrieve package from remote manifest URL
- `fromSource` - Create instance from trusted source
- `isIncompatibleWithCoreVersion` - Test version compatibility
- `migrateDataSafe` - Safely wrap data migration
- `testAvailability` - Check compatibility against current installation
- `testDependencyCompatibility` - Check dependency compatibility
- `validateId` - Validate package ID
- `validateJoint` - Evaluate joint validation rules
- `validateVersion` - Validate version string
- `_initializationOrder` - Order DataFields for initialization

---

## System Manifest Example

A complete `system.json` example showing BaseSystem fields:

```json
{
  "id": "mysystem",
  "title": "My Game System",
  "description": "A custom game system for Foundry VTT",
  "version": "1.0.0",
  "compatibility": {
    "minimum": "12",
    "verified": "13"
  },
  "authors": [{
    "name": "Author Name",
    "url": "https://example.com",
    "discord": "username"
  }],
  "esmodules": ["mysystem.mjs"],
  "styles": ["styles/mysystem.css"],
  "languages": [{
    "lang": "en",
    "name": "English",
    "path": "lang/en.json"
  }],
  "documentTypes": {
    "Actor": {
      "character": {},
      "npc": {}
    },
    "Item": {
      "weapon": {},
      "armor": {},
      "spell": {}
    }
  },
  "grid": {
    "distance": 5,
    "units": "ft"
  },
  "initiative": "1d20",
  "primaryTokenAttribute": "attributes.hp",
  "secondaryTokenAttribute": "attributes.mp",
  "background": "systems/mysystem/assets/background.jpg",
  "url": "https://github.com/username/mysystem",
  "manifest": "https://github.com/username/mysystem/releases/latest/download/system.json",
  "download": "https://github.com/username/mysystem/releases/latest/download/mysystem.zip"
}
```

---

## System-Specific Features

### Document Types

The `documentTypes` field allows you to define custom sub-types for Actors and Items:

```json
"documentTypes": {
  "Actor": {
    "hero": { "htmlFields": ["biography"] },
    "villain": { "htmlFields": ["backstory"] },
    "minion": {}
  },
  "Item": {
    "weapon": {},
    "armor": {},
    "consumable": {}
  }
}
```

### Grid Configuration

Define default grid settings for scenes:

```json
"grid": {
  "distance": 5,
  "units": "ft",
  "type": 1
}
```

### Token Attributes

Configure which attributes appear on token bars:

```json
"primaryTokenAttribute": "resources.health",
"secondaryTokenAttribute": "resources.power"
```

These paths reference fields in your Actor data model:
```javascript
{
  system: {
    resources: {
      health: { value: 10, max: 10 },
      power: { value: 5, max: 5 }
    }
  }
}
```

### Initiative Formula

Define the default initiative roll formula:

```json
"initiative": "1d20 + @attributes.dexterity.mod"
```

### Strict Data Cleaning

Control whether the system enforces strict type checking:

```javascript
// In your system's init hook
CONFIG.strictDataCleaning = true;
```

This enforces that data conforms strictly to your `template.json` types.

---

## Configuration in System Code

When initializing your system, configure these settings:

```javascript
Hooks.once("init", () => {
  // Configure document classes
  CONFIG.Actor.documentClass = MyActorClass;
  CONFIG.Item.documentClass = MyItemClass;
  
  // Configure data models for sub-types
  CONFIG.Actor.dataModels = {
    character: CharacterDataModel,
    npc: NPCDataModel
  };
  
  CONFIG.Item.dataModels = {
    weapon: WeaponDataModel,
    armor: ArmorDataModel
  };
  
  // Configure trackable attributes
  CONFIG.Actor.trackableAttributes = {
    character: {
      bar: ["resources.health", "resources.power"],
      value: ["resources.gold"]
    }
  };
});
```

---

## Key Differences from BasePackage

BaseSystem adds the following system-specific features:

1. **Document Types** - Define Actor and Item sub-types
2. **Grid Settings** - Default grid distance and units
3. **Initiative Formula** - Default initiative roll
4. **Token Attributes** - Primary and secondary token bar attributes
5. **Background** - System background image/color
6. **Strict Data Cleaning** - Type enforcement option

All other functionality is inherited from BasePackage.

---

## Related Classes

- **BasePackage** - Parent class with common package functionality
- **System** - Extended class for runtime system instances
- **BaseWorld** - Sibling class for world packages
- **BaseModule** - Sibling class for module packages

---

## Usage Notes

### System vs BaseSystem

- **BaseSystem** - Used for manifest definition and validation
- **System** - Runtime instance with additional methods and properties

### Document Type Configuration

Use `documentTypes` in `system.json` to declare your sub-types, then configure their data models in your system's init hook:

```javascript
// system.json
"documentTypes": {
  "Actor": {
    "character": {},
    "npc": {}
  }
}

// mysystem.mjs
CONFIG.Actor.dataModels = {
  character: CharacterDataModel,
  npc: NPCDataModel
};
```

### Token Attribute Paths

Token attribute paths use dot notation to reference nested properties:
- `"resources.health"` → `actor.system.resources.health`
- `"attributes.hp"` → `actor.system.attributes.hp`

The system looks for `value` and `max` properties within these objects for token bars.

---

*Document saved from: https://foundryvtt.com/api/classes/foundry.packages.BaseSystem.html*  
*API Version: 13.350 Stable*  
*Date: 2025-10-17*

