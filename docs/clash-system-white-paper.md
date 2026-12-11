# CLASH Foundry VTT System — Maintainer White Paper

**System:** CLASH — The Opposed-Roll RPG (`clash-system`)  
**Foundry:** ApplicationV2 / TypeDataModel APIs (introduced in V13; the target version is set in `AGENTS.md` §1)  
**Code version:** 1.0.0  
**Audience:** anyone who needs to change rules, fix bugs, or add features

This document describes how the game works **as the code implements it**, how that implementation is structured, and where to edit each behavior. **For game rules the CLASH Core Rules PDF is the authority** (see `AGENTS.md` §1). This paper is an implementation reference and defers to it: it documents the code even where the code falls short of the rules, and every known departure from the rules is listed in [§18](#18-what-the-code-does-not-automate).

---

## Contents

1. [Purpose](#1-purpose)
2. [How CLASH works (rules as coded)](#2-how-clash-works-rules-as-coded)
3. [Technology stack](#3-technology-stack)
4. [Repository layout](#4-repository-layout)
5. [Boot sequence](#5-boot-sequence)
6. [Configuration constants](#6-configuration-constants)
7. [Data models](#7-data-models)
8. [Document classes](#8-document-classes)
9. [The roll engine](#9-the-roll-engine)
10. [Chat cards, flags, and sockets](#10-chat-cards-flags-and-sockets)
11. [Sheets and templates](#11-sheets-and-templates)
12. [Combat and initiative](#12-combat-and-initiative)
13. [Localization and styles](#13-localization-and-styles)
14. [Compendium packs](#14-compendium-packs)
15. [Public API](#15-public-api)
16. [Recipes: common changes](#16-recipes-common-changes)
17. [Debugging guide](#17-debugging-guide)
18. [What the code does not automate](#18-what-the-code-does-not-automate)
19. [Coding conventions](#19-coding-conventions)
20. [File index](#20-file-index)

---

## 1. Purpose

CLASH is a Foundry **game system** (not a module). It replaces Foundry’s default Actor/Item/Combat behavior with:

- six attributes on a die ladder
- skills as embedded Items that form dice pools
- simultaneous opposed rolls (“CLASHes”) via chat cards
- Burns, injuries, rests, Shine, and per-round initiative

There is **no bundler**. Runtime code is plain ES modules loaded from `system.json` → `module/clash.mjs`. The only build step compiles authoring JSON in `packs-src/` into LevelDB compendia under `packs/`.

After any change that must exist at runtime, reload the Foundry world (`F5` in the game window, or restart). After editing `packs-src/`, run `npm run build:packs` and then reload.

---

## 2. How CLASH works (rules as coded)

### 2.1 The dice pool

A skill roll is `N` dice of the linked attribute’s size:

```
pool = (skill.level) × (actor.attributes[skill.attribute])
```

Example: Swordplay Level 3 on Force d8 → `3d8`.

Modifiers that **change the formula**:

| Source | Effect |
|--------|--------|
| Untrained (no skill) | `1` × chosen attribute die |
| The Upper Hand | +1 die |
| Potency Burn | +1 die per charge |
| Extra dice (dialog) | +N dice (catch-all for items/GM fiat) |
| Situational modifier | flat `+` / `−` |
| Injury penalty | flat `−` equal to the character's **injury level** |

Formula construction lives in `ClashRoller.#buildRoll` (`module/apps/clash-roller.mjs`).

### 2.2 Opposed CLASHes

1. Attacker configures a pool and confirms. **Burns are spent immediately.** Dice are **not** rolled yet.
2. A pending **attack card** posts with the locked formula.
3. The designated defender’s client opens the defense dialog automatically (manual **Roll Defense** remains as fallback).
4. Defender confirms. **Both pools evaluate in the same function**, ties reroll (guard of 20), then a **result card** posts.
5. If the attacker used an Attack-type skill (or no skill — treated as an attack) **and** won, damage = `attackTotal − defenseTotal`. Severity = `ceil(damage / 4)`, capped at 6.
6. GM clicks **Apply Injury** on the result card.

Ties never stand. Lethal (severity 6) has **no Injury Die**.

### 2.3 Group CLASHes

The Lead checks **Lead a Group CLASH** in the roll dialog.

- Lead pool is locked (Burns paid) and held.
- Allies **Join as Support**: each contributes `1` die of **their own rating in the Lead’s attribute**.
- GM **Resolve**: either the targeted actor’s defense dialog, or a GM-defined task pool.
- Support cutoff = `ceil(opposingDieSize / 2)`. Dice that meet it add their face value to the Lead total.
- If more than half of supports fail the cutoff, the result flags a **complication** (narrative; not automated further).
- Damage applies only if the Lead skill is type `attack` **and** there is a targeted actor.

Player joins that cannot update the chat message are relayed to the active GM over the system socket.

### 2.4 Treatment

Target an injured token and roll a skill with `type === "stabilization"` while the target `needsStabilization`. The opposition is `1` × the **Injury Die for the character's injury level**. Success calls `actor.stabilize()`. Lethal (level 6+, `die: null`) cannot be treated.

### 2.5 Injuries, death, rests

- Each actor has one `system.injury` value: `{ level, stabilized }`. Individual wounds are not tracked.
- Applying damage **adds** severity to `injury.level` and sets `stabilized: false`.
- Death when injury level ≥ **6** (`CLASH.deathThreshold`).
- **Break:** refill Burn Charges; refresh `usage.type === "refresh"` items.
- **Core Rest:** Break, plus a stabilized injury loses 1 level (0 clears); an unstabilized injury gains 1 level (capped at 6).

### 2.6 Burns, Gambit, Shine, Restoration

Burn cost = Potency + Scale + Duration + (Reach ? 1 : 0).

- **Potency** is the only Burn that changes dice.
- **Scale, Reach, Duration** are recorded on chat cards for the table; they do not auto-target, change range, or persist rounds.
- **Gambit:** skip spending charges; trade-off text is stored on the card.
- **Restoration:** 2 charges per injury level healed, from the Status tab. Remaining injury (if any) is marked stabilized. The code does **not** require a Power skill.
- **Shine:** sets `system.shine.used` and posts a chat declaration. It does **not** auto-resolve a CLASH.

### 2.7 Advancement

Winning a meaningful CLASH can **Mark Success** on the skill used. **Breakthrough** rolls that skill’s pool against an identical GM pool. Win resets `successes` to 0; the three training options (raise attribute, raise level, learn a skill) are **manual**.

### 2.8 Equipment

Three equipped items max. Using an item decrements uses (if not passive) and posts a flavor card. Item **effect types are not mechanically applied** — Bonus, Protection, etc. are GM-interpreted from the description.

---

## 3. Technology stack

| Piece | Choice | Why it matters |
|-------|--------|----------------|
| Language | ES modules (`.mjs`) | No transpile; Foundry loads `esmodules` from `system.json` |
| Foundry APIs | v13 ApplicationV2, DialogV2, TypeDataModel | Do **not** use AppV1 `ActorSheet` / `FormApplication` |
| Templates | Handlebars (`.hbs`) | Rendered via `foundry.applications.handlebars` |
| Documents | `Actor`, `Item`, `Combat`, `Combatant` subclasses | Registered in `init` |
| Data | `foundry.abstract.TypeDataModel` | Schema + `prepareDerivedData` |
| Chat | `ChatMessage` flags under `flags["clash-system"]` | Cards are HTML + flags, not a custom document |
| Multi-client | `system.json` `"socket": true` | Group join relay |
| Packs | `@foundryvtt/foundryvtt-cli` `compilePack` | Author JSON, compile LevelDB |

**Do not** import Foundry internals as Node packages. Game code runs in Foundry’s browser context (`game`, `CONFIG`, `Hooks`, `foundry.*`).

---

## 4. Repository layout

```
clash-system/
├── system.json              Manifest: id, document types, packs, socket
├── module/
│   ├── clash.mjs            Entry: init hooks, sheet registration, helpers
│   ├── config.mjs           CLASH constants + severityForDamage / dieSize
│   ├── chat.mjs             Chat button wiring + auto-defense + socket
│   ├── data/                TypeDataModels (schema + derived fields)
│   ├── documents/           Actor / Item / Combat(ant) document classes
│   └── apps/                ApplicationV2 sheets + ClashRoller
├── templates/               Handlebars: actor, item, chat, dialog
├── styles/clash.css         All UI chrome
├── lang/en.json             All player-facing strings
├── packs-src/               Authoring JSON for compendia (edit these)
├── packs/                   Compiled LevelDB (generated)
├── scripts/build-packs.mjs  Pack compiler
├── assets/                  Logo + die SVGs
└── docs/                    This paper
```

**Where to start for a given task**

| I want to… | Start here |
|------------|------------|
| Change a number (max burns, death, slots) | `module/config.mjs` |
| Change what a roll does | `module/apps/clash-roller.mjs` |
| Change injury/rest/burn spending | `module/documents/actor.mjs` |
| Change a sheet button | `module/apps/actor-sheet.mjs` + matching `.hbs` |
| Change a chat button | `module/chat.mjs` + matching chat `.hbs` |
| Change stored fields on actors/items | matching file in `module/data/` **and** existing world data |
| Change visible text | `lang/en.json` |
| Change look | `styles/clash.css` |
| Change example content / rules journal | `packs-src/*.json` then `npm run build:packs` |

---

## 5. Boot sequence

`system.json` lists `"esmodules": ["module/clash.mjs"]`. Foundry imports that file once.

```mermaid
sequenceDiagram
  participant F as Foundry
  participant E as clash.mjs
  participant C as chat.mjs

  F->>E: import module
  F->>E: Hooks.once("init")
  E->>E: game.clash = { CLASH, ClashRoller }
  E->>E: CONFIG.Actor/Item/Combat(ant).documentClass
  E->>E: CONFIG.Actor/Item.dataModels
  E->>E: unregister AppV1 sheets; register V2 sheets
  E->>E: registerHandlebarsHelpers()
  E->>C: registerChatHooks()
  E->>E: loadTemplates(partials)
  F->>E: Hooks.once("ready")
```

**`init` does four kinds of registration:**

1. **Document classes** — every Actor in the world becomes a `ClashActor`, every Combat a `ClashCombat`, and so on.
2. **Data models** — `actor.type === "character"` uses `CharacterData`; `"npc"` uses `NpcData`; items `"skill"` / `"equipment"` likewise.
3. **Sheets** — `ClashCharacterSheet` / `ClashNpcSheet` / `ClashSkillSheet` / `ClashEquipmentSheet`. Legacy AppV1 defaults are unregistered so v14+ will not break.
4. **Chat + templates** — button listeners, auto-defense, socket; Handlebars partials for cards.

There is no `ready` logic beyond a console log. Macros and other modules should use `game.clash` after `init` (or `ready` to be safe).

---

## 6. Configuration constants

`module/config.mjs` exports `CLASH` (also `CONFIG.CLASH` and `game.clash.CLASH`) plus two helpers.

**Change game numbers here first.** Sheets, models, and the roller all import this object. Labels are **localization keys**, not English strings — resolve with `game.i18n.localize`.

| Key | Meaning |
|-----|---------|
| `attributes` | `force`, `resilience`, `deftness`, `reason`, `will`, `acuity` |
| `dieSteps` | `["d4","d6","d8","d10","d12","d20"]` — order is the ladder |
| `dieRanks` | Flavor names per die (Feeble … Superhuman) |
| `slotsForDie` | Skill slots: d4→4, +1 per step, d20→9 |
| `skillTypes` | `attack`, `defense`, `initiative`, `stabilization`, `other` |
| `skillRanges` | `adjacent`, `distant` |
| `skillSources` | `mundane`, `power`, `empower` |
| `skillLevels` | `[2,3,4,5,6]` |
| `injuries` | Severity bands 1–6: label key, injury die, damage band (lookup table) |
| `deathThreshold` | `6` |
| `maxBurnCharges` | `6` |
| `burnEffects` | potency, scale, reach, duration, restoration |
| `maxEquipped` | `3` |
| `rarities` / `effectTypes` / `usageTypes` | Equipment vocab |
| `powerLevels` | NPC Will-die + Build Point budget |

**Helpers**

```js
severityForDamage(damage)  // 0 if ≤0; else min(6, ceil(damage/4))
dieSize("d8")              // 8
```

Adding a new attribute, skill type, or rarity is not a one-file change: update `CLASH`, `lang/en.json`, any schema `choices:`, and any roller/sheet code that **special-cases** the new value (attack damage, initiative, treatment, empower-not-rollable, etc.).

---

## 7. Data models

Foundry stores `Actor.system` / `Item.system` according to these schemas. Derived fields (`injuryPenalty`, `pool`, `dead`, …) exist **in memory only** — do not write them with `actor.update`.

### 7.1 Inheritance

```
foundry.abstract.TypeDataModel
  └── ClashActorBase          module/data/actor-base.mjs
        ├── CharacterData     module/data/character.mjs   (+ shine.used)
        └── NpcData           module/data/npc.mjs         (+ powerLevel, derived buildPoints / willDie)

  ├── SkillData               module/data/skill.mjs
  └── EquipmentData           module/data/equipment.mjs
```

`system.json` `documentTypes` must list the same type ids (`character`, `npc`, `skill`, `equipment`). HTML fields listed there (`biography`, `notes`, `description`) get Foundry’s rich-text handling.

### 7.2 Actor schema (`ClashActorBase`)

```
system.attributes.{force,resilience,deftness,reason,will,acuity}  // die string, default "d4"
system.burn.value / system.burn.max                               // integers, default 6
system.injury      { level (≥0), stabilized }
system.concept
system.biography   (HTML)
system.notes       (HTML)
```

**Derived in `prepareDerivedData`:**

- `injuryPenalty` — equals `injury.level`
- `dead` — penalty ≥ `CLASH.deathThreshold`
- `needsStabilization` — level > 0 and not stabilized
- `injuryDie` / `injuryLabelKey` — from current level via `CLASH.injuries`
- `slots[attr] = { max, used }` — used counts embedded skill items per attribute

**Migration:** `ClashActorBase.migrateData` converts legacy `injuries[]` into a single `injury` by summing levels and setting `stabilized` only if every old row was stabilized (or level is 0).

**Character only:** `system.shine.used` (boolean).

**NPC only:** `system.powerLevel` (`feeble`…`pinnacle`). Derived `buildPoints` and `willDie` are **display/budget helpers**. The sheet does **not** auto-set the Will attribute die from power level.

### 7.3 Skill schema

```
system.level        2–6
system.attribute    one of CLASH.attributes keys
system.type         attack | defense | initiative | stabilization | other
system.range        adjacent | distant
system.source       mundane | power | empower
system.successes    integer ≥ 0
system.description  HTML
```

**Derived:** `isRollable` (`source !== "empower"`), `die` (from parent actor), `pool` (e.g. `"3d8"`). Empower skills are passive gateways; the sheet refuses to roll them.

### 7.4 Equipment schema

```
system.rarity       common | rare | legendary
system.effectType   bonus | enhancement | advantage | empowerment | grant | recovery | protection | utility
system.equipped     boolean
system.usage.type   passive | refresh | charges
system.usage.value / max
system.description  HTML
```

**Derived:** `hasUses`, `depleted`.

### 7.5 Migrating existing worlds

Adding a field with `initial` is usually safe — Foundry fills it on load. **Renaming or removing** a field needs `migrateData` (and sometimes a `ready` hook that persists the new shape). The injury model uses `ClashActorBase.migrateData` to fold legacy `injuries[]` into `injury`. Changing `choices` can invalidate saved values.

---

## 8. Document classes

These wrap Foundry documents with game methods. Sheets and chat should call these methods rather than writing `system.injury` by hand (except the sheet’s own injury form fields).

### 8.1 `ClashActor` — `module/documents/actor.mjs`

| Method | Behavior |
|--------|----------|
| `injuryPenalty` / `isDead` | Proxies derived data |
| `skills` | Embedded skills, name-sorted |
| `attributeDie(attr)` | Die string or `"d4"` |
| `initiativeSkill` | Highest-level skill with `type === "initiative"`, or `null` |
| `spendBurn(n)` | Deducts charges; warns and returns `false` if short |
| `addInjury(level)` | Adds severity to `injury.level`, unstabilizes, posts death card if level ≥ 6 |
| `clearInjury` | Sets level 0 / stabilized |
| `stabilize` (`stabilizeAll` alias) | Sets `injury.stabilized: true` |
| `restoreInjury(levels)` | Spend 2×levels, reduce level, mark stabilized |
| `takeBreak` | Burn = max, refresh items, chat |
| `coreRest` | Break + injury progression, death warning in the rest card |
| `useShine` | Characters only; once until reset |
| `_preCreate` | PCs: linked token, sight on, friendly disposition |

`#refreshItems` (private) sets `usage.value = max` on equipment with `usage.type === "refresh"`. Charge-type items are **not** refilled.

### 8.2 `ClashItem` — `module/documents/item.mjs`

| Method | Behavior |
|--------|----------|
| `_preCreate` | Default icons; **soft** slot warning if the parent actor is over slots |
| `toggleEquipped` | Enforces `CLASH.maxEquipped` |
| `use` | Decrement uses (non-passive), post item card |
| `markSuccess(delta)` | Skills only; `successes` never goes below 0 |

Slot overflow is a warning, not a hard block — a character can exceed slots.

### 8.3 Combat classes

See [§12](#12-combat-and-initiative).

---

## 9. The roll engine

**File:** `module/apps/clash-roller.mjs`  
**Class:** `ClashRoller` — all static methods. This is the largest and most important file.

### 9.1 Entry points

| Caller | Method |
|--------|--------|
| Sheet skill / untrained click | `ClashRoller.performAction(actor, { skill, attribute })` |
| Chat “Roll Defense” / auto-defense | `ClashRoller.rollDefense(message)` |
| Chat “Join as Support” | `ClashRoller.joinGroup(message)` |
| Chat “Resolve Group CLASH” | `ClashRoller.resolveGroup(message)` |
| Sheet Breakthrough | `ClashRoller.breakthrough(actor, skill)` |
| GM socket applying a join | `ClashRoller.applyGroupJoin(message, actorUuid)` |

Macros: `game.clash.ClashRoller.performAction(actor, { skill })`.

### 9.2 Dialog → roll package

`prompt(actor, options)` renders `templates/dialog/roll-dialog.hbs` inside `DialogV2.wait`.

Options:

- `skill` — item or `null` (untrained)
- `attribute` — override / untrained
- `isDefense` — skill picker (defense skills sorted first) + untrained attribute
- `allowGroup` — show “Lead a Group CLASH” (only `performAction` sets this)

Live preview (`#activateDialogListeners`) updates pool string and Burn cost on `input`/`change`. Gambit row appears when cost > 0; trade-off row when Gambit is checked. Cost over available charges adds CSS class `over-budget` unless Gambit is on.

`#buildRoll` then:

1. Resolves skill/attribute from form (defense can switch skill).
2. Computes Burn cost; `spendBurn` unless Gambit.
3. Builds formula: `{diceCount}{die} ± flat`.
4. Returns a **package** with an **unevaluated** `Roll`. Opposed and group flows hold that formula until everyone is ready.

Package shape:

```js
{
  actor, skill, attribute, formula, roll,
  burns: { potency, scale, reach, duration, gambit, tradeoff },
  burnCost, upperHand, situational, penalty,
  untrained, groupLead
}
```

### 9.3 `performAction` dispatch

```mermaid
flowchart TD
  A[prompt dialog] --> B{cancelled?}
  B -->|yes| Z[return]
  B -->|no| C{groupLead?}
  C -->|yes| G[create Group card]
  C -->|no| D{target + stabilization + needsStabilization?}
  D -->|yes| T[resolve Treatment now]
  D -->|no| E{target exists and is not self?}
  E -->|yes| AT[create Attack card - dice held]
  E -->|no| R[evaluate roll + plain roll card]
```

Target = `game.user.targets.first()?.actor`. Players must **target a token** (`T` by default) before rolling for opposed / treatment / targeted group.

### 9.4 Opposed resolution (`#resolveClash`)

1. Rebuild attacker roll from `flags.formula` (the original `Roll` object was never stored — only the formula string).
2. Evaluate defense package roll.
3. While totals equal and `guard < 20`, reroll both formulas; collect `rerolls[]`.
4. `isAttack` from flags (`true` if no skill or skill type was `attack` at card creation).
5. Damage only if attacker wins **and** `isAttack`.
6. Post result card with `flags.resolves = attackMessage.id`.
7. If this user can update the attack message, set `resolved: true`.

**Permission note:** the result message is created by the **defender’s** client (speaker = defender). The attacker’s pending card is updated only if that user owns it; otherwise the card stays visually pending until `renderChatMessageHTML` sees a result via `findResult` and disables the button.

### 9.5 Group resolution (`resolveGroup`)

GM-only. Opposition is either a full defense `prompt` on the target, or `#promptTaskPool` (dice count, die, situational). Then a `do/while` rerolls the **entire** clash on ties (lead + every support + opposition).

Support actor is `game.user.character ?? controlled token`. Lead cannot join. Duplicate UUIDs rejected.

### 9.6 Treatment (`#resolveTreatment`)

Evaluates healer pool vs `1{injuryDie}` for the target's injury level. On success, stabilizes immediately if the healer can modify the target; otherwise the treatment card shows **Apply Stabilization** (GM).

### 9.7 Breakthrough

Requires `successes ≥ 1`. Identical pools; ties reroll. Success **only** clears marks — it does not raise attributes or levels.

---

## 10. Chat cards, flags, and sockets

**File:** `module/chat.mjs`  
**Hook:** `renderChatMessageHTML` (v13 HTML element, not jQuery `renderChatMessage`).

### 10.1 Card types (`flags["clash-system"].card`)

| `card` | Template | Role |
|--------|----------|------|
| `roll` | `roll-card.hbs` | Unopposed skill / untrained |
| `attack` | `attack-card.hbs` | Pending opposed CLASH (held pool) |
| `result` | `result-card.hbs` | Opposed outcome |
| `group` | `group-card.hbs` | Pending group CLASH |
| `group-result` | `group-result-card.hbs` | Group outcome |
| `treatment` | `treatment-card.hbs` | Treatment outcome |

Inline HTML (not templates): death, rest, restoration, shine, item use, breakthrough.

### 10.2 Flag fields (typical)

**Attack**

```
card, resolved, attackerUuid, targetUuid, targetName,
skillId, skillName, isAttack, formula, burns
```

**Result**

```
card, resolves, applied, attackerUuid, targetUuid,
attackerWins, damage, severity, skillName,
successActorUuid, successSkillId
```

**Group** — lead identity, attribute, formula, burns, optional target, `supporters: [{ uuid, name, img, die }]`.

Buttons use `data-clash-action="..."`. GM-only buttons also have `data-gm-only` and are **removed from the DOM** for non-GMs on render.

### 10.3 Actions in `onChatAction`

| Action | Who | Effect |
|--------|-----|--------|
| `roll-defense` | Defender owner | `ClashRoller.rollDefense` |
| `join-group` | Support owner | `joinGroup` |
| `resolve-group` | GM | `resolveGroup` |
| `apply-injury` | GM | `target.addInjury(severity)` then `flags.applied` |
| `stabilize` | GM | `target.stabilize()` then `flags.applied` |
| `mark-success` | Skill owner | `skill.markSuccess(1)` then `successMarked` if they can update the message |

Consumed buttons are disabled on later renders (`resolved` / existing result / `applied` / `successMarked`).

### 10.4 Auto-defense (`createChatMessage`)

When an unresolved `attack` card is created:

1. Load defender from `targetUuid`.
2. Active owners of that actor, non-GM first (sorted by user id), else `game.users.activeGM`.
3. **Only that one client** calls `ClashRoller.rollDefense`.

If the designated user cancels, anyone with the Roll Defense button (owner) can retry.

### 10.5 Socket (`system.clash-system`)

`system.json` has `"socket": true`. Payload:

```js
{ type: "groupJoin", messageId, actorUuid, userId }
```

Only `game.users.activeGM` applies it, and only if that user owns the actor. This exists because players often cannot `update` another user’s chat message.

---

## 11. Sheets and templates

### 11.1 ApplicationV2 pattern

Sheets extend `HandlebarsApplicationMixin(ActorSheetV2)` or `ItemSheetV2`.

- `DEFAULT_OPTIONS.actions` maps `data-action` names to **static** handlers. Inside a static handler, `this` is the sheet instance.
- `PARTS` lists templates that compose the window.
- `form.submitOnChange: true` — changing a named input updates the document.
- Tabs are **custom**, not Foundry’s tab plugin: `tabGroups.primary` + `#applyTabState` toggling `.active` on `[data-tab-panel]`.

NPC sheet subclasses the character sheet, drops the Advancement part, and uses tabs `main / status / gear / bio`.

### 11.2 Actor sheet actions (`module/apps/actor-sheet.mjs`)

| `data-action` | What it does |
|---------------|----------------|
| `changeTab` | Switch tab |
| `editImage` | FilePicker for portrait |
| `setDie` | `system.attributes.{key}` |
| `rollSkill` / `rollUntrained` | `ClashRoller.performAction` |
| `createSkill` / `createEquipment` | Embedded item + open sheet |
| `editItem` / `deleteItem` | Item sheet / confirm delete |
| `toggleEquip` / `useItem` | `ClashItem` methods |
| `addInjury` / `clearInjury` / `restoreInjury` | +1 level / clear / Restoration dialog |
| `setBurn` | Click pip `index`; clicking current value decrements by 1 |
| `takeBreak` / `coreRest` / `useShine` / `resetShine` | Confirm then actor method |
| `markSuccess` | `data-delta` ±1 |
| `breakthrough` | `ClashRoller.breakthrough` |

**Injury in the form:** `system.injury.level` and `system.injury.stabilized` submit directly with the sheet.

**Inline item edits:** `[data-item-property="system.level"]` on the Main tab updates the embedded item directly (`#onItemPropertyChange`) — those selects are **not** part of the actor form schema.

**Drag/drop:** skills and equipment from the sidebar/compendium onto the sheet become embedded copies. Same-actor drops are ignored.

### 11.3 Actor templates

| Template | Content |
|----------|---------|
| `header.hbs` | Portrait, name, concept / NPC power level, burn pips, Shine, penalty, rest buttons, death banner |
| `nav.hbs` | Tab strip |
| `main.hbs` | Six attribute blocks: die buttons, slot count, skill rows |
| `status.hbs` | Single injury level + reference table from `config.injuries` |
| `gear.hbs` | Equipped (max 3) vs inventory |
| `advancement.hbs` | Success marks, Breakthrough, training reminder, notes |
| `bio.hbs` | Concept display + biography editor |

Item templates: `skill-sheet.hbs`, `equipment-sheet.hbs`. Chat templates listed in §10. Dialog: `roll-dialog.hbs`. Partial: `burn-tags.hbs`.

Handlebars helpers (registered in `clash.mjs`): `clashEq`, `clashMul`, `clashLoc`.

### 11.4 Adding a sheet control

1. Put `data-action="myAction"` on an element in the `.hbs`.
2. Add `myAction: ClashCharacterSheet.#onMyAction` to `DEFAULT_OPTIONS.actions`.
3. Implement `static async #onMyAction(event, target) { ... }`.
4. Add a `CLASH.*` string in `lang/en.json` and use `{{clashLoc "CLASH...."}}`.
5. Style in `styles/clash.css` under the matching section comment.

---

## 12. Combat and initiative

**File:** `module/documents/combat.mjs`

`ClashCombat`:

- `startCombat` and `nextRound` call `recalibrateInitiative()` after `super`.
- `recalibrateInitiative` → `resetAll()` → `rollAll({ updateTurn: false })` → `turn: 0`.
- `_sortCombatants`: higher initiative first; ties prefer `hasPlayerOwner`; then name.

Because `nextRound` runs on the client that advanced the round, initiative is not rolled once per connected client.

`ClashCombatant._getInitiativeFormula()`:

```
if initiative skill exists:  {level}{attributeDie}
else:                        1{deftnessDie}
then:                        - injuryPenalty   (if > 0)
```

`CONFIG.Combat.initiative.formula` is a dummy `"1d4"`; the real formula always comes from the combatant class.

---

## 13. Localization and styles

### 13.1 `lang/en.json`

All UI text lives here under `CLASH.*` plus Foundry `TYPES.Actor/Item` labels. Templates use `{{clashLoc "CLASH.Roll.Title"}}`. Code uses `game.i18n.localize` / `format`.

When adding a feature, add the strings **before** wiring the UI so you never ship English literals.

`config.mjs` values that look like `"CLASH.Attribute.force"` are keys, not labels.

### 13.2 `styles/clash.css`

CSS variables on `:root` (`--clash-accent`, `--clash-gold`, backgrounds, success/failure). Section comments:

- Sheet shell, Header, Tabs
- Main tab, Status tab, Gear tab, Advancement, Bio
- Item sheets, Roll dialog, Chat cards

Chat messages get class `clash-message` from `chat.mjs`. Cards use `clash-card` plus a specific class (`clash-result-card`, `attacker-wins` / `defender-wins`, etc.).

---

## 14. Compendium packs

`system.json` registers four packs: `skills`, `equipment`, `characters`, `rules`.

**Author in `packs-src/<name>.json`:**

```json
{ "type": "Item" | "Actor" | "JournalEntry", "documents": [ ... ] }
```

Then:

```bash
npm install
npm run build:packs
```

`scripts/build-packs.mjs` assigns deterministic `_id`s from SHA-256 of `packName.documentName` so rebuilds stay stable. Embedded actor items and journal pages get ids too. Output is LevelDB under `packs/`.

Do not hand-edit `.ldb` files. After compiling, reload the world (or restart Foundry) to see pack changes.

Starting characters in `packs-src/characters.json` are full actors with embedded skills (e.g. The Warrior, The Rogue, The Wizard). Rules journal includes chapters plus **Playing CLASH in Foundry**.

**Rules authority:** The journal is a player-facing summary of the Core Rules and must agree with it. When editing it, check the wording against `docs/clash-rules-reference.md`, the page-cited summary.

---

## 15. Public API

After `init`:

```js
game.clash.CLASH          // constants
game.clash.ClashRoller    // roll engine
CONFIG.CLASH              // same constants
```

Useful actor methods from macros (must own the actor):

```js
await actor.spendBurn(2);
await actor.addInjury(2, { description: "Sword wound" });
await actor.takeBreak();
await actor.coreRest();
await game.clash.ClashRoller.performAction(actor, { skill });
```

There is no separate REST API. All persistence is Foundry documents.

---

## 16. Recipes: common changes

### 16.1 Change injury bands or death

Edit `CLASH.injuries` and `severityForDamage` in `config.mjs`, plus `CLASH.deathThreshold`. Update `lang/en.json` labels and the rules journal page in `packs-src/rules.json`. Status tab table is generated from `config.injuries` — no extra template work unless you add columns.

### 16.2 Change max Burn Charges

`CLASH.maxBurnCharges` **and** schema initials in `actor-base.mjs` (`burn.value` / `burn.max`). Existing actors keep their saved `max` until updated.

### 16.3 Add a Burn type (example: “Armor”)

1. `CLASH.burnEffects` + `lang/en.json`.
2. Input in `templates/dialog/roll-dialog.hbs`.
3. Include in `#burnCost` and the `burns` object in `#buildRoll`.
4. Tag in `templates/chat/burn-tags.hbs`.
5. If it should change dice or auto-apply, implement that in `#buildRoll` / `#resolveClash`. If it is narrative-only, stop after the tag (Scale/Duration pattern).

### 16.4 Add a skill type

1. `CLASH.skillTypes` + lang.
2. Schema already uses `Object.keys(CLASH.skillTypes)` — new worlds accept it.
3. Teach the engine: `performAction` (stabilization), `#createAttackCard` (`isAttack`), combat (`initiative`), sheet icons in `main.hbs`.

### 16.5 Add a new actor field (e.g. fortune points)

1. Add a `foundry.data.fields.*` entry in `CharacterData` or `ClashActorBase`.
2. Show it in a template with `name="system.fortune.value"` (submitOnChange will save).
3. Methods on `ClashActor` if other code must spend/gain it.
4. Optional: expose on the header like burn pips.

### 16.6 Change how damage becomes injuries

Today the GM must click **Apply Injury**. To auto-apply, after computing `severity` in `#resolveClash` / `resolveGroup`, if `severity` and the current user can modify the target, call `target.addInjury` and set `applied: true` on the result flags. Keep the button as fallback for permission failures (same pattern as Treatment).

### 16.7 Fix “defense dialog didn’t open”

Check in order: Was a token targeted? Is the card `flags.card === "attack"`? Is the designated user the first non-GM owner or the active GM? Did that client have the Foundry window focused? Use **Roll Defense** as fallback. See §10.4.

### 16.8 Fix “Apply Injury does nothing”

Must be GM. `flags.applied` must be false. `targetUuid` must still resolve (`fromUuid`). Severity comes from result flags, not from re-reading the card HTML.

### 16.9 Fix “player can’t join Group CLASH”

They need an assigned character or a selected owned token. If they don’t own the chat message, the join is socketed to the GM — an active GM client **must** be connected.

### 16.10 Change initiative to once per combat

Remove `recalibrateInitiative()` from `nextRound` (keep it on `startCombat` if you still want a roll at the start).

---

## 17. Debugging guide

### 17.1 Tools

- Browser console in the Foundry window (F12): `game.actors.getName("The Warrior").system`
- `game.messages.contents.at(-1).flags["clash-system"]` — last chat card flags
- `canvas.tokens.controlled[0].actor` — selected token’s actor
- `game.user.targets` — current targets (opposed rolls need this)

### 17.2 Symptom → likely layer

| Symptom | Likely layer |
|---------|----------------|
| Field missing / wrong default | Data model schema |
| Button click no-ops | `data-action` not registered, or `data-clash-action` misspelled |
| Wrong string in UI | `lang/en.json` key mismatch (`clashLoc` / `localize`) |
| Layout broken | `clash.css` / missing `.active` on tab panel |
| Dice wrong | `#buildRoll` formula; check injuryPenalty and burns |
| Both sides didn’t roll together | Attack path evaluated early, or formula not stored on flags |
| Duplicate initiative | Something else also calling `rollAll` (only GM client should advance round) |
| Pack content stale | Forgot `npm run build:packs` or didn’t reload |
| Player update failed | Permission / socket; GM must be active |

### 17.3 Held vs evaluated rolls

Unopposed: `pkg.roll.evaluate()` then card includes `rolls: [pkg.roll]`.  
Opposed/group: store **formula string** on flags; evaluate later with `new Roll(flags.formula).evaluate()`. If you evaluate in `#createAttackCard`, you break simultaneous reveal.

### 17.4 Derived data pitfalls

`actor.system.injuryPenalty` is computed every prepare. Updating `system.injury.level` / `stabilized` is enough; do not persist `injuryPenalty`.

### 17.5 Wrong-generation APIs

This codebase already uses the V14-safe APIs. The standards are in `AGENTS.md` §2 and copyable patterns are in `docs/foundry-v14-api.md`. If a hook, dialog, or sheet API is not behaving, compare against those two before anything else.

---

## 18. What the code does not automate

Use this list when a “bug” is actually a missing feature, or when adding automation.

| Rule / expectation | Actual code |
|--------------------|-------------|
| Scale Burn hits extra targets | Tag only (`scale * 4` shown). GM picks extra tokens. |
| Reach changes range | Tag only. |
| Duration lasts N rounds | Tag only. No effect tracker. |
| Restoration requires a Power skill | Any actor with charges can Restore. |
| Shine auto-wins the current CLASH | Chat declaration + flag only. |
| Equipment Bonus / Protection / etc. | Flavor text; `use()` does not modify rolls or injuries. |
| Untrained success teaches Level 2 skill | Hint on the roll card only. |
| Breakthrough training options | Manual attribute/level/skill edits after a successful roll. |
| NPC Build Points enforced | Displayed; attributes/skills are not locked to the budget. |
| NPC Will die from Power Level | Derived `willDie` is not written onto `attributes.will`. |
| Loadout change only on rest | Equip toggle is always available (hint text is advisory). |
| Gambit only at 0 Burn Charges (Ch.1) | The roll dialog offers a Gambit whenever a Burn has a cost, whatever charges remain. |
| Each participant has one Shine, the GM included (Ch.1) | Only characters have a Shine toggle (`system.shine.used`). Nothing tracks the GM's or an NPC's Shine. |
| Mark Success only on “meaningful” CLASHes | Any card with a skill id can mark; table discipline is social. |

---

## 19. Coding conventions

- **System id string** is always `"clash-system"` (`SYS` in modules). Flags live at `flags["clash-system"]`.
- **Private methods** use `#name` (ClashRoller, ClashActor `#refreshItems`, sheet helpers).
- **No English in templates** — `{{clashLoc "CLASH...."}}`.
- **Clone** embedded arrays before `update`.
- **GM checks** in chat actions; don’t rely on CSS hiding.
- **Tie rerolls** always have `guard < 20`.
- **Evaluate rolls** with `await roll.evaluate()` (Foundry v13 async).
- After logic changes, reload the world. After pack JSON changes, compile packs then reload.
- Prefer extending `ClashActor` / `ClashRoller` over putting rules in templates.

**When adding a chat card:** template in `templates/chat/`, preload in `clash.mjs` `loadTemplates`, set `flags.card`, handle buttons in `chat.mjs`, style under the Chat cards section of `clash.css`.

**When adding a document type:** `system.json` `documentTypes`, a TypeDataModel, `CONFIG.*.dataModels`, a sheet class, `Actors/Items.registerSheet`, lang `TYPES.*`.

---

## 20. File index

### JavaScript

| File | Responsibility |
|------|----------------|
| `module/clash.mjs` | Init, CONFIG, sheets, Handlebars helpers, template preload |
| `module/config.mjs` | Rules constants and severity/die helpers |
| `module/chat.mjs` | Chat UI hooks, auto-defense, socket, button router |
| `module/data/actor-base.mjs` | Shared actor schema + injury/slot derived data |
| `module/data/character.mjs` | Shine field |
| `module/data/npc.mjs` | Power level + build-point derived data |
| `module/data/skill.mjs` | Skill schema + pool / isRollable |
| `module/data/equipment.mjs` | Equipment schema + uses derived data |
| `module/documents/actor.mjs` | Burn, injuries, rests, Shine, token defaults |
| `module/documents/item.mjs` | Equip limit, use, markSuccess, slot warning |
| `module/documents/combat.mjs` | Per-round initiative, PC-first ties, formula |
| `module/apps/actor-sheet.mjs` | Character/NPC ApplicationV2 sheets |
| `module/apps/item-sheet.mjs` | Skill/equipment ApplicationV2 sheets |
| `module/apps/clash-roller.mjs` | Dialogs, pools, opposed/group/treatment/breakthrough |
| `scripts/build-packs.mjs` | JSON → LevelDB packs |

### Manifest and content

| File | Responsibility |
|------|----------------|
| `system.json` | System id, compatibility, document types, packs, socket |
| `lang/en.json` | All localized strings |
| `styles/clash.css` | Sheet, dialog, and chat styling |
| `package.json` | `build:packs` script only |
| `packs-src/*.json` | Skills, items, starting characters, rules journal |

### Templates

| Path | Used by |
|------|---------|
| `templates/actor/*.hbs` | Character / NPC sheets |
| `templates/item/*.hbs` | Item sheets |
| `templates/dialog/roll-dialog.hbs` | ClashRoller.prompt |
| `templates/chat/*.hbs` | Chat cards and burn tags |

---

## Appendix A — Opposed CLASH sequence (clients)

```mermaid
sequenceDiagram
  actor Attacker
  participant Sheet
  participant Roller as ClashRoller
  participant Chat as ChatMessage
  participant Hooks as chat.mjs
  actor Defender

  Attacker->>Sheet: click skill (token targeted)
  Sheet->>Roller: performAction
  Roller->>Attacker: DialogV2 (pool + Burns)
  Attacker->>Roller: confirm
  Roller->>Roller: spendBurn, do not evaluate
  Roller->>Chat: attack card (formula on flags)
  Chat->>Hooks: createChatMessage
  Hooks->>Defender: rollDefense auto-opens
  Defender->>Roller: DialogV2 defense
  Defender->>Roller: confirm (spend defense Burns)
  Roller->>Roller: evaluate both formulas, reroll ties
  Roller->>Chat: result card (damage, severity)
  Note over Chat: GM clicks Apply Injury → actor.addInjury
```

## Appendix B — Injury math

```
damage     = max(0, winnerTotal - loserTotal)   // attacks only
severity   = 0 if damage ≤ 0 else min(6, ceil(damage / 4))
injury.level += severity   // single cumulative level
penalty    = injury.level
dead       = penalty ≥ 6
```

| Damage | Added severity | Die (at that level) | Label key |
|--------|----------------|---------------------|-----------|
| 1–4 | 1 | d4 | `CLASH.Injury.minor` |
| 5–8 | 2 | d6 | `CLASH.Injury.moderate` |
| 9–12 | 3 | d8 | `CLASH.Injury.serious` |
| 13–16 | 4 | d10 | `CLASH.Injury.severe` |
| 17–20 | 5 | d12 | `CLASH.Injury.critical` |
| 21+ | 6 | none | `CLASH.Injury.lethal` |

Applying damage sets `injury.stabilized` to `false`. Treatment sets it to `true` once for the whole level.

---

*End of white paper. When you change engine behavior, update this document in the same PR so the next maintainer (including you) is not debugging against stale prose.*
