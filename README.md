# CLASH — The Opposed-Roll RPG for Foundry VTT

The official Foundry VTT system for **CLASH: The Opposed-Roll, Skill-Based RPG System** (v1 RELEASE rules). Built for Foundry VTT **v13** on the modern application framework (TypeDataModels, ApplicationV2, DialogV2) with full automation of the CLASH engine.

The rules implemented here are those of the **CLASH Core Rules** (First Edition v1.0 Release), which is the authority for this project: where this system's behavior differs, the rules win.

## Features

### The CLASH Engine
- **One-click skill rolls** with a full roll dialog: The Upper Hand, situational modifiers, extra dice, and injury penalties applied automatically.
- **Simultaneous opposed CLASHes**: target a token and roll — your pool is locked in and *held* (Burns committed, dice unrolled). The defense dialog pops up automatically on the defending player's client (or the GM's, for NPCs); when they confirm, both pools roll and reveal in the same instant, ties auto-reroll, and the result card shows both rolls, the winner, damage, and severity.
- **Group CLASHes**: check *Lead a Group CLASH* in the roll dialog; allies join from the chat card, each adding a single die of their rating in the Lead's attribute. On resolve, everything rolls at once — support dice that meet the cutoff (half the opposing die size) add to the Lead's total, and the result flags a complication when more than half the supports fail.
- **One-click Apply Injury** for the GM: adds the hit's severity to the character's single injury level and unstabilizes it, with automatic death detection at level 6.
- **Treatment**: roll a Stabilization skill at an injured target and the system resolves it against their Injury Die for that level (one stabilization for the whole injury).

### Burns, Gambits & Shine
- **Burn Charges** (6 max) tracked as clickable pips in the sheet header.
- Roll-dialog Burns: **Potency** (+1 die/charge), **Scale**, **Reach**, and **Duration**, with live cost preview and automatic charge deduction.
- **Gambit** flow when the cost exceeds your charges — declare a Trade-Off and burn anyway.
- **Restoration** burn healing (2 charges per injury level) from the Status tab.
- **Shine**: once-per-session automatic success, one click to declare, one to reset.

### Rests & Recovery
- **Break**: restores all Burn Charges and refreshes per-rest items.
- **Core Rest**: everything a Break does, plus injury progression — a stabilized injury improves one level, an unstabilized injury worsens — with a full chat summary.

### Combat
- Initiative uses each combatant's **Initiative skill pool** (or untrained Deftness), minus injury penalties.
- **Automatic re-roll at the start of every round**, GM-client-only (no duplicate rolls).
- Tie-breaking sorts player characters ahead of NPCs.

### Sheets
- **Character sheet** (Main / Status / Gear / Advancement / Bio): attribute blocks with die-step selectors and skill-slot tracking, click-to-roll skills, injury management with the corrected severity table (Lethal = N/A), a three-slot active-item loadout, advancement success marks, and Breakthrough rolls.
- **NPC sheet**: the same engine with Power Level / Build Point budgeting.
- Dedicated **skill** and **equipment** item sheets.

### Content
Four compendium packs ship with the system:
- **CLASH Example Skills** — Appendix B skills, including Empower gateways and Power Attacks.
- **CLASH Example Items** — Appendix C items across all rarities and effect types.
- **CLASH Starting Characters** — ten ready-to-play archetypes with full skill loadouts.
- **CLASH Core Rules** — the chaptered rules journal, plus a "Playing CLASH in Foundry" guide.

## Installation

Copy this folder to your Foundry data directory under `Data/systems/clash-system`, then create a world using the **CLASH** system. Requires Foundry VTT v13+.

## Development

Plain ES modules — no bundler. The only build step is compendium compilation:

```bash
npm install
npm run build:packs   # compiles packs-src/*.json into packs/ (LevelDB)
npm test              # rule constants, pack content, manifest, localization, syntax
npm run verify        # tests, then a full pack rebuild
```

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

CLASH rules and content © Jason Hitsman. System code provided for use with Foundry Virtual Tabletop.
