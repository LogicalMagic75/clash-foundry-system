# Changelog

All notable changes to the CLASH Foundry VTT system are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-27

### Added
- **GM Shine tracker (`module/gm-shine.mjs`):** Track the GM's once-per-session Shine via a world setting, a GM-only Token controls button, the End of Session window, and `game.clash.gmShine`. Finalizing End of Session now resets both GM Shine and all player character Shines.
- **Clickable Burn pips:** Burn Charge flames in the actor sheet header are now interactive buttons (`setBurn`) for manual adjustments (Companion Activation, Shapeshifting, Recovery items, or undoing misclicks).
- **Empowered caster picker for Restoration:** The Status tab Restoration dialog (`templates/dialog/restoration-dialog.hbs`) enforces the Core Rules Empower/Power skill requirement on the caster and lets GMs or owners pick an Empowered ally (or self) to spend the Burn Charges while healing and stabilizing the target.
- **Multi-Target Defense & Called CLASH UX:** Added GM **Resolve Now** to `MultiTargetDefense`, per-row **Mark Success** on `CalledClash` and `MultiTargetDefense` results (plus attacker Mark Success on Scale hits, synced via GM socket relay), and a **Declare Shine** button directly inside the auto-opened `CalledClash` response dialog.
- **ESLint static guard (`eslint.config.mjs`):** Added ESLint (`no-undef`, enforcing `foundry.dice.Roll` over bare global `Roll`) to `npm run lint` and `npm test`, plus new unit test coverage across Burns, Gambit, Restoration, initiative privacy/tie-breaking, HTML escaping, creation reopen, and permissions.

### Changed
- **Strict RAW Gambit eligibility:** Restricted Gambit to actors at **0 Burn Charges** (`module/burns.mjs`, `RollDialog`), hiding the option and warning when charges remain.
- **Rules-as-Written Injury handling:** Replaced automatic injury application in `MultiTargetDefense` with GM-controlled per-row **Apply Injury** and **Apply All Injuries** buttons, allowed any rollable skill (Defense skills sorted first) in multi-target defense, and unified `OpposedClash` and `GroupClash` so damage/severity and GM **Apply Injury** work for physical, mental, or social harm against any defending actor.
- **Compendium alignment with Core Rules Appendices C & D:** Aligned all 9 items in `packs-src/equipment.json` (including *Lucky Coin* granting The Upper Hand instead of a reroll) and all 9 starting archetypes in `packs-src/characters.json` (fixing *The Wizard*'s Will-based *Warding* and restoring 8-skill Empowered loadouts with granted Power Attack flags); froze 15 new skill IDs.
- **Character Creation Wizard:** Preserved chosen Power skills and custom granted Power Attack names/descriptions when reopening the wizard, removed the redundant `empower` option from the Skills-step Source dropdown, and replaced the misleading roll pool on the passive Empower gateway banner with `Attribute (die) · Passive gateway`.
- **Code & V14 hygiene:** Standardized all roll construction on `foundry.dice.Roll`, delegated `[data-item-property]` listeners once in `ClashCharacterSheet#_onFirstRender`, enriched `ClashItem#use()` descriptions via `TextEditor.implementation.enrichHTML`, stamped `flags["clash-system"]` on inline chat cards for consistent `.clash-message` styling, and synced docs and package versions.

### Fixed
- **Crash on Multi-Target Defense open:** Exported `DEFENDER_TYPES` from `module/pools.mjs` and imported it in `module/apps/multi-target-defense.mjs`.
- **Hidden combatant initiative leak:** Filtered hidden combatants and fully hidden initiative groups out of public initiative summary chat rolls.
- **Initiative tie-breaking:** Ordered player-owned combatants and groups ahead of NPCs and NPC groups on tied initiative while keeping group members consecutive.
- **Training completion flag:** Added GM socket relay (`trainingComplete`) and double-click guard so completing training on a GM-whispered card reliably marks it completed.
- **High-Stakes Spotlight whisper leak:** Restricted public forcing strictly to combat/roll card types (`SPOTLIGHT_CARDS`), keeping private/admin cards (`secret`, `training`, `skill-request`) and `initiative` untouched.
- **Treatment card & Lethal Burn edge cases:** Rendered final rerolled healer and Injury Die rolls side-by-side with reroll notices and `burn-tags.hbs`, and blocked untreatable Lethal targets in `RollDialog` before deducting Burn Charges.
- **Equipment active limit enforcement:** Enforced `CLASH.maxEquipped` (3) inside `ClashItem#_preUpdate` and `_preCreate` so equipping a 4th item via the item sheet or drag-and-drop is blocked.
- **Multi-client `createItem` hook race:** Guarded `registerCreationHooks` with `userId === game.user.id`, update permission checks, and an in-flight lock.
- **Roll Engine & Group CLASH edge cases:** Serialized `GroupClash.applyGroupJoin()`, unified untrained attack handling, fixed `group-result-card.hbs` Mark Success for winning defenders and untrained Leads, truncated numeric dialog inputs (`Math.trunc`), hid action-only Burns on defense dialogs, made Scale and Group Lead mutually exclusive, guarded all `evaluatePool()` null returns, and attributed GM task/opposition pools to the active GM.
- **Permissions create-skill card:** Prevented `CLASH.Attribute.undefined` when raw creation payloads omit `system.attribute` by falling back to item schema defaults.

### Security
- **HTML escaping:** Added `escapeHTML()` (`foundry.utils.escapeHTML` wrapper) and escaped dynamic actor, item, skill, and summary names across all inline HTML chat cards and `DialogV2.confirm` prompts (`actor.mjs`, `item.mjs`, `breakthrough.mjs`, `training.mjs`, `called-clash.mjs`, `actor-sheet.mjs`).

## [1.0.2] - 2026-12-21
- Added license, readme, bugs, and changelog URLs to `system.json`.

## [1.0.1] - 2026-12-21
- Added split `LICENSE` (CC BY-NC-ND 4.0 for rules/content, MIT for system code) and attribution disclosures.
