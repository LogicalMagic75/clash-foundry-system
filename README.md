# CLASH — The Opposed-Roll RPG for Foundry VTT

The official Foundry VTT system for **CLASH: The Opposed-Roll, Skill-Based RPG System** (v1 RELEASE rules). Built for Foundry VTT **v14** on the modern application framework (TypeDataModels, ApplicationV2, DialogV2) with full automation of the CLASH engine.

The rules implemented here are those of the **CLASH Core Rules** (First Edition v1.0 Release), which is the authority for this project: where this system's behavior differs, the rules win.

## Credits and disclosure

- **Game design and rules:** Jason Hitsman. The CLASH rules set, its terminology, and the Core Rules text are his design and remain his intellectual property.
- **Foundry VTT system:** Created with AI assistance. The code, templates, styles, documentation, and tests in this repository were produced with the help of AI coding tools, directed and reviewed by Jason Hitsman.

## Features

### The CLASH Engine
- **One-click skill rolls** with a full roll dialog: The Upper Hand, situational modifiers, extra dice, and injury penalties applied automatically.
- **Simultaneous opposed CLASHes**: target a token and roll — your pool is locked in and *held* (Burns committed, dice unrolled). The defense dialog pops up automatically on the defending player's client (or the GM's, for NPCs); when they confirm, both pools roll and reveal in the same instant, ties auto-reroll, and the result card shows both rolls, the winner, damage, and severity.
- **Group CLASHes**: check *Lead a Group CLASH* in the roll dialog; allies join from the chat card, each adding a single die of their rating in the Lead's attribute. On resolve, everything rolls at once — support dice that meet the cutoff (half the opposing die size) add to the Lead's total, and the result flags a complication when more than half the supports fail.
- **Secret CLASH (GM only)**: a Token-controls tool for world-originated or concealed challenges. Pick the Attribute and the opposition pool, tick who is tested, and each checked character rolls that Attribute untrained while the opposition rolls once; individual ties reroll, and a sorted Pass/Fail table is whispered to the GM.
- **Call a CLASH (GM only)**: a Token-controls tool for the GM-initiated CLASH. The GM names the challenge, defines the opposition pool (or reuses a rolled total) and ticks who responds. Each player answers from the public card with any skill or untrained Attribute (Upper Hand, Burns and injury all apply) or declares Shine; every pool is held until the last response, then the opposition and all responses roll together. Individual ties reroll, and the result card lists each responder's margin and pass/fail.
- **Multi-Target Defense (Scale)**: the Scale Burn's printed procedure. A player who buys Scale and targets enemies starts it straight from the roll dialog (capped at 4 targets per charge), or the GM opens it from the Token controls. The attacker pool is held while each defender locks in any rollable skill (Defense skills listed first) or untrained Attribute; when the last defense is in (or the GM clicks **Resolve Now**), every pool rolls together in one message, ties reroll that defender only, and the GM applies injuries per row or with **Apply All Injuries**.
- **High-Stakes Spotlight (GM only)**: a Token-controls toggle for a pivotal opposed CLASH. While it is on, every CLASH card and roll is forced public (no whispers or blind rolls), the cards carry a Critical Stakes theme, every client gets a vignette overlay, and an optional sound cue plays. Players need no extra checkboxes.
- **One-click Apply Injury** for the GM: adds the hit's severity to the character's single injury level and unstabilizes it, with automatic death detection at level 6.
- **Treatment**: roll a Stabilization skill at an injured target and the system resolves it against their Injury Die for that level (one stabilization for the whole injury).

### Burns, Gambits & Shine
- **Burn Charges** (6 max) tracked as clickable pips in the sheet header.
- Roll-dialog Burns: **Potency** (+1 die/charge), **Scale**, **Reach**, and **Duration**, with live cost preview and automatic charge deduction.
- **Gambit** flow at 0 Burn Charges — declare a GM-devised Trade-Off and burn without spending charges.
- **Restoration** burn healing (2 charges per injury level) from the Status tab, requiring an Empower or Power skill on the caster (supporting both self-healing and Empowered allies).
- **Shine**: once-per-session automatic success for every player and the GM alike. Characters track Shine on their sheets and in Called CLASH cards/dialogs (enforcing one player Shine per CLASH), GM Shine is tracked in Token controls and the End of Session window, and finalizing End of Session resets all Shines.

### Rests & Recovery
- **Break**: restores all Burn Charges and refreshes per-rest items.
- **Core Rest**: everything a Break does, plus injury progression — a stabilized injury improves one level, an unstabilized injury worsens — with a full chat summary.

### Combat
- Initiative uses each combatant's **Initiative skill pool** (or untrained Deftness), minus injury penalties.
- **Re-rolled at the start of every round.** The round opens with nobody's turn while scores are collected:
  - Each player is prompted on their own client to roll for their own characters (through the standard CLASH roll dialog, or instantly with the *Roll initiative without asking* client setting).
  - The GM's client rolls automatically for NPCs and can force the roll for anyone who hasn't answered (*Roll for them*).
  - When players roll their own initiative, no one acts until the last score is in; then the turn moves to the first combatant, a summary card is posted, and every client is told **Initiative complete**.
- **Automatic sorting** by initiative, with group members kept consecutive, player characters ahead of NPCs on ties, then name.
- **Initiative groups** (GM convenience for swarms and minor characters): group selected combatants from the tracker context menu to share one roll, made with a GM-chosen member's pool. Grouping and ungrouping mid-round rolls the affected combatants immediately.
- The combat tracker shows who still owes a roll and whether initiative is finalized.
- Worlds can switch to GM-only rolling with the *Players roll their own initiative* setting.

### Sheets
- **Character sheet** (Main / Status / Gear / Advancement / Bio): attribute blocks with die-step selectors and skill-slot tracking, click-to-roll skills, injury management with the corrected severity table (Lethal = N/A), a three-slot active-item loadout, a binary per-session success mark per skill, and Breakthrough rolls. Players attempt Breakthroughs from the sheet; the GM's **End of Session** harness gives an overview, keeps one Breakthrough per character, records it as trainable, and clears the session's marks. The GM can then **offer training** for one of the three printed advancements, and the player chooses. Skill and attribute edits outside training or creation mode are sent to the GM for approval first.
- **NPC sheet**: the same engine with Power Level / Build Point budgeting and a GM-only NPC creation wizard.
- Dedicated **skill** and **equipment** item sheets.

### Content
Four compendium packs ship with the system:
- **CLASH Example Skills** — Appendix B skills, including Empower gateways and Power Attacks.
- **CLASH Example Items** — Appendix C items across all rarities and effect types.
- **CLASH Starting Characters** — ten ready-to-play archetypes with full skill loadouts.
- **CLASH Core Rules** — the chaptered rules journal, plus a "Playing CLASH in Foundry" guide.

## Installation

Copy this folder to your Foundry data directory under `Data/systems/clash-system`, then create a world using the **CLASH** system. Requires Foundry VTT v14+.

## Development

Plain ES modules — no bundler. The only build step is compendium compilation:

```bash
npm install
npm run build:packs   # compiles packs-src/*.json into packs/ (LevelDB)
npm test              # rule constants, pack content, manifest, localization, syntax
npm run verify        # full pack rebuild, then the tests
```

Compiled `packs/` are build output and are not committed: run `npm run build:packs` after cloning before launching the system or running `npm test`. Stop the Foundry server first — an open world locks the pack files.

The tests use Node's built-in runner and never load Foundry, so they cover data and static checks — not sheets or live rolls. Those still need an in-world `F5` playtest.

Project layout:

```
module/
  clash.mjs          Entry point: registration, hooks, helpers
  config.mjs         CLASH constants (die ladder, injury table, burns...)
  chat.mjs           Chat card button wiring
  data/              TypeDataModels (character, npc, skill, equipment)
  documents/         ClashActor, ClashItem, ClashCombat(ant)
  apps/              ApplicationV2 sheets + the CLASH roll engine
templates/           Handlebars templates (actor, item, chat, dialog)
packs-src/           Compendium source JSON (edit these, then rebuild)
packs/               Compiled LevelDB packs (generated)
scripts/             build-packs.mjs
tests/               node:test suite (no Foundry runtime required)
```

## License

CLASH rules and content © Jason Hitsman.

- The rules text, art, documentation, and compendium content are licensed under [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/), matching the CLASH Core Rules PDF.
- The system code is licensed under the [MIT License](https://opensource.org/license/mit).

See [LICENSE](LICENSE) for the full terms of each. The Foundry system implementation was created with AI assistance.
