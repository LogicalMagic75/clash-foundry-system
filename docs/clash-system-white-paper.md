# CLASH Foundry VTT System — Maintainer White Paper

**System:** CLASH — The Opposed-Roll RPG (`clash-system`)  
**Foundry:** ApplicationV2 / TypeDataModel APIs (V14; the target version is set in `AGENTS.md` §1)  
**Code version:** 1.1.0  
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

Formula construction lives in `RollDialog.#buildRoll` (`module/apps/roll-dialog.mjs`).

### 2.2 Opposed CLASHes

Every CLASH is opposed, so the roll dialog requires the player to name the opposition before the pool can be submitted:

1. Attacker configures a pool and chooses an **opposition**: a targeted token (preselected when one is targeted), **GM decides**, or **Environmental / task pool**. Targeting yourself is possible but is labelled as an unopposed roll.
2. Attacker confirms. **Burns are spent immediately.** Dice are **not** rolled yet. An empty opposition choice blocks the Roll button and is re-checked before any Burn is spent.
3. A pending **attack card** posts with the locked formula. A targeted card addresses the defender; a GM decides / Environmental card stays open for the GM.
4. For a targeted card, the designated defender's client opens the defense dialog automatically (manual **Roll Defense** remains as fallback).
5. Defender confirms. **Both pools evaluate in the same function**, ties reroll (guard of 20), then a **result card** posts.
6. If the initiator won against a defending actor, damage = `attackTotal - defenseTotal`, severity = `ceil(damage / 4)`, capped at 6 (Appendix A: Injury covers physical, mental, or social harm).
7. GM clicks **Apply Injury** on the result card when the encounter inflicts Injury.

For an **open** card (GM decides / Environmental) the GM resolves from the card instead: Environmental goes straight to the task-pool dialog, while GM decides offers a defending actor, an opposing task pool, or (explicitly) letting the roll stand unopposed. A defender chosen this way configures their defense pool before both sides roll; a task pool or unopposed roll is resolved by the GM alone.

Ties never stand. Lethal (severity 6) has **no Injury Die**.

### 2.3 Group CLASHes

The Lead checks **Lead a Group CLASH** in the roll dialog.

- Lead pool is locked (Burns paid) and held.
- Allies **Join as Support**: each contributes `1` die of **their own rating in the Lead’s attribute**.
- GM **Resolve**: either the targeted actor's defense dialog, or - when the card is untargeted or self-targeted - a GM-chosen opposition (defending actor or task pool).
- Support cutoff = `ceil(opposingDieSize / 2)`. Dice that meet it add their face value to the Lead total.
- If more than half of supports fail the cutoff, the result flags a **complication** (narrative; not automated further).
- Damage/severity is computed whenever the group beats a defending actor; the GM decides whether to click **Apply Injury**.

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
- **Scale** on a targeted attack with two or more defenders starts the public multi-target table (§2.10): the pool rolls once and every defender answers that total, capped at 4 targets per charge.
- **Reach and Duration** are recorded on chat cards for the table; they do not change range or persist rounds.
- **Gambit:** available only at **0 Burn Charges** (`canUseGambit` in `module/burns.mjs`); skips spending charges and records the GM-devised trade-off text on the card.
- **Restoration:** 2 charges per injury level healed, from the injured actor's Status tab. Requires an **Empower or Power skill** on the caster paying the Burn Charges (`hasRestorationPower`); the Restore dialog lets the user pick an Empowered caster (self or an Empowered ally) to pay the charges while healing and stabilizing the target.
- **Shine:** characters track `system.shine.used` (posts a chat declaration, or auto-passes inside `CalledClash`). The GM's once-per-session Shine is tracked in `module/gm-shine.mjs` (world setting `gmShineUsed`, Token controls button, and End of Session bar). Finalizing End of Session resets both GM Shine and all character Shines.

### 2.7 Advancement

Winning a meaningful CLASH can **Mark Success** on the skill used; a skill tracks one binary success per session. **Breakthrough** rolls that skill’s pool against an identical GM pool and spends the success mark; a win records the Breakthrough. The GM’s **End of Session** harness keeps at most one Breakthrough per character, marks it trainable, and clears every remaining success and Breakthrough mark. The GM then offers **Training**, where the player chooses one of the three printed advancements (raise attribute, raise level, learn a skill). Outside training and character creation, skill and attribute changes are sent to the GM for approval.

### 2.8 Equipment

Three equipped items max. Using an item decrements uses (if not passive) and posts a flavor card. Item **effect types are not mechanically applied** — Bonus, Protection, etc. are GM-interpreted from the description.

### 2.9 Secret CLASH

The Core Rules allow the GM to **roll both sides in secret** (Ch. 3, p. 11). `SecretClash` (`module/apps/secret-clash.mjs`) is a GM-only table tool for that moment:

- The GM picks the **Attribute** every tested character rolls, and defines the **opposition pool** (dice count, die size, flat modifier) plus an optional challenge label.
- The dialog lists the world's `character` actors with checkboxes; actors with a non-GM owner are pre-checked, and unowned characters are labelled.
- Each checked character rolls their chosen Attribute **untrained** (`1` die of that size), minus their **injury penalty**. The opposition rolls once.
- A character whose total **ties** the opposition rerolls their own pool (guard of 20). The opposition total stays fixed so every row compares against one result.
- Rows are sorted by total (descending, name breaks ties) and show rank, pool, total, margin and Pass/Fail. The card is whispered to GMs (`messageMode: "gm"`).

**This is a tool application, not a printed procedure.** The PDF states only that the GM may roll both sides secretly; it defines no attribute-vs-pool checklist, no per-character pass/fail table and no tie behaviour for this use. The book's general tie rule (reroll) is followed for consistency. Recorded as an extrapolation in `docs/clash-rules-reference.md` §5.

### 2.10 Multi-Target Defense

The **Scale** Burn is the printed multi-target procedure: “roll your pool once; each enemy rolls their Defense separately against your total” (Ch. 3, p. 11). `MultiTargetDefense` (`module/apps/multi-target-defense.mjs`) automates it on **one public card**:

- A player using Scale in the normal roll dialog sees the single-target opposition swap out for a checklist of targeted enemies. The Burn charges are paid, and the attacker pool is **held**, not rolled. The GM can also open the same card from Token controls (`game.clash.multiTargetDefense()`) and either hold a pool or enter an already-rolled total.
- Defenders lock in their pools: each owner picks any rollable skill (Defense-type skills sorted first) or an untrained Attribute from their row (the dialog auto-opens for their assigned character), and the chosen pool is stored on the card. No dice fall yet.
- The GM may **Resolve Now** with only the defenses locked in so far, so an absent player cannot deadlock the card.
- When the last defense is locked in (or the GM resolves early), the GM's client evaluates the attacker pool and every defense **together in one result message** (so Dice So Nice animates them at once), rerolls only a defender that ties the attacker total (guard of 20), and computes damage and severity per failed defender.
- Damage is `attacker total − defender total`; severity uses the normal bands. The GM applies injuries via per-row **Apply Injury** buttons or **Apply All Injuries** (so Protection items and non-injury encounters can be adjudicated first). Winning defenders who rolled a trained skill, and a Scale attacker who hit with a trained skill, get **Mark Success** buttons on the result card.

The roll-once / separate-defense resolution is printed. The checklist, locked-in pools and combined result are UI around it. The GM-run tool does **not** count Burn charges or enforce Scale's 4-targets-per-charge cap — the GM must check a legal set. The player Scale flow does enforce the cap, but no flow verifies that the charges were actually available beyond the normal Burn spend.

### 2.11 Called CLASH

The GM can **call** a CLASH from the Token controls: `CalledClash` (`module/apps/called-clash.mjs`) posts a public challenge card that one or more players answer.

- The GM setup dialog takes a challenge label, an opposition name, and the opposition pool (dice count, die size, flat modifier) or a fixed total already rolled at the table.
- The roster lists the world's `character` actors; player-owned characters are pre-checked. The GM can respond on an unowned character's behalf.
- Each responder's owner clicks **Respond** (or uses the auto-opened response dialog) and configures a normal skill pool (any rollable skill, or an untrained Attribute) through `ClashRoller.prompt`, so Upper Hand, situational modifiers, injury, Burns and Gambit all apply. When Shine is still legal for that responder, the response dialog also includes a **Declare Shine** button directly alongside Lock In Response.
- A responder may instead **Declare Shine** (Core Rules §2.9) from the dialog or card: it is automatic success, spends the actor's once-per-session Shine, and is limited to one player Shine per CLASH. The declaration is only offered after the GM's call and before any dice, and is blocked once another player has shone.
- When every row is ready, the GM's client evaluates the opposition **once** and every response pool together in one message. A responder who ties the opposition rerolls their own pool (guard of 20); the opposition total stays fixed so every row compares against the same result.
- The result card lists each responder's pool, total, margin and pass/fail, with a summary and per-row **Mark Success** buttons for responders who beat the challenge with a trained skill. No injury is applied automatically: a called CLASH may be an attack, a social contest or a hazard, so the GM narrates the consequence.
- The GM may **Resolve Now** with only the responses locked in so far, so an absent player cannot deadlock the card.

The opposition-rolls-once comparison is a table procedure around the printed pairwise CLASH (§2.1), not a printed rule; it matches `SecretClash`. The card, checklist and locked-in pools are UI. One Shine per CLASH follows the printed wording for players; the GM's own Shine is tracked separately via Token controls and End of Session (`module/gm-shine.mjs`, A5).

### 2.12 Character Creation Wizard

`CharacterWizard` (`module/apps/character-wizard.mjs`) is the optional guided creation flow from Ch.2. It opens from the character sheet header while the character is unfinished (finished means `system.creationComplete` is true **and** at least six skills exist); a GM can reopen it on a finished character. The rules logic lives in `module/creation.mjs` and is unit-tested:

- **Concept:** character name and the template sentence.
- **Attributes:** all d4, 6 points, one die step per point, starting cap d8.
- **Path:** mundane or Empowered. Empowered sets the gateway's name, Attribute and description; the Skills page then treats the gateway as skill one and offers only mundane or Power choices for the other five. Mundane offers mundane skills only.
- **Skills:** exactly six Level-2 skills, each in an Attribute slot with a short description of what it covers. An Empower skill grants a Power Attack (Adjacent) and a Power Attack (Distant) beyond the six (the Appendix D reading recorded as A3); the player can name and describe each granted attack, and they must also fit slots.
- **Review:** every validation error is shown before anything is written.

Finishing sets `system.creationComplete = true` and writes the attributes, concept and skill items. The wizard holds the actor's `creationMode` flag during the writes, so the GM-approval gate in `module/permissions.mjs` does not intercept a legitimate creation. A `createItem` hook also flags a character finished once it has six skills, even if the player never opened the wizard; the GM can reopen the wizard from the sheet header afterwards.

`NpcWizard` (`module/apps/npc-wizard.mjs`, rules in `module/npc-creation.mjs`) is the GM-only counterpart for NPCs, launched from the NPC sheet header. It follows Ch.7's Build Point procedure:

- **Power Level:** sets the NPC's fixed Will die and the Build Point budget.
- **Attributes:** all d4 except Will (fixed by Power Level, free); each Build Point raises one Attribute a die step.
- **Skills:** shared budget; a new skill at Level 2 costs 1 point and each Level above costs 1 more. No Skill Slot limit is enforced because the book sets none for NPCs (A19).
- **Review:** overspending, an invalid Will die, and incomplete skill rows are reported before writing.

Finishing replaces the NPC's Attribute dice and Skill list with the reviewed result (after a confirmation when they already exist), so removing a row in the wizard also removes that skill from the actor.

---

## 3. Technology stack

| Piece | Choice | Why it matters |
|-------|--------|----------------|
| Language | ES modules (`.mjs`) | No transpile; Foundry loads `esmodules` from `system.json` |
| Foundry APIs | V14 ApplicationV2, DialogV2, TypeDataModel | Do **not** use AppV1 `ActorSheet` / `FormApplication` |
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
│   └── apps/                ApplicationV2 sheets, dialogs and GM table tools
├── templates/               Handlebars: actor, item, chat, dialog, apps
├── styles/                  UI chrome, split by area (base, sheets, rolls, table tools, wizard)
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
| Change look | `styles/*.css` |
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

**Character only:** `system.shine.used` (boolean) and `system.creationComplete` (boolean; the Creation Wizard has been finished).

**NPC only:** `system.powerLevel` (`feeble`…`pinnacle`). Derived `buildPoints` and `willDie` are **display/budget helpers**. The sheet does **not** auto-set the Will attribute die from power level.

### 7.3 Skill schema

```
system.level        2–6
system.attribute    one of CLASH.attributes keys
system.type         attack | defense | initiative | stabilization | other
system.range        adjacent | distant
system.source       mundane | power | empower
system.success       boolean (succeeded this session)
system.breakthrough  boolean (Breakthrough achieved this session)
system.trainable     boolean (kept Breakthrough, awaiting training)
system.description   HTML
```

**Derived:** `isRollable` (`source !== "empower"`), `die` (from parent actor), `pool` (e.g. `"3d8"`). Empower skills are passive gateways; the sheet refuses to roll them.

**Migration:** `SkillData.migrateData` converts the legacy numeric `successes` counter into `success` (any positive count becomes `true`) and drops the old field.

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
| `stabilize` | Sets `injury.stabilized: true` |
| `restoreInjury(levels, { healer })` | Requires an Empower/Power skill on `healer` (defaults to `this`); spends 2×levels from `healer`, reduces target level, marks stabilized |
| `takeBreak` | Burn = max, refresh items, chat |
| `coreRest` | Break + injury progression, death warning in the rest card |
| `useShine` | Characters only; once until reset |
| `_preCreate` | PCs: linked token, sight on, friendly disposition |

`#refreshItems` (private) sets `usage.value = max` on equipment with `usage.type === "refresh"`. Charge-type items are **not** refilled.

### 8.2 `ClashItem` — `module/documents/item.mjs`

| Method | Behavior |
|--------|----------|
| `_preCreate` | Default icons; **soft** slot warning if the parent actor is over slots; GM approval for skill creation |
| `_preUpdate` / `_preDelete` | GM approval for gated skill changes (see §9.7) |
| `toggleEquipped` | Enforces `CLASH.maxEquipped` |
| `use` | Decrement uses (non-passive), post item card |
| `markSuccess(marked)` | Skills only; sets the binary session-success mark |

Slot overflow is a warning, not a hard block — a character can exceed slots.

### 8.3 Combat classes

See [§12](#12-combat-and-initiative).

---

## 9. The roll engine

**Files:** `module/apps/clash-roller.mjs` (action dispatch and the public API), `module/apps/roll-dialog.mjs` (pool configuration), `module/apps/opposed-clash.mjs` (opposed resolution) and `module/apps/group-clash.mjs` (Group CLASH).  
**Classes:** `ClashRoller`, `RollDialog`, `OpposedClash` and `GroupClash` — all static methods.

### 9.1 Entry points

| Caller | Method |
|--------|--------|
| Sheet skill / untrained click | `ClashRoller.performAction(actor, { skill, attribute })` |
| Chat "Roll Defense" / auto-defense | `ClashRoller.rollDefense(message)` |
| Chat "Set Opposition" / "Set Task Pool" | `ClashRoller.resolveOpposition(message)` |
| Chat "Join as Support" | `ClashRoller.joinGroup(message)` |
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
- `defenseOnly` - with `isDefense`, list only `defense`-type skills
- `allowGroup` - show "Lead a Group CLASH" (only `performAction` sets this)
- `selectTarget` - show the required **Opposition** selector (only `performAction` sets this). Options are every targeted token (`target:<actor.uuid>`), **GM decides** (`gm`) and **Environmental / task pool** (`environmental`); the first targeted token is preselected.

Live preview (`#activateDialogListeners`) updates pool string, Burn cost and the opposition hint on `input`/`change`. The Gambit row appears only when `cost > 0` and remaining Burn Charges are `0` (`canUseGambit`); the trade-off row appears when Gambit is checked. Cost over available charges adds CSS class `over-budget` unless Gambit is on (and shows the 0-charge hint when charges remain). With `selectTarget`, a capture-phase click guard on the Roll button keeps the dialog open while the opposition is empty.

`#buildRoll` then:

1. Resolves the opposition choice (returns `null` before spending anything if it is missing).
2. Resolves skill/attribute from form (defense can switch skill).
3. Computes Burn cost; `spendBurn` unless Gambit.
4. Builds formula: `{diceCount}{die} ± flat`.
5. Returns a **package** with an **unevaluated** `Roll`. Opposed and group flows hold that formula until everyone is ready.

Package shape:

```js
{
  actor, skill, attribute, formula, roll,
  burns: { potency, scale, reach, duration, gambit, tradeoff },
  burnCost, upperHand, situational, penalty,
  untrained, groupLead,
  opposition // { kind: "target", actor, token, tokenName, isSelf }
              // | { kind: "gm" } | { kind: "environmental" } | null
}
```

### 9.3 `performAction` dispatch

```mermaid
flowchart TD
  A[prompt dialog - required opposition] --> B{cancelled or no opposition?}
  B -->|yes| Z[return]
  B -->|no| C{groupLead?}
  C -->|yes| G[create Group card - target or open opposition]
  C -->|no| D{target + stabilization + needsStabilization?}
  D -->|yes| T[resolve Treatment now]
  D -->|no| E{target exists and is not self?}
  E -->|yes| AT[create Attack card - dice held]
  E -->|no| F{target is self?}
  F -->|yes| R[evaluate roll + plain roll card - labelled unopposed]
  F -->|no| O[create open Attack card - dice held for the GM]
```

Opposition comes from the dialog, not from `game.user.targets` directly: targeted tokens are offered as options (the first is preselected), and the player can instead choose **GM decides** or **Environmental / task pool**. A token must be targeted before it can appear, and there is no silent unopposed fallback - the only unopposed paths are an explicit self-target or a GM allowing the roll.

### 9.4 Opposed resolution (`#resolveClash`)

1. Rebuild attacker roll from `flags.formula` (the original `Roll` object was never stored — only the formula string).
2. Evaluate defense package roll.
3. While totals equal and `guard < 20`, reroll both formulas; collect `rerolls[]`.
4. Damage and severity are computed whenever the initiator beats a defending actor; the GM decides whether to click **Apply Injury** (covering physical, mental, or social harm).
5. Post result card with `flags.resolves = attackMessage.id`.
6. If this user can update the attack message, set `resolved: true`.

`#resolveClash` accepts an optional `{ defender }` for a defender the GM picked on an open card; the display name then comes from that actor instead of the card.

`flags.formula` is validated with `isPoolFormula()` before it is evaluated (and again inside `evaluatePool()`): a card with a malformed pool is refused with a warning instead of being handed to the Roll parser. This is a safety check, not an integrity boundary - the table trusts the players not to falsify their cards.

**Open opposition:** `resolveOpposition(message)` (GM only) handles the card's **Set Opposition / Set Task Pool** button. Environmental cards call `#promptTaskPool`. GM-decides cards call `#promptOppositionChoice` (`templates/dialog/opposition-dialog.hbs`) to pick a defending actor, an opposing task pool, or to let the roll stand unopposed. `#resolveTaskClash` runs the same simultaneous/reroll loop against a task formula (no damage; only the attacker can mark success), and `#resolveUnopposed` posts the held roll with a "GM allowed an unopposed roll" note. Both mark the original card resolved.

**Permission note:** the result message is created by the **defender's** client (speaker = defender). The attacker's pending card is updated only if that user owns it; otherwise the card stays visually pending until `renderChatMessageHTML` sees a result via `findResult` and disables the button.

### 9.5 Group resolution (`resolveGroup`)

GM-only. Opposition is a full defense `prompt` on the target, or - for an untargeted/self-targeted card - the GM's choice from `#promptOppositionChoice` (defending actor or task pool; unopposed is not offered) or `#promptTaskPool` for Environmental cards. Then a `do/while` rerolls the **entire** clash on ties (lead + every support + opposition).

Support actor is `game.user.character ?? controlled token`. Lead cannot join. Duplicate UUIDs rejected.

### 9.6 Treatment (`#resolveTreatment`)

Evaluates healer pool vs `1{injuryDie}` for the target's injury level. On success, stabilizes immediately if the healer can modify the target; otherwise the treatment card shows **Apply Stabilization** (GM).

### 9.7 Breakthrough and End of Session

Requires a marked success (`system.success`). Identical pools; ties reroll. The attempt clears the success mark whether it wins or loses; a win sets `system.breakthrough` on the skill. It does not raise attributes or levels.

**File:** `module/apps/end-of-session.mjs`; pure planning helpers in `module/advancement.mjs`.

| Caller | Method |
|--------|--------|
| Token controls → End of Session (GM only) | `EndOfSession.open()` |
| Macro / console | `game.clash.endOfSession()` or `game.clash.EndOfSession.open()` |
| Sheet Breakthrough button | `ClashRoller.breakthrough(actor, skill)` |

The harness lists every `character` actor and their skills as a session overview, plus the GM Shine status bar (`GmShine`) and each character's spent-Shine badge. Players attempt Breakthroughs themselves from their character sheet's Advancement tab (the sheet button, which rolls the player's pool against the matching GM pool). The GM can toggle a success, see which skills are awaiting a roll or have achieved a Breakthrough, and keep one achieved Breakthrough per character. The window refreshes when a skill's `success`, `breakthrough`, or `trainable` flag changes, or when character/GM Shine changes. **Apply & Reset Session** validates that no character with several Breakthroughs is left without a choice, sets `trainable` on the kept skill, clears `success` / `breakthrough` on every skill, and resets Shine for the GM and all player characters. Existing `trainable` marks survive until the GM presses **Mark trained** (or unchecks the field on the item sheet).

**Training (`module/apps/training.mjs`):** the trainable list's **Offer training** button whispers a `training` card to the skill's owners and the GMs. The owner clicks **Begin Training** and chooses exactly one legal option in `templates/dialog/training-dialog.hbs`:

- **Attribute:** one die step up (hidden at `d20`), which can add Skill Slots;
- **Level:** +1 level to the Breakthrough skill (hidden at 6);
- **New Skill:** a level-2 skill of the same Attribute with a chosen name, type, range and source (hidden when the slots are full).

Applying the choice updates the documents with `{ clashAuthorized: true }`, clears `trainable`, and posts a public summary. The GM controls *when* training is offered; the player makes the choice.

**Permission requests (`module/permissions.mjs`):** a non-GM's change to a skill's `name`, `level`, `attribute`, `type`, `range`, `source` or `trainable` (on create, update, or delete), or to an attribute die, is cancelled in `_preCreate` / `_preUpdate` / `_preDelete` and whispered to the GM as a `skill-request` card. The GM **Approves** (the sanitized change is re-applied with `{ clashAuthorized: true }`) or **Denies** it. Advancement marks (`success`, `breakthrough`) and descriptive fields (description, image) are not gated. A character in **creation mode** (`actor.getFlag("clash-system", "creationMode")`, toggled by the GM on the Advancement tab) is exempt, as is any change carrying `{ clashAuthorized: true }`. Because drag/drop, inline sheet edits and the item sheet all pass through the document lifecycles, they are all covered. This is table etiquette, not a security boundary: `clashAuthorized` and the creation-mode flag are client-settable.

### 9.8 Secret CLASH (`SecretClash`)

**File:** `module/apps/secret-clash.mjs` — separate from `ClashRoller` because it is a GM table tool, not a player roll flow.

| Caller | Method |
|--------|--------|
| Token controls → Secret CLASH (GM only) | `SecretClash.open()` |
| Macro / console | `game.clash.secretClash()` or `game.clash.SecretClash.open()` |
| Direct API | `SecretClash.run({ actorUuids, attribute, count, die, modifier, label })` |

`open()` builds the roster from `game.actors` (type `character`), renders `templates/dialog/secret-clash-dialog.hbs` in `DialogV2.wait`, and live-previews each character's pool as the attribute changes. Checked values arrive as a repeated `actors` field and are normalised to an array.

`run()` evaluates one opposition `Roll`, then one roll per actor; a tie rerolls **only that actor** while the opposition total stays fixed. `buildSecretClashRows()` (exported, unit-tested) computes margin, `passed` (`total > opposition`), sorting and rank. The card is created with `rolls: [...]` and `messageMode: "gm"`.

### 9.9 Multi-Target Defense (`MultiTargetDefense`)

**File:** `module/apps/multi-target-defense.mjs` — separate from `ClashRoller` because it is a public, multi-client table flow rather than a single opposed pair.

| Caller | Method |
|--------|--------|
| Token controls → Multi-Target Defense (GM only) | `MultiTargetDefense.open()` |
| Macro / console | `game.clash.multiTargetDefense()` or `game.clash.MultiTargetDefense.open()` |
| Direct API | `MultiTargetDefense.start({ actorUuids, label, attackerName, total, count, die, modifier })` |
| Player Scale attack | `ClashRoller#startScaleAttack()` passes `attacker`, the held `attackerFormula` and the paid `burns` |

`open()` builds the defender roster from `game.actors` (`character` and `npc`), renders `templates/dialog/multi-target-defense-dialog.hbs` in `DialogV2.wait`, and live-previews the attacker pool. A blank fixed total holds the pool; a supplied total is reused as-is.

`start()` posts a public `multi-defense` card with the held `attackerFormula` (or a known `attackerTotal`) and one `defenders[]` row per checked actor. It is GM-only unless it receives an `attacker` actor owned by the current user.

`chooseDefense()` prompts the row's owner through `ClashRoller.prompt({ isDefense: true })` (sorting Defense skills first while keeping all rollable skills available) and stores the chosen `formula`, `skillName` and `attribute` on the row. The GM updates the card directly; a player's choice is relayed over the system socket (`multiDefenseChoice`) because they cannot update someone else's message. `applyChoice()` serialises those updates per card.

When every row has a formula (or when the GM clicks **Resolve Now** via `resolveEarly`), the GM's client calls `#resolveAll()`: it evaluates the attacker pool and every defense in one batch, rerolls a defender that ties the attacker total, and builds the result rows with `buildDefenseRows()`. One result message carries all the rolls for a simultaneous Dice So Nice animation, with GM-only per-row **Apply Injury** (`applyRow`) and **Apply All Injuries** (`applyAll`) buttons, plus **Mark Success** for winning trained defenders and (when a Scale attack lands with a trained skill) the attacker. `buildDefenseRows()`, `defenseOutcome()`, `scaleTargetCap()`, `selectScaleTargets()` and `isPoolFormula()` are exported and unit-tested.

### 9.10 Called CLASH (`CalledClash`)

**File:** `module/apps/called-clash.mjs` — separate from `ClashRoller` because it is a GM-called, multi-client challenge rather than a single opposed pair.

| Caller | Method |
|--------|--------|
| Token controls → Call a CLASH (GM only) | `CalledClash.open()` |
| Macro / console | `game.clash.calledClash()` or `game.clash.CalledClash.open()` |
| Direct API | `CalledClash.start({ actorUuids, label, oppositionName, total, count, die, modifier })` |

`open()` builds the responder roster from `game.actors` (type `character`), renders `templates/dialog/called-clash-dialog.hbs` in `DialogV2.wait`, and live-previews the opposition pool. A blank fixed total holds the pool; a supplied total is reused as-is.

`start()` posts a public `called-clash` card with the held `oppositionFormula` (or a known `oppositionTotal`) and one `responders[]` row per checked actor.

`respond()` prompts the row's owner through `ClashRoller.prompt({ isDefense: true, pickerLabel: "CLASH.Called.SkillPicker" })`, which lists every rollable skill plus untrained Attributes, and stores the chosen `formula`, `skillName` and `attribute`. `declareShine()` confirms the declaration, then spends the actor's Shine through `ClashActor#useShine()`. The GM updates the card directly; a player's response or Shine is relayed over the system socket (`calledClashResponse`, `calledClashShine`) because they cannot update someone else's message. `applyResponse()` and `applyShine()` serialise those updates per card.

When every row has a formula or a Shine, `#resolveAll()` evaluates the opposition once and every response pool in one batch, rerolls a responder that ties the opposition, and builds the result rows with `buildCalledClashRows()`. One result message carries all the rolls for a simultaneous Dice So Nice animation. The GM's **Resolve Now** button resolves with the ready rows only. `buildCalledClashRows()`, `calledClashOutcome()` and `canDeclareShine()` are exported and unit-tested.

### 9.11 Dice integration (Dice So Nice)

An opposed CLASH evaluates both pools on one client (the defender's or the GM's), so Dice So Nice would otherwise color every die with that client's user appearance. `module/dice-appearance.mjs` is the single owner of the integration:

- `attributeRoll(roll, actor, user?)` stamps a pool with its actor identity (`roll.data.actorId`, `roll.options.dsnActorId`) and, when Dice So Nice is active, each Die term's `options.appearance` with the owning player's appearance. A pool with no actor of its own - a GM-defined task pool for a GM-decides or Environmental opposition - passes the active GM as `user`, so its dice use the GM's appearance instead of the initiating player's.
- `flattenAppearance(map, denomination)` converts DSN's per-user map (`{global, d8}`) into the flat fields a Die term accepts (`colorset`, `foreground`, `background`, `system`, `systemSettings`, ...), because `getAppearanceForDice` reads flat fields, not the map.
- `diceOwner(actor)` mirrors DSN's owner resolution: the user assigned the actor as their character, then a single non-GM owner, then the active GM for actors with no player owner.
- `flattenAppearance` and `diceOwner` are pure enough to be unit-tested (`tests/dice-appearance.test.mjs`).

Every rolling subsystem calls it: `ClashRoller` dialog pools and opposed/task/group/treatment/breakthrough/GM-allowed unopposed resolution (`#evaluateRoll`), `SecretClash` per-character rolls, `MultiTargetDefense`'s combined attacker/defense resolution, `CalledClash`'s opposition and response rolls, and combat initiative through `ClashCombatant#getInitiativeRoll`. This is cosmetic and guarded - if Dice So Nice is absent or changes its API, rolls are unchanged.

`registerDiceSoNiceHooks()` keeps player dice effect-free while leaving appearance editable:

- Dice So Nice stores per-client configuration in **user flags**, not in `game.settings`: `dice-so-nice.settings` (sounds, volume, display preferences), `dice-so-nice.sfxList` (result animations and sound triggers), and `dice-so-nice.appearance` (colors, textures, fonts).
- `mutePlayerDice(user)` writes `sounds: false` and `soundsVolume: 0` into the settings flag and unsets `sfxList`. It never writes `appearance`, so each player keeps their own colors, textures, and fonts. It runs on `diceSoNiceReady`, on `updateUser` for the current player, and whenever the config renders.
- `hideSpecialEffectsTab(element)` removes the `dsn-main` group's `sfx` tab and panel on `renderDiceConfig`, so players can still use Appearance and Preferences but cannot add new effects mid-session.
- Interactive throws and ghost dice are world settings the GM chooses in Dice So Nice's own settings menu: `allowInteractivity` ("Interactive throws") and `showGhostDice` ("Show Ghost dice for hidden rolls"). The system does not change world settings.

### 9.12 High-Stakes Spotlight (`HighStakes`)

**File:** `module/high-stakes.mjs` — presentation only; it changes no roll, Burn, Shine, or Injury rule.

| Caller | Method |
|--------|--------|
| Token controls → High-Stakes Spotlight (GM only) | toggle tool in `getSceneControlButtons` |
| Macro / console | `game.clash.highStakes.toggle()`, `.set(on)`, `.active` |

The world setting `highStakesActive` is the persistent state. A `system.clash-system` socket event (`{type: "highStakes", active, senderId}`) applies it to every connected client immediately, and `ready` re-applies it for reloads and late joiners. `HighStakes.apply(on, {sound})` toggles the `clash-high-stakes` body class, adds or removes `#clash-high-stakes-overlay` (vignette plus broadcast wordmark), and plays the optional `highStakesSound` cue.

A `preCreateChatMessage` hook enforces the broadcast: while the spotlight is on, combat and roll CLASH cards (`SPOTLIGHT_CARDS`: `roll`, `attack`, `result`, `group`, `group-result`, `treatment`, `multi-defense`, `multi-defense-result`, `called-clash`, `called-clash-result`) get `whisper: []`, `blind: false`, and `flags["clash-system"].highStakes = true`. Private and administrative cards (`secret`, `training`, `skill-request`) as well as `initiative` summaries are left untouched. `renderChatMessageHTML` reads the `highStakes` flag to keep the Critical Stakes theme and banner on the card permanently.

---

## 10. Chat cards, flags, and sockets

**File:** `module/chat.mjs`  
**Hook:** `renderChatMessageHTML` (V14 HTML element, not jQuery `renderChatMessage`).

### 10.1 Card types (`flags["clash-system"].card`)

| `card` | Template | Role |
|--------|----------|------|
| `roll` | `roll-card.hbs` | Unopposed skill / untrained (self-target or GM-allowed) |
| `attack` | `attack-card.hbs` | Pending opposed CLASH (held pool); open GM-decides / Environmental cards too |
| `result` | `result-card.hbs` | Opposed outcome |
| `group` | `group-card.hbs` | Pending group CLASH |
| `group-result` | `group-result-card.hbs` | Group outcome |
| `treatment` | `treatment-card.hbs` | Treatment outcome |
| `secret` | `secret-clash-card.hbs` | GM-whispered Secret CLASH table |
| `multi-defense` | `multi-target-defense-card.hbs` | Pending public multi-target card (defenses lock in here) |
| `multi-defense-result` | `multi-target-defense-result.hbs` | Combined result: every pool, damage, severity, applied injuries |
| `called-clash` | `called-clash-card.hbs` | Pending public GM-called CLASH (players lock in responses or Shine) |
| `called-clash-result` | `called-clash-result.hbs` | Combined result: one opposition roll, every response, margins |

Inline HTML (not templates): death, rest, restoration, shine, item use, breakthrough.

### 10.2 Flag fields (typical)

**Attack**

```
card, resolved, attackerUuid, targetUuid, targetName, oppositionKind,
skillId, skillName, isAttack, formula, burns,
attribute, untrained, penalty, situational, upperHand, burnCost
```

`targetUuid` is `null` on an open card; `oppositionKind` is `target`, `gm`, or `environmental`.

**Result**

```
card, resolves, applied, attackerUuid, targetUuid,
attackerWins, damage, severity, skillName,
successActorUuid, successSkillId
```

**Group** - lead identity, attribute, formula, burns, optional target, `oppositionKind` (for untargeted cards), `supporters: [{ uuid, name, img, die }]`.

**Secret** — `attribute`, `oppositionFormula`, `oppositionTotal`, and `actors: [{ uuid, total, passed, rerolls }]`. The card carries the evaluated `Roll`s and is whispered to GMs, so no button is needed and `module/chat.mjs` does not special-case it.

**Multi-target defense** — the pending card stores `attackerUuid`, `attackerName`, `attackerImg`, `attackerFormula`, `attackerTotal` (or `null` while held), `held`, `burns`, `label`, `resolved`, and `defenders: [{ uuid, name, img, formula, skillName, attribute, total, rerolls, passed }]`. Only `formula`/`skillName`/`attribute` are set before resolution. The `multi-defense-result` stores `resolves`, `appliedRows` (row indices) and a per-row `rows` summary.

**Called CLASH** — the pending card stores `label`, `oppositionName`, `oppositionFormula`, `oppositionTotal` (or `null` while held), `held`, `shineBy` (the one player who declared Shine), `resolved`, and `responders: [{ uuid, name, img, formula, skillName, attribute, shine, total, passed }]`. Only `formula`/`skillName`/`attribute` or `shine` are set before resolution. The `called-clash-result` stores `resolves`, `oppositionTotal`, and a per-row `rows` summary.

Buttons use `data-clash-action="..."`. GM-only buttons also have `data-gm-only` and are **removed from the DOM** for non-GMs on render. Multi-target row buttons are additionally removed when the viewer does not own that defender.

### 10.3 Actions in `onChatAction`

| Action | Who | Effect |
|--------|-----|--------|
| `roll-defense` | Defender owner | `ClashRoller.rollDefense` |
| `resolve-opposition` | GM | `ClashRoller.resolveOpposition` (open GM-decides / Environmental card) |
| `join-group` | Support owner | `joinGroup` |
| `resolve-group` | GM | `resolveGroup` |
| `apply-injury` | GM | `target.addInjury(severity)` then `flags.applied` |
| `stabilize` | GM | `target.stabilize()` then `flags.applied` |
| `choose-multi-defense` | Defender owner | `MultiTargetDefense.chooseDefense(message, actorUuid)` locks in that row's pool |
| `respond-called-clash` | Responder owner | `CalledClash.respond(message, actorUuid)` locks in that row's skill pool |
| `shine-called-clash` | Responder owner | `CalledClash.declareShine(message, actorUuid)` spends Shine, one per CLASH |
| `resolve-called-clash` | GM | `CalledClash.resolveEarly(message)` resolves the ready rows only |
| `mark-success` | Skill owner | `skill.markSuccess(1)` then `successMarked` if they can update the message |

Consumed buttons are disabled on later renders (`resolved` / existing result / `applied` / `successMarked`).

### 10.4 Auto-defense (`createChatMessage`)

When an unresolved `attack` card is created:

1. Load defender from `targetUuid`. Open cards (GM decides / Environmental) have no `targetUuid` and never auto-open a defense - the GM resolves them from the card.
2. Active owners of that actor, non-GM first (sorted by user id), else `game.users.activeGM`.
3. **Only that one client** calls `ClashRoller.rollDefense`.

If the designated user cancels, anyone with the Roll Defense button (owner) can retry.

A newly posted `multi-defense` card auto-opens the defense picker only for the non-GM user's **assigned character** (`game.user.character`) if that actor has not locked in a defense. Every other defender uses their row button, and the GM can choose any pending row because the GM owns all actors. The last locked-in defense triggers the combined roll and automatic injury application.

A newly posted `called-clash` card likewise auto-opens the response dialog only for the non-GM user's assigned character when that character has neither a locked pool nor a Shine. Other responders use their row buttons, and the GM can answer for any row.

### 10.5 Socket (`system.clash-system`)

`system.json` has `"socket": true`. Payload:

```js
{ type: "groupJoin", messageId, actorUuid, userId }
{ type: "multiDefenseChoice", messageId, actorUuid, userId, formula, skillName, attribute }
{ type: "calledClashResponse", messageId, actorUuid, userId, formula, skillName, attribute }
{ type: "calledClashShine", messageId, actorUuid, userId }
{ type: "trainingComplete", messageId, actorUuid, userId }
```

Only `game.users.activeGM` applies them, and only if that user owns the actor. The multi-target and called-CLASH formulas are checked by `isPoolFormula()` before they are stored. This exists because players often cannot `update` another user’s chat message.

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
| `markSuccess` | Toggles the skill's binary session-success mark |
| `breakthrough` | `ClashRoller.breakthrough` |
| `toggleCreationMode` | GM-only character-creation exemption for skill editing |

**Injury in the form:** `system.injury.level` and `system.injury.stabilized` submit directly with the sheet.

**Inline item edits:** `[data-item-property="system.level"]` on the Main tab updates the embedded item directly (`#onItemPropertyChange`) — those selects are **not** part of the actor form schema.

**Drag/drop:** skills and equipment from the sidebar/compendium onto the sheet become embedded copies. Same-actor drops are ignored. Dropping a Skill from an Actor sheet onto the hotbar creates a macro that rolls it (`module/hotbar.mjs`) instead of Foundry's default sheet-toggle macro.

### 11.3 Actor templates

| Template | Content |
|----------|---------|
| `header.hbs` | Portrait, name, concept / NPC power level, burn pips, Shine, penalty, rest buttons, death banner |
| `nav.hbs` | Tab strip |
| `main.hbs` | Six attribute blocks: die buttons, slot count, skill rows |
| `status.hbs` | Single injury level + reference table from `config.injuries` |
| `gear.hbs` | Equipped (max 3) vs inventory |
| `advancement.hbs` | Binary success toggle, Breakthrough / trainable badges, training reminder, notes |
| `bio.hbs` | Concept display + biography editor |

Item templates: `skill-sheet.hbs`, `equipment-sheet.hbs`. Chat templates listed in §10. Dialog: `roll-dialog.hbs`, `training-dialog.hbs`. App windows: `end-of-session.hbs`. Partial: `burn-tags.hbs`.

Handlebars helpers (registered in `clash.mjs`): `clashEq`, `clashMul`, `clashLoc`.

### 11.4 Adding a sheet control

1. Put `data-action="myAction"` on an element in the `.hbs`.
2. Add `myAction: ClashCharacterSheet.#onMyAction` to `DEFAULT_OPTIONS.actions`.
3. Implement `static async #onMyAction(event, target) { ... }`.
4. Add a `CLASH.*` string in `lang/en.json` and use `{{clashLoc "CLASH...."}}`.
5. Style in the matching `styles/*.css` file under the section comment.

---

## 12. Combat and initiative

**Files:** `module/documents/combat.mjs` (document classes), `module/initiative-flow.mjs` (cross-client orchestration and hooks), `module/initiative.mjs` (pure rules helpers), `module/apps/initiative-groups.mjs` (GM grouping dialog).

Initiative is rolled at the start of every round (Core Rules §6.2). Because every participant rolls each round, the round opens with **no active turn** (`turn: null`) until the last score is in.

**Round flow**

1. `combatStart` / `combatRound` (direction `+1`): the `openWithNoTurn` hook sets `updateData.turn = null` when any active player-owned combatant will roll for itself. The update lands on every client.
2. `updateCombat` (round advanced): every client marks the combat as awaiting initiative. Only the active GM's client runs `startInitiative()`, which clears every group's and combatant's score and rolls:
   - each `CombatantGroup` once, using its roller's pool (`group.flags["clash-system"].roller`, falling back to `pickGroupRoller`, the highest average pool);
   - every undefeated, ungrouped combatant that is **not** owned by an active player (NPCs, or everyone when the world setting is off).
   The GM's batch is a single `combat.update({combatants, groups})`; its dice are kept in `ClashInitiative.#batchRolls` for the summary card.
3. `updateCombat` on each player client: when the batch clears scores (`changed.combatants` contains `initiative: null`), `ClashInitiative.promptOwned()` prompts the player for each combatant they own that still owes a roll — through `ClashRoller.prompt` filtered to Initiative-type skills (untrained = raw Deftness), or straight away with the client setting `initiativeAutoRoll`. Each roll is written with `combat.rollInitiative([id], {formula, updateTurn: false})`, which Foundry permits for the combatant's owner. Players wait for the GM's batch (`#whenUpdated`, 4 s timeout) before prompting, so they are asked once with the round's scores cleared.
4. Completion: every client derives "complete" from the document (no undefeated combatant without a score). The transition is tracked per client in `ClashInitiative`; on completion each client shows a notification and the tracker banner ("Initiative complete — {name} acts first") for 8 s. The GM's client also sets `turn: 0` and posts the `initiative` chat card with the turn order and the GM's rolled pools.

**Grouping.** `setInitiativeGroup` / `disbandInitiativeGroup` use V14's native `CombatantGroup` (`combat.groups`); members inherit `group.initiative` via `Combatant#_prepareGroup`. Grouping is a GM convenience for swarms and minor characters, not a printed rule. Grouping or disbanding mid-round rolls the affected side immediately; changing a group's roller re-rolls the group. Context-menu entries are added to the tracker via `getCombatantContextOptions` / `getCombatContextOptions`.

**Tracker and controls**

- `renderCombatTracker` calls `ClashInitiative.decorateTracker`: inserts `.clash-initiative-banner` (waiting / your-turn / complete) before the tracker part, marks pending rows `.clash-initiative-pending`, grouped rows `.clash-initiative-grouped`, and adds a `.clash-group-badge`.
- `ClashCombat#rollNPC` → `rollAutomatic()`, `#rollAll` → `rollAutomatic({all:true})`; `#nextTurn` while awaiting initiative rolls for everyone rather than skipping combatants; `#resetAll` re-opens the round (turn `null` while players are awaited, then `startInitiative`).
- `createCombatant` / `updateCombatant` (revived or cleared) and `ready` re-roll or re-prompt as needed so late joiners and reconnecting clients get a score.
- `_onUpdate` adds `combatants: []` to groups-only updates so core re-sorts the turn order when a group's shared score changes.

**Settings**

| Setting | Scope | Default | Meaning |
|---------|-------|---------|---------|
| `clash-system.initiativePlayerRolls` | world | `true` | Players are prompted on their own clients; off = GM's client rolls everyone at once. |
| `clash-system.initiativeAutoRoll` | client | `false` | Skip the prompt and roll the default pool immediately. |

**Sorting.** `_sortCombatants` → `compareInitiative`: higher initiative first; ties place player characters (and player-owned groups) before NPCs and NPC groups, keep group members consecutive within each side (groups first, by group name/id), then by player ownership and name.

**Formula.** `ClashCombatant._getInitiativeFormula()` → `initiativeFormula(initiativePool(actor))`:

```
initiative skill exists:  {level}{attributeDie}   (attribute = skill.system.attribute)
else:                     1{deftnessDie}
then:                     - injuryPenalty   (if > 0)
```

`ClashCombatant#rollInitiative(formula)` delegates to `combat.rollInitiative([id])` so a grouped member re-rolls its whole group. `CONFIG.Combat.initiative.formula` is a dummy `"1d4"`; the real formula always comes from the combatant class. `module/initiative.mjs` holds the pure helpers (`hasInitiative`, `needsInitiative`, `pendingInitiative`, `compareInitiative`, `groupOf`, `initiativePool`, `initiativeFormula`, `expectedInitiative`, `pickGroupRoller`, `buildInitiativeRows`) so the rules are unit-tested without Foundry; `tests/initiative-flow.test.mjs` simulates a GM and player client against the real modules.

---

## 13. Localization and styles

### 13.1 `lang/en.json`

All UI text lives here under `CLASH.*` plus Foundry `TYPES.Actor/Item` labels. Templates use `{{clashLoc "CLASH.Roll.Title"}}`. Code uses `game.i18n.localize` / `format`.

When adding a feature, add the strings **before** wiring the UI so you never ship English literals.

`config.mjs` values that look like `"CLASH.Attribute.force"` are keys, not labels.

### 13.2 `styles/*.css`

CSS variables on `:root` (`--clash-accent`, `--clash-gold`, backgrounds, success/failure) live in `styles/base.css`. The manifest loads the files in this order, which preserves the original cascade:

- `styles/base.css` — variables, sheet shell, header, tabs
- `styles/sheets.css` — main/status/gear/advancement/bio tabs, End of Session, training, item sheets
- `styles/rolls.css` — roll dialog, chat cards
- `styles/table-tools.css` — Secret CLASH, combat tracker, High-Stakes Spotlight
- `styles/wizard.css` — character creation wizard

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
game.clash.CalledClash    // GM-called public CLASH with player responses
game.clash.SecretClash    // GM Secret CLASH tool
game.clash.MultiTargetDefense // public Scale-of-defense table
game.clash.ClashInitiative    // per-round initiative orchestration (tracker banner, prompts, grouping hooks)
game.clash.InitiativeGroups   // GM initiative group dialog
game.clash.EndOfSession       // GM End of Session harness
game.clash.CharacterWizard    // optional guided character creation
game.clash.NpcWizard          // GM-only guided NPC creation
game.clash.Training           // Breakthrough training offer and dialog
game.clash.highStakes         // GM High-Stakes Spotlight: .active, .set(on), .toggle()
game.clash.GmShine            // GM Shine tracker class
game.clash.gmShine            // GM Shine: .used, .use(), .reset(), .prompt()
CONFIG.CLASH              // same constants
```

Macros: `await game.clash.calledClash()` opens the GM's challenge setup and posts the public card players answer. `await game.clash.secretClash()` opens the GM checklist and posts the whispered table. `await game.clash.multiTargetDefense()` opens the multi-target setup and posts the public defense card. `await game.clash.initiativeGroups()` (or `InitiativeGroups.open(combat, {preselected})`) opens the initiative grouping dialog for the GM. `await game.clash.endOfSession()` opens the advancement wrap-up, and `await game.clash.offerTraining(actor, skill)` whispers a training offer for one trainable skill. `await game.clash.characterWizard(actor)` opens the creation wizard for a character, and `await game.clash.npcWizard(actor)` opens the GM's NPC creation wizard. `game.clash.highStakes.toggle()` flips the High-Stakes Spotlight for the whole table.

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
5. If it should change dice or auto-apply, implement that in `#buildRoll` / `#resolveClash` (or the dedicated flow: Scale dispatches to `MultiTargetDefense`). If it is narrative-only, stop after the tag (Reach/Duration pattern).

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

Initiative is opened by the `combatStart` / `combatRound` hooks in `module/initiative-flow.mjs` (`openWithNoTurn`, then `ClashInitiative.openRound` on the GM's client from `updateCombat`). The `updateCombat` hook runs whenever the round advances (`changed.round > combat.previous.round`). To roll only once per combat, make that branch ignore `round > 1` (for example, only call `openRound` when the combat was previously unstarted) and keep `startInitiative` for round 1. Leave the rest of the pipeline (prompts, completion, groups) unchanged.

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
| Layout broken | `styles/*.css` / missing `.active` on tab panel |
| Dice wrong | `#buildRoll` formula; check injuryPenalty and burns |
| Both sides didn’t roll together | Attack path evaluated early, or formula not stored on flags |
| Duplicate initiative | Something else also calling `rollAll` (only the active GM's client rolls NPCs/groups; players roll their own combatants) |
| Pack content stale | Forgot `npm run build:packs` or didn’t reload |
| Player update failed | Permission / socket; GM must be active |

### 17.3 Held vs evaluated rolls

Unopposed: `pkg.roll.evaluate()` then card includes `rolls: [pkg.roll]`.  
Opposed/group: store **formula string** on flags; evaluate later with `evaluatePool(flags.formula, actor)` (which validates the pool and calls `new foundry.dice.Roll(formula).evaluate()`). If you evaluate in `#createAttackCard`, you break simultaneous reveal.

### 17.4 Derived data pitfalls

`actor.system.injuryPenalty` is computed every prepare. Updating `system.injury.level` / `stabilized` is enough; do not persist `injuryPenalty`.

### 17.5 Wrong-generation APIs

This codebase already uses the V14-safe APIs. The standards are in `AGENTS.md` §2 and copyable patterns are in `docs/foundry-v14-api.md`. If a hook, dialog, or sheet API is not behaving, compare against those two before anything else.

---

## 18. What the code does not automate

Use this list when a “bug” is actually a missing feature, or when adding automation.

| Rule / expectation | Actual code |
|--------------------|-------------|
| Scale Burn hits extra targets | A player's Scale attack with 2+ targeted defenders opens the multi-target table (capped at 4 per charge). The GM-run tool still leaves the legal target set to the GM. |
| Reach changes range | Tag only. |
| Duration lasts N rounds | Tag only. No effect tracker. |
| Restoration requires a Power skill | Enforced: `restoreInjury` and the Restore dialog require an Empower or Power skill on the caster paying the Burn Charges (self or an Empowered ally). |
| Shine auto-wins the current CLASH | A `CalledClash` response handles it (automatic pass, spent on the actor). Other flows (and GM Shine) only post the chat declaration + flag. |
| A called CLASH with several responders is one opposition roll | The PDF's CLASH is pairwise; `CalledClash` rolls the opposition once and compares every responder to it, rerolling only a responder who ties (the same table procedure as `SecretClash`). |
| Equipment Bonus / Protection / etc. | Flavor text; `use()` does not modify rolls or injuries. |
| Untrained success teaches Level 2 skill | Hint on the roll card only. |
| Breakthrough training options | Automated by the Training card and dialog (GM offers, player chooses). The GM still decides when a trainer exists in the fiction. |
| NPC Build Points enforced | Displayed; attributes/skills are not locked to the budget. |
| NPC Will die from Power Level | Derived `willDie` is not written onto `attributes.will`. |
| Loadout change only on rest | Equip toggle is always available (hint text is advisory). |
| Gambit only at 0 Burn Charges (Ch.1) | Enforced: `RollDialog` hides Gambit unless remaining Burn Charges are 0 and `#buildRoll` rejects Gambits at > 0 charges. |
| Each participant has one Shine, the GM included (Ch.1) | Characters track `system.shine.used` and the GM tracks `gmShineUsed` via Token controls and End of Session (both reset on End of Session finalize). |
| Mark Success only on “meaningful” CLASHes | Any card with a skill id can mark; table discipline is social. |
| Secret CLASH per-character pass/fail table | Tool design, not a printed procedure: the PDF only says the GM may roll both sides secretly. `SecretClash` applies it as an attribute-vs-pool checklist. |
| Scale defense as a public table | The roll-once / each-defender-rolls resolution is printed. The checklist, locked-in pools, assigned-character auto-prompt, combined result, and GM Apply Injury / Apply All buttons are UI around it. |
| Scale target cap (4 per charge) | The player Scale flow caps defenders at 4 per charge bought. The GM-run checklist does not count Burn charges or cap defenders; the GM checks a legal set. |
| Initiative groups (swarms, minor characters) | Not a printed rule. A GM convenience using V14 `CombatantGroup`: members share one roll, made with the chosen roller's pool, and act consecutively. |
| Every CLASH is opposed; the GM decides when a roll is warranted | The roll dialog requires a target, **GM decides**, or **Environmental / task pool** choice before rolling. Those two labels are UI conveniences, not printed terms, and only an explicit self-target or a GM decision lets a pool stand unopposed. |

---

## 19. Coding conventions

- **System id string** is always `"clash-system"` (`SYS` in modules). Flags live at `flags["clash-system"]`.
- **Private methods** use `#name` (ClashRoller, ClashActor `#refreshItems`, sheet helpers).
- **No English in templates** — `{{clashLoc "CLASH...."}}`.
- **Clone** embedded arrays before `update`.
- **GM checks** in chat actions; don’t rely on CSS hiding.
- **Tie rerolls** always have `guard < 20`.
- **Evaluate rolls** with `await roll.evaluate()` (Foundry V14 async).
- After logic changes, reload the world. After pack JSON changes, compile packs then reload.
- Prefer extending `ClashActor` / `ClashRoller` over putting rules in templates.

**When adding a chat card:** template in `templates/chat/`, preload in `clash.mjs` `loadTemplates`, set `flags.card`, handle buttons in `chat.mjs`, style under the Chat cards section of `styles/rolls.css`.

**When adding a document type:** `system.json` `documentTypes`, a TypeDataModel, `CONFIG.*.dataModels`, a sheet class, `Actors/Items.registerSheet`, lang `TYPES.*`.

---

## 20. File index

### JavaScript

| File | Responsibility |
|------|----------------|
| `module/clash.mjs` | Init, CONFIG, sheets, Handlebars helpers, template preload |
| `module/config.mjs` | Rules constants and severity/die helpers |
| `module/creation.mjs` | Pure character-creation rules helpers (point buy, slots, validation) |
| `module/npc-creation.mjs` | Pure NPC creation rules helpers (Build Points, Power Levels, validation) |
| `module/dice-appearance.mjs` | Dice So Nice integration: per-actor appearance attribution and player effect/audio hygiene |
| `module/chat.mjs` | Chat UI hooks, auto-defense, socket, button router |
| `module/data/actor-base.mjs` | Shared actor schema + injury/slot derived data |
| `module/data/character.mjs` | Shine field |
| `module/data/npc.mjs` | Power level + build-point derived data |
| `module/data/skill.mjs` | Skill schema + pool / isRollable |
| `module/data/equipment.mjs` | Equipment schema + uses derived data |
| `module/documents/actor.mjs` | Burn, injuries, rests, Shine, token defaults |
| `module/documents/item.mjs` | Equip limit, use, markSuccess, slot warning |
| `module/documents/combat.mjs` | Per-round initiative engine, groups, reset/next hooks, sorting, formula |
| `module/initiative-flow.mjs` | Initiative hooks, player prompts, completion notice, summary card, tracker banner, grouping menus |
| `module/initiative.mjs` | Pure initiative rules helpers (pools, sorting, group roller, summary rows) |
| `module/apps/initiative-groups.mjs` | GM initiative group dialog |
| `module/apps/actor-sheet.mjs` | Character/NPC ApplicationV2 sheets |
| `module/apps/character-wizard.mjs` | Optional guided character creation window |
| `module/apps/npc-wizard.mjs` | GM-only guided NPC creation window |
| `module/apps/item-sheet.mjs` | Skill/equipment ApplicationV2 sheets |
| `module/apps/clash-roller.mjs` | Action dispatch, Scale start and public API delegates |
| `module/apps/opposed-clash.mjs` | Opposed CLASH defense, task-pool and unopposed resolution (`OpposedClash`) |
| `module/apps/roll-dialog.mjs` | Shared skill/pool configuration dialog (`RollDialog`) |
| `module/apps/opposition-dialog.mjs` | GM opposition / task-pool dialog (`OppositionDialog`) |
| `module/apps/roll-utils.mjs` | Shared pool evaluation and result-message lookup |
| `module/apps/treatment.mjs` | Treatment CLASH resolution card |
| `module/apps/breakthrough.mjs` | End-of-session Breakthrough attempt |
| `module/apps/group-clash.mjs` | Group CLASH card, supporter joins, GM resolution (`GroupClash`) |
| `module/apps/defense-prompt.mjs` | Shared defender pool prompt |
| `module/pools.mjs` | Pure pool, Scale and target-selection helpers |
| `module/burns.mjs` | Pure Burn, Gambit (0-charge) and Restoration eligibility helpers |
| `module/gm-shine.mjs` | GM once-per-session Shine tracker and world setting |
| `module/utils.mjs` | Serialized card queue and localized select options |
| `module/apps/called-clash.mjs` | GM-called public CLASH card, player responses, Shine, combined resolution |
| `module/apps/secret-clash.mjs` | GM Secret CLASH checklist, rolls, whispered table |
| `module/apps/multi-target-defense.mjs` | Public multi-target defense table, per-defender rolls, damage |
| `scripts/build-packs.mjs` | JSON → LevelDB packs |

### Manifest and content

| File | Responsibility |
|------|----------------|
| `system.json` | System id, compatibility, document types, packs, socket |
| `lang/en.json` | All localized strings |
| `styles/*.css` | Sheet, dialog, and chat styling, split by area |
| `package.json` | Build, lint, and test scripts (`build:packs`, `freeze:ids`, `lint`, `test`, `verify`) |
| `packs-src/*.json` | Skills, items, starting characters, rules journal |

### Templates

| Path | Used by |
|------|---------|
| `templates/actor/*.hbs` | Character / NPC sheets |
| `templates/item/*.hbs` | Item sheets |
| `templates/dialog/roll-dialog.hbs` | ClashRoller.prompt |
| `templates/dialog/called-clash-dialog.hbs` | CalledClash.open |
| `templates/dialog/secret-clash-dialog.hbs` | SecretClash.open |
| `templates/dialog/multi-target-defense-dialog.hbs` | MultiTargetDefense.open |
| `templates/dialog/initiative-group-dialog.hbs` | InitiativeGroups.open |
| `templates/dialog/restoration-dialog.hbs` | ClashCharacterSheet `#onRestoreInjury` |
| `templates/chat/*.hbs` | Chat cards and burn tags (including `initiative-card.hbs`) |
| `templates/apps/*.hbs` | ApplicationV2 windows (End of Session, Character and NPC Creation Wizards) |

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
