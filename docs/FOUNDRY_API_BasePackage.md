# Foundry VTT API - BasePackage Class

Source: https://foundryvtt.com/api/classes/foundry.packages.BasePackage.html
Version: 13.350 Stable

## Overview

The data schema used to define a Package manifest. Specific types of packages extend this schema with additional fields.

### Type Parameters
- `PackageSchema` - The source data from the package manifest

### Hierarchy
```
DataModel
  └─ BasePackage
       ├─ BaseWorld
       ├─ BaseSystem
       └─ BaseModule
```

---

## Constructors

### `constructor`

```typescript
new BasePackage<PackageSchema extends PackageManifestData>(
  data: PackageManifestData,
  options?: object = {}
): BasePackage<PackageSchema>
```

**Parameters:**
- `data: PackageManifestData` - Source data for the package
- `options: object = {}` - Options which affect DataModel construction

**Returns:** `BasePackage<PackageSchema>`

---

## Properties

### Instance Properties

#### `_source`
```typescript
_source: PackageSchema
```
The source data object for this DataModel instance. Once constructed, the source object is sealed such that no keys may be added nor removed.

*Inherited from DataModel._source*

#### `availability`
```typescript
availability: number
```
An availability code in `PACKAGE_AVAILABILITY_CODES` which defines whether this package can be used.

#### `exclusive`
```typescript
exclusive: boolean
```
A flag which tracks whether this package is a free Exclusive pack.

#### `hasStorage`
```typescript
hasStorage: boolean
```
A flag which tracks if this package has files stored in the persistent storage folder.

#### `locked`
```typescript
locked: boolean
```
A flag which tracks whether this package is currently locked.

#### `owned`
```typescript
owned: null | boolean
```
A flag which tracks whether this package is owned, if it is protected.

#### `parent`
```typescript
parent: null | DataModel<object, DataModelConstructionContext>
```
An immutable reverse-reference to a parent DataModel to which this model belongs.

*Inherited from DataModel.parent*

#### `tags`
```typescript
tags: string[]
```
A set of Tags that indicate what kind of Package this is, provided by the Website.

### Static Properties

#### `_schema` (Internal)
```typescript
static _schema: SchemaField
```
The defined and cached Data Schema for all instances of this DataModel.

*Inherited from DataModel._schema*

#### `LOCALIZATION_PREFIXES`
```typescript
static LOCALIZATION_PREFIXES: string[] = ...
```
*Overrides DataModel.LOCALIZATION_PREFIXES*

#### `type` (Abstract)
```typescript
static type: string = "package"
```
Define the package type in `CONST.PACKAGE_TYPES` that this class represents. Each BasePackage subclass must define this attribute.

---

## Accessors

### Instance Accessors

#### `incompatibleWithCoreVersion`
```typescript
get incompatibleWithCoreVersion(): boolean
```
Is this Package incompatible with the currently installed core Foundry VTT software version?

#### `invalid`
```typescript
get invalid(): boolean
```
Is the current state of this DataModel invalid? The model is invalid if there is any unresolved failure.

*Inherited from DataModel.invalid*

#### `schema`
```typescript
get schema(): SchemaField
```
Define the data schema for this document instance.

*Inherited from DataModel.schema*

#### `type`
```typescript
get type(): string
```
The type of this package instance. A value in `CONST.PACKAGE_TYPES`.

#### `unavailable`
```typescript
get unavailable(): boolean
```
A flag which defines whether this package is unavailable to be used.

#### `validationFailures`
```typescript
get validationFailures(): {
  fields: null | DataModelValidationFailure;
  joint: null | DataModelValidationFailure;
}
```
An array of validation failure instances which may have occurred when this instance was last validated.

*Inherited from DataModel.validationFailures*

### Static Accessors

#### `collection`
```typescript
static get collection(): string
```
The named collection to which this package type belongs.

#### `schema`
```typescript
static get schema(): SchemaField
```
The Data Schema for all instances of this DataModel.

*Inherited from DataModel.schema*

---

## Methods

### Instance Methods

#### `_testRequiredDependencies` (Internal)
```typescript
_testRequiredDependencies(
  modulesCollection: Collection<string, Module>
): Promise<boolean>
```
Test that the dependencies of a package are satisfied as compatible. This method assumes that all packages in modulesCollection have already had their own availability tested.

**Parameters:**
- `modulesCollection: Collection<string, Module>` - A collection which defines the set of available modules

**Returns:** `Promise<boolean>` - Are all required dependencies satisfied?

#### `_testSupportedSystems` (Internal)
```typescript
_testSupportedSystems(
  systemCollection: Collection<string, System>
): Promise<boolean>
```
Test compatibility of a package's supported systems.

**Parameters:**
- `systemCollection: Collection<string, System>` - A collection which defines the set of available systems

**Returns:** `Promise<boolean>` - True if all supported systems which are currently installed are compatible or if the package has no supported systems. Returns false otherwise, or if no supported systems are installed.

#### `clone`
```typescript
clone(
  data?: object = {},
  context?: DataModelConstructionContext = {}
): DataModel | Promise<DataModel>
```
Clone a model, creating a new data model by combining current data with provided overrides.

**Parameters:**
- `data: object = {}` - Additional data which overrides current document data at the time of creation
- `context: DataModelConstructionContext = {}` - Context options passed to the data model constructor

**Returns:** The cloned instance

*Inherited from DataModel.clone*

#### `reset`
```typescript
reset(): void
```
Reset the state of this data instance back to mirror the contained source data, erasing any changes.

*Inherited from DataModel.reset*

#### `toJSON`
```typescript
toJSON(): object
```
Extract the source data for the DataModel into a simple object format that can be serialized.

**Returns:** The document source data expressed as a plain object

*Inherited from DataModel.toJSON*

#### `toObject`
```typescript
toObject(source?: boolean = true): object
```
Copy and transform the DataModel into a plain object. Draw the values of the extracted object from the data source (by default) otherwise from its transformed values.

**Parameters:**
- `source: boolean = true` - Draw values from the underlying data source rather than transformed values

**Returns:** The extracted primitive object

*Inherited from DataModel.toObject*

#### `updateSource`
```typescript
updateSource(
  changes?: object = {},
  options?: DataModelUpdateOptions = {}
): object
```
Update the DataModel locally by applying an object of changes to its source data. The provided changes are expanded, cleaned, validated, and stored to the source data object for this model. The provided changes argument is mutated in this process. The source data is then re-initialized to apply those changes to the prepared data. The method returns an object of differential changes which modified the original data.

**Parameters:**
- `changes: object = {}` - New values which should be applied to the data model
- `options: DataModelUpdateOptions = {}` - Options which determine how the new data is merged

**Returns:** An object containing differential keys and values that were changed

**Throws:** An error if the requested data model changes were invalid

*Inherited from DataModel.updateSource*

#### `validate`
```typescript
validate(options?: DataModelValidationOptions = {}): boolean
```
Validate the data contained in the document to check for type and content. If changes are provided, missing types are added to it before cleaning and validation. This mutates the provided changes. This function throws an error if data within the document is not valid.

**Parameters:**
- `options: DataModelValidationOptions = {}` - Options which affect validation behavior

**Returns:** An indicator for whether the document contains valid data

*Inherited from DataModel.validate*

### Static Methods

#### `defineSchema`
```typescript
static defineSchema(): {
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
}
```

Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.

The schemas defined by the core software in classes like `foundry.documents.BaseActor` are validated by the server, where user code does not run. However, almost all documents have a `flags` field to store data, and many have a `system` field that can be configured to be a `foundry.abstract.TypeDataModel` instance. Those models are _not_ constructed on the server and rely purely on client-side code, which means certain extra-sensitive fields must be also be registered through your package manifest.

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

*Overrides DataModel.defineSchema*

#### `fromJSON`
```typescript
static fromJSON(json: string): DataModel
```
Create a DataModel instance using a provided serialized JSON string.

**Parameters:**
- `json: string` - Serialized document data in string format

**Returns:** A constructed data model instance

*Inherited from DataModel.fromJSON*

#### `fromRemoteManifest`
```typescript
static fromRemoteManifest(
  manifestUrl: string,
  options?: { strict?: boolean } = {}
): Promise<ServerPackage>
```
Retrieve the latest Package manifest from a provided remote location.

**Parameters:**
- `manifestUrl: string` - A remote manifest URL to load
- `options: { strict?: boolean } = {}` - Additional options which affect package construction
  - `strict?: boolean` - Whether to construct the remote package strictly

**Returns:** `Promise<ServerPackage>` - A Promise which resolves to a constructed ServerPackage instance

**Throws:** An error if the retrieved manifest data is invalid

#### `fromSource`
```typescript
static fromSource(
  source: object,
  context?: Omit<DataModelConstructionContext, "strict"> & DataModelFromSourceOptions = {}
): DataModel
```
Create a new instance of this DataModel from a source record. The source is presumed to be trustworthy and is not strictly validated.

**Parameters:**
- `source: object` - Initial document data which comes from a trusted source
- `context: {...} = {}` - Model construction context

**Returns:** DataModel instance

*Inherited from DataModel.fromSource*

#### `isIncompatibleWithCoreVersion`
```typescript
static isIncompatibleWithCoreVersion(availability: number): boolean
```
Test if a given availability is incompatible with the core version.

**Parameters:**
- `availability: number` - The availability value to test

**Returns:** `boolean`

#### `migrateData`
```typescript
static migrateData(data: any, options?: {} = {}): object
```
Migrate candidate source data for this DataModel which may require initial cleaning or transformations.

**Parameters:**
- `data: any` - The candidate source data from which the model will be constructed
- `options: {} = {}`

**Returns:** Migrated source data, which is the same object as the `source` argument

*Overrides DataModel.migrateData*

#### `migrateDataSafe`
```typescript
static migrateDataSafe(source: object): object
```
Wrap data migration in a try/catch which attempts it safely.

**Parameters:**
- `source: object` - The candidate source data from which the model will be constructed

**Returns:** Migrated source data, which is the same object as the `source` argument

*Inherited from DataModel.migrateDataSafe*

#### `shimData`
```typescript
static shimData(
  data: object,
  options?: { embedded?: boolean } = {}
): object
```
Take data which conforms to the current data schema and add backwards-compatible accessors to it in order to support older code which uses this data.

**Parameters:**
- `data: object` - Data which matches the current schema
- `options: { embedded?: boolean } = {}` - Additional shimming options
  - `embedded?: boolean` - Apply shims to embedded models?

**Returns:** Data with added backwards-compatible properties, which is the same object as the `data` argument

*Inherited from DataModel.shimData*

#### `testAvailability`
```typescript
static testAvailability(
  data: Partial<PackageManifestData>,
  options?: { release?: any } = {}
): number
```
Check the given compatibility data against the current installation state and determine its availability.

**Parameters:**
- `data: Partial<PackageManifestData>` - The compatibility data to test
- `options: { release?: any } = {}`
  - `release?: any` - A specific software release for which to test availability. Tests against the current release by default.

**Returns:** `number` - Availability code

#### `testDependencyCompatibility`
```typescript
static testDependencyCompatibility(
  compatibility: PackageCompatibility,
  dependency: BasePackage<any>
): boolean
```
Determine if a dependency is within the given compatibility range.

**Parameters:**
- `compatibility: PackageCompatibility` - The compatibility range declared for the dependency, if any
- `dependency: BasePackage<any>` - The known dependency package

**Returns:** `boolean` - Is the dependency compatible with the required range?

#### `validateId`
```typescript
static validateId(id: string): void
```
Validate that a Package ID is allowed.

**Parameters:**
- `id: string` - The candidate ID

**Throws:** An error if the candidate ID is invalid

#### `validateJoint`
```typescript
static validateJoint(data: object): void
```
Evaluate joint validation rules which apply validation conditions across multiple fields of the model. Field-specific validation rules should be defined as part of the DataSchema for the model. This method allows for testing aggregate rules which impose requirements on the overall model.

**Parameters:**
- `data: object` - Candidate data for the model

**Throws:** An error if a validation failure is detected

*Inherited from DataModel.validateJoint*

#### `validateVersion`
```typescript
static validateVersion(version: string): void
```
Validate that a version is allowed.

**Parameters:**
- `version: string` - The candidate version

**Throws:** An error if the version is invalid

#### `_initializationOrder` (Protected)
```typescript
protected static _initializationOrder(): Generator<[string, DataField], any, any>
```
A generator that orders the DataFields in the DataSchema into an expected initialization order.

**Yields:** Field entries in initialization order

*Inherited from DataModel._initializationOrder*

---

## Package Schema Fields

The `defineSchema` method returns an object with the following fields:

| Field | Type | Description |
|-------|------|-------------|
| `authors` | SetField | Package authors |
| `bugs` | StringField | Bug tracker URL |
| `changelog` | StringField | Changelog URL |
| `compatibility` | PackageCompatibility | Version compatibility info |
| `description` | HTMLField | Package description |
| `download` | StringField | Download URL |
| `esmodules` | SetField | ES module file paths |
| `exclusive` | BooleanField | Exclusive pack flag |
| `flags` | ObjectField | Custom flags |
| `id` | StringField | Package identifier |
| `languages` | SetField | Language support |
| `license` | StringField | License information |
| `manifest` | StringField | Manifest URL |
| `media` | SetField | Media files |
| `packFolders` | SetField | Compendium pack folders |
| `packs` | PackageCompendiumPacks | Compendium packs |
| `persistentStorage` | BooleanField | Persistent storage flag |
| `protected` | BooleanField | Protected package flag |
| `readme` | StringField | README URL |
| `relationships` | PackageRelationships | Package relationships/dependencies |
| `scripts` | SetField | Script file paths |
| `socket` | BooleanField | Socket usage flag |
| `styles` | ArrayField<SchemaField> | Stylesheet definitions |
| `title` | StringField | Package title |
| `url` | StringField | Package homepage URL |
| `version` | StringField | Package version |

---

## Related Classes

- **BaseWorld** - Extends BasePackage for world packages
- **BaseSystem** - Extends BasePackage for system packages
- **BaseModule** - Extends BasePackage for module packages

---

## Usage Notes

### Package Availability

The `availability` property uses codes from `PACKAGE_AVAILABILITY_CODES` to determine if a package can be used.

### Version Compatibility

Use `testAvailability` and `isIncompatibleWithCoreVersion` to check if a package is compatible with the current Foundry VTT version.

### Schema Definition

When extending BasePackage, always call `super.defineSchema()` first to inherit base schema fields, then add your custom fields.

### Data Migration

Implement `migrateData` when you need to transform data from older versions of your package to the current schema.

---

*Document saved from: https://foundryvtt.com/api/classes/foundry.packages.BasePackage.html*  
*API Version: 13.350 Stable*  
*Date: 2025-10-17*

