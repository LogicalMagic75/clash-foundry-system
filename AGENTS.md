# AGENTS.md — CLASH: The Opposed-Roll, Skill-Based RPG System (Foundry VTT V14)

## 1. Environment, Documentation Map & Authority
- **Target Platform:** Foundry VTT **Version 14** (installed 14.365.0). V14 only: `system.json` declares `minimum`/`verified` `14`.
- **Language & Modules:** Pure ES Modules (`.mjs`), Handlebars templates (`.hbs`), and CSS3. Do not introduce TypeScript, Webpack, or heavy build steps unless explicitly requested.

### Documentation map — one owner per topic
Each topic has exactly one owning document. Read the owner. Anything else that mentions a topic is a digest or an implementation of it and defers to the owner.

| Topic | Owner |
|---|---|
| Game rules | `docs/CASH_CoreRules.v1RELEASE.pdf`: *CLASH Core Rules*, First Edition v1.0 Release (the **authority**; note the `CASH_` filename spelling), summarized with page citations in `docs/clash-rules-reference.md` |
| Foundry V14 API patterns | `docs/foundry-v14-api.md`, backed by the official V14 API docs |
| How the code works and where to edit | `docs/clash-system-white-paper.md` |
| Coding standards and workflow | This file (§2, §4) |
| Player-facing overview | `README.md` |

- **Rules authority:** The Core Rules PDF is the ultimate authority for game rules. This file, the other documents, the in-game rules journal (`packs-src/rules.json`) and the code itself all defer to it. Where code or a summary conflicts with the PDF, the PDF wins: treat it as a defect to fix or record it in the white paper's "What the code does not automate" list. Where the PDF is silent, flag the open question in `docs/clash-rules-reference.md` (⚠) instead of inventing a ruling.
- **API authority:** Foundry API questions are not rules questions. This machine's Foundry VTT install is the ground truth for the V14 API, so use it instead of guessing: before calling an API you are not certain of, confirm that it exists there and read its real signature. Treat both folders as read-only reference.
  - `C:\Program Files\Foundry Virtual Tabletop\resources\app\client` holds the browser-side code: `applications` (`api` for `ApplicationV2`, `DialogV2`, and the sheet base classes; `ux` for `FormDataExtended`; `handlebars.mjs`), plus `dice`, `documents`, `hooks.mjs`, and `game.mjs`.
  - `C:\Program Files\Foundry Virtual Tabletop\resources\app\common` holds the code shared by the browser and server: `abstract` (`type-data.mjs` for `TypeDataModel`, `document.mjs` for base document methods such as `updateDocuments`) and `data` (`fields.mjs` for field types).
  - Classes are declared as `export default class Name`, so search for `class Name` rather than anchoring the search to the start of a line. `resources\app\package.json` records the installed version.
- The patterns in `docs/foundry-v14-api.md` are condensed from this repo's own code. Never guess V10–V13 legacy APIs.
- **Archived:** `docs/gemini-code-1785954131936.md` is an early AI planning handoff whose rules and architecture are stale. Do not use it as a source.

---

## 2. Strict Foundry VTT V14 Coding Standards
- **Sheets & UI:** Always use `foundry.applications.api.ApplicationV2` combined with `foundry.applications.api.HandlebarsApplicationMixin` (and `DocumentSheetV2` for Actor/Item sheets).
  - **FORBIDDEN:** Legacy `Application`, `FormApplication`, `ActorSheet`, `ItemSheet`, `renderTemplate()` global calls (use `foundry.applications.handlebars.renderTemplate`), or jQuery (`$()`, `.find()`, `.on()`). Use native DOM APIs (`html.querySelector`, `addEventListener`, `dataset`) and `static DEFAULT_OPTIONS` + `static PARTS`.
- **Data Models:** Define all Actor and Item `system` schemas by subclassing `foundry.abstract.TypeDataModel` with `static defineSchema()` using `foundry.data.fields.*` (`SchemaField`, `NumberField`, `StringField`, `BooleanField`, `ArrayField`, `HTMLField`).
  - **FORBIDDEN:** Defining default schemas in `template.json` or mutating `updateSource()` with the operator strings deprecated in V14 (`-=key` or `==key`).
- **Rolls & Dialogs:** Use `foundry.applications.api.DialogV2` for roll configuration prompts and `foundry.dice.Roll` (async `.evaluate()`) for dice pools.
- **Measured Templates:** `MeasuredTemplate` is deprecated since V14; its document was merged into `Region`, and removal is scheduled for V16. Do not reference `MeasuredTemplate` APIs. Use `Region` / `RegionBehavior`.
- **Batch Updates:** When updating multiple documents or embedded items at once, prefer `Document.updateDocuments([...], { transaction: true })` or `foundry.documents.modifyBatch`.
- **Localization:** Put all UI labels, sheet strings, and dialog text in `lang/en.json` under the `CLASH.*` namespace and use `game.i18n.localize` / `{{localize}}` in `.hbs`.

---

## 3. Rules Guardrails (digest — the Core Rules PDF governs)
Only the points most often gotten wrong are listed here. This is not a rules source: look anything else up in `docs/clash-rules-reference.md` and defer to the PDF when in doubt.

- **Dice pool:** A trained Skill rolls `[Skill Level 2–6]d[Attribute Die]`. An untrained action rolls `1d[Attribute Die]`, and success teaches that Skill at Level 2. The six Attributes (Force, Resilience, Deftness, Reason, Will, Acuity) set the die size, from Feeble `d4` to Superhuman `d20`. The highest total wins; ties reroll (initiative ties are ordered instead).
- **No D&D imports:** No AC, HP, spell slots, proficiency bonus, saving throws, classes, or d20+modifier. Damage = attacker total − defender total.
- **Injury:** A flat, cumulative subtraction from every roll (−1 to −6 by severity band); a character dies at −6. The Injury Die (`d4`–`d12`) is only the opposition to Treatment, and Lethal has none (N/A). There is no "penalty die" mechanic.
- **Upper Hand and Burns:** The Upper Hand adds one extra die (Potency adds one per charge). Characters hold 6 Burn Charges, all regained on a Break or Core Rest. A Gambit is available only at 0 charges and costs a GM-devised Trade-Off.
- **Shine:** One per session for each participant, every player and the GM alike, declared before any dice are rolled.
- **Items:** The only Item types are `skill` and `equipment`. `empower` is a Skill *source*, not an Item type, and at most 3 items are equipped at once.
- **Not rules:** An Exhaustion tier table exists only in an archived AI handoff (see `docs/clash-rules-reference.md` §15). Do not implement it unless the maintainer adopts it.

### Status of earlier plans
- **Built:** The roll dialog (Upper Hand, modifiers, Burns, Gambit), equipped-versus-inventory gear lists, the injury reference table, and a free-text character concept that uses the PDF template *"I am a(n) [Adjective] [Species] [Noun] who [Enriching Detail]."*
- **Not built:** A structured concept header with separate fields for adjective, species, noun, and detail. It is an optional UI idea, not a rule.

---

## 4. Multi-File Editing Workflow Rules
- Before editing an existing file, read it completely so line context and imports match the repo's exact folder layout.
- When adding a new data field to a `TypeDataModel`, simultaneously update:
  1. The `TypeDataModel` schema (`defineSchema()`),
  2. The corresponding `.hbs` sheet template and `.css` styles,
  3. `lang/en.json` keys, and
  4. Any roll dialog or chat card logic that consumes that field.
- **Verify before committing:** run `npm test` (rule constants, compendium content, manifest paths, localization keys, forbidden legacy APIs, and module syntax) and `npm run build:packs` after editing `packs-src/`. Compiled `packs/` are build output and are not committed; run `npm run build:packs` after cloning before launching the system or running the tests. The tests never load Foundry, so UI and runtime behavior still need an in-world `F5` playtest.
- **Compendium ids:** `packs-src` documents carry explicit `_id`s (frozen by `npm run freeze:ids`), so renaming a document does not change its id. Run `npm run freeze:ids` after adding documents or embedded items/pages, and before referencing one from another document.
- Summarize every modified file path at the end of a multi-file change so it can be tested immediately in Foundry VTT.
- **Single-source the documentation:** When a change alters rules, API usage, or code behavior, update the owning document from the map in §1. Do not add a new summary document or restate the rules in code comments.
