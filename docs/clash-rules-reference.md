# CLASH Rules Reference — Derived from the Core Rules PDF (Authority)

> **Source authority:** *CLASH: The Opposed-Roll, Skill-Based RPG System — Core Rules*, First Edition v1.0 Release, by Jason Hitsman (`docs/CASH_CoreRules.v1RELEASE.pdf`, 38 PDF pages). Page citations below use the book's printed folio numbers (Introduction p.1, Ch.1 p.3, Ch.2 p.9, Ch.3 p.11, Ch.4 p.13, Ch.5 p.17, Ch.6 p.19, Ch.7 p.21, Appendices A–D pp.25–30).
>
> **Precedence:** This PDF outranks every other rules summary in this repo — `AGENTS.md` §3, `README.md`, `docs/clash-system-white-paper.md`, `docs/gemini-code-1785954131936.md`, and the condensed journal in `packs-src/rules.json`. Where those conflict with the PDF, the PDF wins. If this reference and the PDF disagree, the PDF wins.
>
> **"Unspecified" flags:** Points marked ⚠ are places where the PDF genuinely does not specify a procedure. They are recorded as open questions, not resolved by guesswork. Do not invent a ruling for them silently — either ask the maintainer or document any house ruling as a deviation.

---

## 0. Implementation-critical invariants (do not get these wrong)

1. **Trained pool = `[Skill Level]d[Attribute Die]`**, Skill Level **2–6**. A Level-1 trained skill does not exist; the only 1-die roll is an *untrained* roll (see §2.7).
2. **Highest total wins; ties reroll** until decisive (general CLASH rule, Ch.1). Initiative ties are the exception — they are *ordered*, not rerolled (§6.2).
3. **Damage = Attacker total − Defender total** (Ch.4). There is no HP stat, AC, or to-hit number anywhere in the book.
4. **Injury penalty is a flat subtraction** equal to the cumulative injury level (−1 … −6). The Injury *Die* (d4–d12) is a separate thing used as the opposing roll in Treatment; Lethal has no die (NA). Do not implement the penalty as "remove dice."
5. **Death at cumulative injury penalty ≥ 6.**
6. **Burn Charges: reserve of 6**, fully regained on a Break or Core Rest. Burns are never learned; anyone can Burn with any skill they have.
7. **The Upper Hand = +1 die** in the pool — not advantage/reroll mechanics.
8. **Shine:** one per session per participant (players *and* the GM), declared after the GM calls the CLASH and before any dice are rolled; cannot be used in a CLASH where another player has already declared Shine.
9. **One Action per Turn**, resolved with a *single* CLASH roll even for a described sequence of maneuvers.
10. **Modifiers are order-independent** and stack cumulatively (bonuses) / subtract (injury).

---

## 1. Design principles stated in the book

- Rules-light, story-heavy, cinematic; one consistent mechanic (the CLASH roll) resolves everything (Introduction).
- The GM decides when a roll is warranted: only when the outcome is genuinely uncertain *and* meaningful. Foregone conclusions are narrated, not rolled (Ch.3, Ch.7).
- Rounds/Turns/Actions have **no fixed in-game duration** unless the GM rules otherwise; time is narrative-driven (Ch.4).
- Edge cases: the GM prioritizes story and spirit over strict rule adherence (Ch.3, "Handling the Unexpected").

---

## 2. Core resolution (Ch.1, pp.3–8)

### 2.1 The CLASH roll

A CLASH is one instance of opposed rolls resolving an uncertain ACTION, with two participants (usually player vs. GM-as-NPC/world). Procedure:

1. Each side builds a **Skill Dice Pool**: number of dice = Skill Level; die size = the associated Attribute's die (all dice in the pool are that size).
2. Apply modifiers: situational bonuses/penalties, injury penalties, extra dice (Upper Hand, items).
3. Roll both pools (simultaneously in framing).
4. Higher total wins.
5. Identical totals: repeat the roll until a clear winner emerges.

Margin matters beyond win/loss only where a rule says so — notably Damage in combat (§6.3) and "shades of success" narration (Ch.3; no mechanical margin thresholds are given).

### 2.2 The six Attributes

Attributes measure raw capability and set the die size for actions using them.

| Attribute | Key (`AGENTS.md`) | Book's description / typical uses |
|---|---|---|
| **Force** | `force` | Physical strength & exertion; lifting heavy objects, melee Attacks |
| **Resilience** | `resilience` | Physical fortitude, stamina, endurance; withstanding Damage/recovering from harm, resisting toxins, enduring elements, Defense rolls |
| **Deftness** | `deftness` | Agility, finesse, precision, fine motor skills; dodging, ranged combat, stealth |
| **Reason** | `reason` | Intellect & problem-solving; cognitive/logical analysis, rhetoric, wielding arcane or technological powers |
| **Will** | `will` | Mental fortitude & determination; resisting mental influence and fear, channeling innate/mystical powers |
| **Acuity** | `acuity` | Perception & awareness; spotting hidden objects/dangers, gaining insight |

### 2.3 Attribute die ladder (player-character rank names)

| Rank | Die |
|---|---|
| Feeble | d4 |
| Average | d6 |
| Capable | d8 |
| Exceptional | d10 |
| Heroic | d12 |
| Superhuman | d20 |

Superhuman is footnoted as reserved for end-of-game "prestige" gameplay (see Ch.6). ⚠ **A1:** Ch.6 gives no explicit gate/threshold for reaching d20 beyond the general "increase the Attribute's die size" advancement; the ladder simply tops out at d20. (Note: for NPCs the d20 Power Level is named **Pinnacle**, not Superhuman — §9.3. These are two different vocabularies for the same die.)

### 2.4 Skill definition

Every Skill has: **Level** (dice count, **2–6**), **Base Attribute** (die size), **Type** (the book's examples: Attack, Defense, "Other"; Ch.2 additionally uses **Initiative** and **Stabilization** as skill functions), **Range** (Adjacent = melee, or Distant = ranged), **Source** (Mundane = available to all, or **Power** = requires an Empower Skill). ⚠ **A2:** The Type list is introduced with "such as," i.e. illustrative, not a closed taxonomy; the book never prints an exhaustive type enumeration.

Worked example in the book (p.6): Trap Disarming Level 3 on a d8 Deftness pool = 3d8; a −1 injury penalty and a +1 tool bonus cancel, leaving the total modifier at 0 (flat modifiers adjust the *total*, after rolling).

### 2.5 Skill slots

- Every Skill — Mundane, Power, and Empower alike — occupies one Skill Slot **of its associated Attribute**.
- Slots per Attribute by die size: Feeble/d4 = **4**, then **+1 per die-step increase, maximum 9** (i.e. d6 = 5, d8 = 6, d10 = 7, d12 = 8, d20 = 9 — arithmetic consequence of the stated rule).
- To gain a new Skill: need an empty slot for that Attribute, or forget a previously learned Skill (losing *all* levels in it) to free the slot.

### 2.6 Empower Skills and Power Skills

- An **Empower Skill** is passive mastery of an extraordinary power (supernatural, psychic, advanced tech…). It is **not itself used to take an Action**; it is a gateway that unlocks Power Skills. A character may take as many Empower Skills as they have slots for (e.g. a "cybernetic sorcerer").
- **Every Empower Skill automatically grants two specialized combat skills — a Power Attack (Adjacent) and a Power Attack (Distant)** — which must be assigned to a valid skill slot to be used, and which roll using the Empower Skill's Base Attribute.
- **Power Skills** are the specialized/effect skills granted by an Empower Skill (e.g. Fireshot). Using a granted Power Skill within normal Skill limits is free; pushing it into Burn territory costs charges (§3.5).
- ⚠ **A3:** Whether the two granted Power Attacks *occupy* slots before assignment, and how they're counted, is not spelled out. Appendix D's Empowered examples (Wizard, Hacker) list 8 skills each against the "6 Skills" creation standard (§13), consistent with the Power Attacks being *additional* granted skills beyond the six created ones.

### 2.7 Untrained rolls and learning by doing

- No matching Skill: roll **a single die** of the relevant Attribute's size.
- **If the untrained Action succeeds, the character learns the associated Skill, starting at Level 2.**
- ⚠ **A4:** The book doesn't say whether repeated untrained attempts are allowed after a failure, nor whether the newly learned Skill must still satisfy the slot rule (§2.5) if that Attribute's slots are full. (The general "to gain a new skill…" rule suggests slots still apply.)

### 2.8 The Upper Hand

- A situational advantage granted by the GM (preparation, environment, right tool) or produced by specific Burns/items.
- **Effect: add one extra die** (of the pool's Attribute die) to the Skill Dice Pool for that CLASH.

### 2.9 Shine

- **When:** after the GM calls for a CLASH, **before any dice are rolled**.
- **Effect:** automatic success, no roll required; the player must vividly describe how the character achieves it.
- **Limits:** one Shine per session for **each player and the GM**; **cannot be used in a CLASH where another player has already declared their own Shine**.
- ⚠ **A5:** The restriction is worded "another *player*," so interaction with a GM-declared Shine is not addressed. Whether a Shine-assisted success also earns an advancement Success mark (§8.1) is not stated.

### 2.10 Group CLASH

1. Assign the **Lead** (best suited character); the Lead rolls their full Skill Dice Pool normally.
2. Each **Support** rolls a **single die of their own Attribute die for the same Attribute the Lead is using**.
3. **Cutoff = half the die size of the opposing task** (book's example: d8 task → cutoff 4). A Support roll **meets or exceeds** the cutoff = success.
4. **Each successful Support roll's full rolled value is added to the Lead's total** (book example: Lead 25 + 6 + 7 = 38 vs. a 3d8 reactor).
5. **Complication:** if **more than half** of the Support rolls fail, the GM introduces a complication even if the group total succeeds.

⚠ **A6:** The cutoff is defined off "the die size of the opposing task." What die size to use when the opposing pool is mixed-size, or includes extra Upper Hand dice, is not specified. Likewise, if the combined result ties the opposition, the general tie rule says reroll — but which components are re-rolled is not specified.

---

## 3. Burns, Gambits, and Power Skills (Ch.1, pp.4–6; healing use in Ch.4)

### 3.1 Charges and the narrative-flair boundary

- Every character has a reserve of **6 Burn Charges** (grit/luck/resources). All spent charges are recovered on a **Break** or a **Core Rest** (§6.7).
- **Narrative flair is free:** a cool single-target, instant description is just a Skill roll (GM may still grant Upper Hand or a penalty) and costs nothing.
- A **Burn** is spending charges to do something mechanically impossible under standard rules: hitting multiple targets, superhuman force, making an effect persist, etc.
- Anyone may Burn with any Skill they possess; Burns are **not learned**. Procedure: declare intent → pay the charges for the chosen Burn Effect → resolve the CLASH with the effect applied.

### 3.2 Burn Effects (costs and effects exactly as printed)

| Effect | Cost | Effect |
|---|---|---|
| **Potency** (Forceful Impact) | 1 or more charges | Gain The Upper Hand (**+1 die**) **for every charge spent** |
| **Scale** (Multi-Target) | 1 or more charges | Action affects a small group — **up to 4 enemies per charge** — instead of a single target. **Resolution: roll your pool once; each enemy rolls their Defense separately against your total.** |
| **Reach** (Range Extension) | **1 charge** (only) | Use an Adjacent Skill on a Distant target, or use a Skill on a target outside the current scene |
| **Duration** (Lasting Effects) | 1 or more charges | The action's result **persists 1 Round per charge spent** instead of resolving instantly |
| **Restoration** (Instant Healing) | **2 charges per injury level** (reduced) | Instantly reduce the target's Injury Penalty by 1 level per 2 charges (book example: 4 charges, Serious −3 → Minor −1). Requires an **Empower Skill**; mundane medicine provides Treatment, not Restoration. Per Ch.4 the injury also becomes **Stabilized** (§6.6) |

⚠ **A7:** For Scale, whether charges spent beyond what's needed for the actual target count do anything extra is not stated (the cap reads as 4 targets × charges purchased). For Duration, whether a persisting effect must re-CLASH each Round is not stated.

⚠ **A7b:** The Scale procedure says each enemy "rolls their Defense", but §2's Type list is illustrative (A2) and the book never enumerates which Skills count. `MultiTargetDefense` sorts Defense-type Skills to the top while keeping every rollable Skill and untrained Attribute available, matching `OpposedClash`. The attacker total is rolled once and stays fixed, per the printed procedure, and the GM decides which failed rows receive Injuries via per-row or Apply All buttons. A player's Scale action caps the defender list at 4 targets per charge bought; the GM-run tool does not track the cap.

### 3.3 The Gambit (Burning without charges)

- **Eligibility as printed: when the character has 0 Burn Charges remaining.** A Gambit performs a Burn without spending a charge, in exchange for a **GM-devised Trade-Off**. Printed examples:
  - **Leaves an Opening** — opponent gets The Upper Hand on their next Attack against you.
  - **All or Nothing** — if you fail the CLASH, you drop your weapon or fall prone.
  - **Past the Point** — you take one level of Injury.
- ⚠ **A8:** The book restricts Gambits to being at 0 charges; it does not address Gambiting when you have some charges but fewer than the effect costs. It also doesn't say how Gambit prices a *multi-charge* Burn (Potency/Scale/Duration/Restoration at more than 1 charge) or whether Gambits may be repeated while at 0.

### 3.4 Burns and Power Skills

- Power Skill uses that stay within normal Skill limitations: **free** (no charge).
- Power Skill uses achieving one or more Burn Effects: **must pay the appropriate Burn charges** for those effects.

---

## 4. Character creation (Ch.2, pp.9–10)

1. **Concept:** use the template *"I am a(n) [Adjective] [Species] [Noun] who [Enriching Detail]."* Species is entirely optional. (Book example: "I am a(n) Jaded Human Pilot who secretly dreams of becoming a chef.")
2. **Attributes:** **6 points** to distribute among the six Attributes. All start at Feeble (d4); each point raises one Attribute by one die step. **Maximum starting Attribute is Capable (d8)** — i.e. at most 2 of the 6 points may go into a single Attribute at creation.
3. **Skills:** create **six Skills, all starting at Level 2** (2 dice). Each occupies a slot of its Attribute (§2.5), Empower Skills included. Burns need no creation — available to everyone in play.
4. **Skill scope:** moderately narrow — "Combat" is too broad, "Claymore" too specific, "Swordplay" is the book's well-balanced example.
5. **Recommended starting-skill functions** (guidance, not a mandate): Attack (Adjacent), Attack (Distant), Defense, Initiative, Stabilization — with the book's example pairings in §13/App. B.
6. **Empower option:** choosing an Empower Skill opens Power Skills and Power Skill Burns (§2.6).

---

## 5. Gameplay loop (Ch.3, pp.11–12)

- **Resolving Actions:** 1) player Declares the Action and intended outcome → 2) GM Determines whether a CLASH is required (uncertainty + stakes) → 3) CLASH roll if warranted → 4) GM and player collaboratively Describe the result.
- **Secret CLASH:** the GM may roll both sides secretly (e.g. world-originated or concealed challenges) to preserve tension/surprise.
  - ⚠ **Not printed:** the book gives no per-character procedure for a party-wide Secret CLASH. The system's `SecretClash` GM tool is an extrapolation - each checked character rolls one chosen Attribute untrained against a single GM pool, with a sorted pass/fail table - not a rule.
- **Called CLASH (system tool, not printed):** the GM may call a CLASH from the Token controls, defining the challenge and a single opposition pool; each selected player answers with their own Skill pool or declares Shine (§2.9). The opposition is rolled once and every responder is compared to it, with a tying responder rerolling their own pool. The PDF's CLASH procedure (§2.1) is pairwise, so applying one opposition roll to several responders is the system's table procedure, like Secret CLASH.
- **Naming the opposition (system UI, not printed):** the Foundry roll dialog requires the player to choose a targeted token, *GM decides*, or *Environmental / task pool* before submitting, so an unopposed pool is never rolled silently. These labels are UI conveniences around step 2 above, not new rules; only the GM can let a held pool stand unopposed, and a self-target is labelled as unopposed.
- **Interpreting results:** Success = narrate what *and how*; Failure = complications/new layers/unexpected choices (failure always moves the story); margin of victory/failure shapes the scene ("shades of success" — narrative only, no mechanical brackets given).
- **Downtime:** quieter pursuits are often resolved narratively with no rolls at all.
- Creativity is explicitly rewarded (daring Burns, novel skill combinations).

---

## 6. Encounters, combat, injury, minions/companions (Ch.4, pp.13–16)

### 6.1 Rounds, Turns, Actions, time

- Encounters run in **Rounds**; each participant takes one **Turn** per Round and one **Action** on their Turn. Round/Turn/Action durations are **not anchored** to in-game time unless the GM rules otherwise.
- **One Action Principle:** the player may describe a whole cinematic sequence of maneuvers as their single Action; the GM resolves it with **one** CLASH roll, applying modifiers (e.g. granting the opponent The Upper Hand) for complexity/risk. See the Kael example in §9.2.

### 6.2 Initiative (recalibrated every Round)

1. At the **start of every Round**, every participant rolls Initiative — normally an Initiative Skill pool; a character without one makes an **untrained roll with raw Deftness** (single d-Deftness die, §2.7).
2. Order highest → lowest.
3. **Ties (ordered, not rerolled):** player beats NPC on a tie (player acts first); tied players collaborate to decide their order; tied NPCs are ordered by the GM.

⚠ **A9:** For a multi-way tie mixing players and NPCs, the book gives the pairwise/category rules above but no global sorting algorithm; apply them per tied group.

### 6.3 Attack, Defense, Damage

- Attacker declares Attack Skill + intent; Defender chooses a Defense Skill; both roll pools simultaneously; higher total wins the CLASH.
- **Damage = Attacker total − Defender total.** The difference determines the Injury (§6.4).
- Each Injury inflicts a penalty subtracted from subsequent rolls (§6.4). Unstabilized injuries worsen at Core Rests (§6.4/§6.7).

### 6.4 Injury Severity Table (Ch.4, p.14)

| Damage | Severity | Penalty | Injury Die |
|---|---|---|---|
| 1–4 | Minor | 1 | d4 |
| 5–8 | Moderate | 2 | d6 |
| 9–12 | Serious | 3 | d8 |
| 13–16 | Severe | 4 | d10 |
| 17–20 | Critical | 5 | d12 |
| 21+ | Lethal | 6 | NA (no die) |

- Penalties from successive injuries **add up** (cumulative). **A character dies when cumulative penalty reaches 6 or higher.**
- **Unstabilized** injuries **worsen by one penalty level at each Core Rest** until Stabilized.
- ⚠ **A10 (the big one):** The book talks both about individual injuries ("a healer makes a CLASH against *the* Injury's severity, represented by *its* Injury Die") and about a cumulative penalty track ("penalties add"). It never specifies: (a) whether worsening/improvement at rest applies **per injury** or **once to the aggregate track**; (b) when a character carries injuries of mixed severities, which Injury Die a Treatment roll opposes; (c) representation details for software (one track vs. a list of injuries). The existing system implements a single cumulative injury level — that is an *implementation choice*, not something the PDF spells out. Any change here should be a maintainer decision, recorded as such.
- ⚠ **A11:** A single lethal hit (21+ Damage) both deals penalty 6 (death threshold) and has Injury Die "NA" — consistent with immediate death; the book gives no Treatment procedure for Lethal.

### 6.5 Healing I — Treatment (mundane Stabilization)

- A healer makes a CLASH with their relevant medical Skill **against the Injury's severity, represented by its Injury Die**.
- **Success → the Injury is Stabilized** (it will then improve 1 penalty level per Core Rest, §6.7). **Failure → not Stabilized.**
- **Taking a new Injury while Stabilized makes the (existing) Injuries Unstabilized again** — they must be Stabilized anew.
- ⚠ **A12:** Treatment opposition is described only as "its Injury Die"; dice count for the injury side is not explicitly stated (the natural reading is a single die of that size). Degree-of-success effects beyond stabilize/don't are not given.

### 6.6 Healing II — Restoration (Burn healing)

- Requires a Burn with an **appropriate Power Skill** — only Power Skills heal this way (mundane medicine = Treatment only).
- **Cost: 2 Burn Charges per injury level reduced.** Effect: reduce the target's Injury Penalty by 1 level per 2 charges spent, **and the injury becomes Stabilized** (Ch.4 wording; Ch.1 gives the same cost/effect without the Stabilized clause).

### 6.7 Resting

| Rest | Duration (typical) | Effects |
|---|---|---|
| **Break** | ~1 hour | Regain **all** spent Burn Charges. (Item loadouts may also change, §7.1; Refresh items recharge, §7.3.) No injury improvement/worsening is stated for Breaks |
| **Core Rest** | Main rest cycle (e.g. 8 hours' sleep) | Regain **all** Burn Charges; **all treated (Stabilized) Injuries improve by 1 penalty level**; per §6.4, **Unstabilized injuries worsen by 1 penalty level** |

(See ⚠ A10 on per-injury vs. aggregate application.)

### 6.8 Special encounters

Non-combat encounters (escapes, hazards, social pressure, etc.) use the same CLASH machinery; Ch.4 presents them narratively with no separate procedure.

### 6.9 Minions vs. Companions

| Feature | Minion | Companion |
|---|---|---|
| Role | Skill extension / "flavor" for a Skill (necromancer's skeleton, ranger's wolf, hacker's drone) | Independent actor (summoned demon, advanced AI, dominated/mind-controlled creature) |
| Prerequisite | Any relevant Skill | Relevant **Empower Skill only** (e.g. Necromancy, Beastmastery, Robotics, Psionics) |
| Action economy | No own Turn — acts on your Turn when commanded | Has its own Turn & Initiative |
| Activation | Skill use (your Action commands it; book example: hacker commands Drone to fire, resolved as a "Drone (Reason) Attack" roll) | **Spend an Action + 1 Burn Charge** and win an activation CLASH (§ below) |
| Injuries | Tracks none; **your penalties apply to the Minion**; you defend for it if attacked | Tracks its **own** Injury track/penalties; can be attacked and killed independently |
| Duration | Constant (always with you unless destroyed) | The scene (requires Activation) |

Minion damage nuance: narratively a hit Minion might be broken/dispelled, but the book says it is "often simpler" to apply the consequence to the controlling character (mental shock, feedback, resource loss). ⚠ **A13:** That is presented as GM guidance ("often simpler"), not a mandatory damage-transfer rule — don't hard-code it as one.

**Companion Activation procedure (Ch.4):**

- Spend **1 Action and 1 Burn Charge**.
- **The CLASH: roll your Power Skill; the target is the Companion's Will Die.**
  - *Summoning* a new creature: you choose its **Power Level** (e.g. Capable d8), which sets both its stats and the difficulty of this roll.
  - *Dominating* an existing NPC: use their current Will Die.
- **Success:** Companion is under your control for the scene; it rolls Initiative and acts on its own Turn (actions determined by the controlling player).
- **Failure:** binding fails; the creature may ignore you, flee, or attack, per its nature.
- **Summoning multiple:** one Action can summon several Companions at **1 Burn Charge per Companion**.

⚠ **A14:** The book names the opposition only as "the Companion's Will Die"/chosen Power Level die and never specifies the opposing pool's dice count, nor whether multiple summons get separate CLASHes. Don't present an invented pool construction as book rules.

### 6.10 Shapeshifting / Transformation (Empower-based)

- Requires a relevant Empower Skill (e.g. Wild Shape, Biomancy, Nanotech).
- **Activation: 1 Action + 1 Burn Charge.** Lasts the remainder of the scene, or until ended early by choice.
- **Shared Fate:** you keep your current Health/Injury Track — transforming doesn't heal or grant extra life; at cumulative penalty 6 the character dies ("If your form reaches 6 Injuries, you die" — book's wording).
- On activation choose **ONE** form benefit:
  1. **Battle Form** — gain **3 Attribute Steps** to distribute among **Force, Resilience, Deftness** (each step = +1 die size; may exceed normal maximum, up to Superhuman d20). Mental Attributes and all Skills are retained.
  2. **Traversal Form** — gain one movement mode: **Flight, Swim, Burrow, or Wall-Crawl**. Generally cannot Attack effectively in this form unless narrative permits (e.g. diving hawk); effectively uses your Action to Move/Maneuver.
  3. **Infiltration Form** — flawless molecular disguise; **The Upper Hand (+1 die) on all Deception and Stealth rolls** to maintain cover. Detected behavior can still break the ruse.
- **Partial transformations** (cosmetic/minor change — claws for flavor at normal stats, eye color, etc.): **no Burn Charge**; narrative description or a standard Skill roll.

⚠ **A15:** "Distribute 3 steps" carries no stated one-step-per-Attribute limit (stacking into one Attribute reads as allowed, capped by the d20 ladder top) — flagged, not settled here.

### 6.11 Vehicles and mounts

- Rider/pilot and mount/vehicle **share a single Turn**.
- Mounted combat: use your own Skills for Attacks; you **may use the Mount's Deftness** for movement-related CLASHes.
- Vehicle weapons are treated as **Items** (own Tier, Range, special properties e.g. Explosive, Armor Piercing); attack with your Skill (e.g. Gunnery) modified by the weapon's Effects (Ch.5).
- ⚠ **A16:** "Tier" for vehicle weapons is used but never defined elsewhere in the book (item quality axes defined in Ch.5 are Effect Type, Usage Frequency, Rarity).

---

## 7. Items (Ch.5, p.17)

### 7.1 Basics

- **Active Limit: at most 3 active items equipped at once.** Only those three items' effects can be used in CLASHes, combat, or Skill checks.
- **Loadout changes** are allowed after completing a **Break or Core Rest**.

### 7.2 Item Effect Types

| Type | Meaning (book) |
|---|---|
| **Bonus** | Adds an extra die (e.g. +1d4, +1d6 — item-specified size) or a flat bonus (+1, +2) to a Skill or Attribute roll |
| **Enhancement** | Increases the base Die Size of an Attribute (e.g. d6 → d8) **or** the Level of a Skill |
| **Advantage** | Grants The Upper Hand (+1 Die) on specific actions/conditions |
| **Empowerment** | Modifies the specific rules of a Burn (e.g. increasing Potency, reducing Charge cost, adding targets) |
| **Grant** | Provides a Skill/capability the character doesn't possess (book examples: Armor, Night Vision, Flight) |
| **Recovery** | Restores Burn Charges or heals Injuries instantly |
| **Protection** | Reduces incoming Damage or negates penalties from existing Injuries |
| **Utility** | Narrative effect requiring no roll (light, translation, underwater breathing) |

### 7.3 Usage Frequency

| Frequency | Meaning |
|---|---|
| **Passive** (Always On) | Constant effect; typically weaker to balance availability (e.g. +1 to a specific subtype rather than +1d4) |
| **Refresh** (Per Rest) | Set number of uses per rest; recovered after a Break or Core Rest |
| **Charges** (Finite) | Limited uses; depleted/destroyed when empty; often stronger effects at lower rarities |

### 7.4 Rarity and discovery (guidelines — the book says "typically")

| Rarity | Typical effect | Typical usage |
|---|---|---|
| **Common** | Small bonus (e.g. +1d4) or The Upper Hand | Finite Charges (consumables) or Refresh (1/Rest) |
| **Rare** | Moderate bonus (e.g. +1 die size) or Burn enhancements | Refresh (2–3/Rest) or weak Passive |
| **Legendary** | Transformative (e.g. +2 die size, unique abilities) | High-count Refresh, strong Passive, or Burn Charge costs |

⚠ **A17:** Rarity→usage/effect-strength pairings are presented as typical budgets, not hard caps ("typically" throughout). Enhancement magnitudes (+1 die step? +1 level?) are exemplified, not fixed by rule.

---

## 8. Advancement (Ch.6, pp.19–20)

### 8.1 Successes

When a character succeeds at a meaningful task, mark a **Success** next to the Skill used — **even if the success was modified by a Burn**. Successes are the currency of advancement. (Session Zero's prologue tells players to start marking them too, §9.1.)

### 8.2 Breakthrough (end of session)

1. **Declare:** choose a Skill with **at least one Success marked from this session**.
2. **Player rolls** their current Skill Dice Pool for that Skill.
3. **GM rolls a "matching skill pool."**
4. **Player total exceeds GM's → Breakthrough achieved.** Ties rerolled (general rule).

⚠ **A18:** The book never says Successes are *spent/consumed* by an attempt, how many attempts per session/skill are allowed, what marks reset when, or how the GM's "matching pool" is constructed. All unspecified.

**System procedure (table ruling, not book text):** a player attempts a Breakthrough from their sheet, rolling the skill's pool against an identical GM pool. The attempt spends that skill's success mark whether it wins or loses. The GM's End of Session harness then keeps at most **one** won Breakthrough per character, records the kept skill as **trainable**, and clears every remaining success mark and Breakthrough result. Trainable marks persist until training is completed. This resolves A18 at the table; the PDF itself states none of it.

### 8.3 Training and the advancement choice

After a Breakthrough, the character must undergo **training** (seek a trainer; may cost payment, a quest, or downtime — narrative, no mechanical price). On completing training, choose **one**:

- **Increase an Attribute:** raise the die size of the Attribute linked to the Breakthrough Skill by one step; or
- **Increase a Skill Level:** +1 level to the Breakthrough Skill; or
- **Acquire a New Skill:** gain a new Skill of the same Attribute as the Breakthrough Skill, provided an open Skill Slot exists.

(Caps follow §2.3/§2.4: die ladder tops at d20; Skill Levels run 2–6.)

---

## 9. GM Guide essentials (Ch.7, pp.21–24)

### 9.1 Session Zero (five steps, mostly social/narrative procedure)

1. **Campaign Pitch:** GM presents 1–3 concepts (Genre, Tone, main conflict); group picks together.
2. **Safety & Boundaries:** **Lines** (hard limits — content never appears), **Veils** (soft limits — fades to black/off-screen), safety tools such as **X-Card** and **Script Change** (Rewind/Pause/Fast Forward). Explicitly optional tooling — "use only what serves your table."
3. **Creating the Party:** established-team route (Shared Goal, Cohesion Question, Individual Bonds, the Incident, personal Hooks) or sudden-alliance route (define the Catalyst).
4. **House Rules & Logistics:** mode of play, scheduling (missing player standard: play anyway, character "guards the ship"/fades out), table etiquette, and rules adjudication (GM makes a temporary ruling to keep play moving; look the exact rule up after the session).
5. **The Prologue (tutorial):** end Session Zero with a low-stakes encounter — brief combat, a few CLASH rolls, and start marking Successes.

### 9.2 Calling for CLASHes; the One Action Principle in adjudication

- Roll only when outcome is uncertain and significant; otherwise narrate (no roll to open an unlocked door unless stakes attach).
- A Turn described as a sequence is **one complex Action, one CLASH** — never multiple sequential CLASHes. Book example: Kael swings from a chandelier, kicks a goblin into a fire pit, lands on the balcony → single Force (Athletics) roll, with The Upper Hand granted to the goblin's defense for the divided focus; one roll decides the whole sequence.

### 9.3 Creating NPCs — Build Point System

1. **Determine Power Level** — sets the NPC's **fixed Will Die** and its Build Point budget:

   | Power Level | Will Die | Build Points | Book's descriptor |
   |---|---|---|---|
   | Feeble | d4 | 0 | Common minions |
   | Average | d6 | 6 | Beginning character level |
   | Capable | d8 | 12 | Experienced heroes/threats |
   | Exceptional | d10 | 18 | Seasoned adventurers |
   | Heroic | d12 | 24 | Legendary figures |
   | Pinnacle | d20 | 30 | Gods/Elder beings |

2. **Assign Attributes** with Build Points: all Attributes start at Feeble (d4); **each point raises one Attribute by one die step**.
3. **Assign Skills** with Build Points (same shared pool): **adding a new Skill (Level 2) costs 1 Build Point; increasing a Skill Level by 1 costs 1 Build Point per level.** NPCs may use **Burns exactly like players** (spending Burn Charges).

⚠ **A19:** The Build Point section never mentions Skill Slots for NPCs, and doesn't clarify whether Build Points may raise Will above the Power Level's "fixed" die. Both are unspecified in the PDF (the current code's choices here are implementation decisions, not book text).

### 9.4 Trainers and progression rarity

Breakthrough training (§8.3) makes a **Trainer** a narrative element; how hard a trainer is to find should match the rarity of what's being learned (fundamentals in populated areas; secret arts hard to locate).

---

## 10. Glossary (Appendix A, condensed — book definitions paraphrased)

- **Action** — what a character does on their Turn; **Turn** — their window in the Round; **Round** — every participant takes one Turn.
- **Activation** — spending an Action + Burn Charge to trigger certain power skills (summoning, transformation).
- **Breakthrough** — end-of-session advancement opportunity via a successful opposed CLASH vs. the GM.
- **Build Points** — NPC-creation pool for Attributes/Skills.
- **Burn / Burn Charge** — improvised Skill expansion beyond standard limits, paid for in charges (see §3).
- **CLASH** — the primary opposed-roll mechanic; **Skill Dice Pool** — Skill Level × Attribute die.
- **Companion / Minion** — see §6.9. **Empower Skill / Power Skill** — see §2.6.
- **Damage** — margin between opposed totals in a successful Attack. **Injury** — harm (physical, mental, or social) carrying severity-based penalties. **Stabilize** — treat an Injury so it stops worsening and can heal at Core Rests.
- **Gambit** — Burn without spending a charge, usually with a Trade-Off (§3.3).
- **Group CLASH** — combined-effort roll (§2.10). **Initiative** — start-of-Round turn-order mechanic (§6.2).
- **Break** (~1 hour, restores all Burn Charges) / **Core Rest** (full Burn recovery + injury healing, §6.7).
- **Modifiers** — situational/Burn/other adjustments to rolls. **One Action Principle** — one (possibly complex) Action per Turn.
- **Shine** — once-per-session automatic success (§2.9). **Skill Slots** — per-Attribute Skill capacity (§2.5).
- **The Upper Hand** — +1 die situational advantage (§2.8). **GM** — storyteller/referee. **NPC** — GM-controlled character.

---

## 11. Appendix B — Example Skills (p.26)

Listed verbatim in substance; attribute shown is the book's example binding (skills are player-authored, §4 — including one dual-attribute option):

| Skill | Attribute | Source | Book description |
|---|---|---|---|
| Swordplay | Force | Mundane | Swords, melee combat |
| Archery | Deftness | Mundane | Bows, ranged Attacks |
| Armor | Resilience | Mundane | Wearing armor to oppose Attacks |
| Dodging | Deftness | Mundane | Evading incoming Attacks |
| Sneaking | Deftness | Mundane | Moving silently to avoid detection |
| Persuasion | Reason | Mundane | Convincing others through dialogue |
| Fireshot | Reason | **Power** | Casting a fiery bolt at range |
| First Aid | Reason | Mundane | Stabilize Injury so it may heal |
| Grit | Will | Mundane | Resisting fear and panic |
| Examination | Acuity | Mundane | Noticing hidden details or dangers |
| Intimidation | **Reason or Force** | Mundane | Influencing others through fear, words or prowess |
| Lock Picking | Deftness | Mundane | Opening locks without keys |
| Wizardry | Reason | **Empower** | Passive gateway to Power Skills and Magical Burns |

⚠ **A20:** There is no canonical Skill→Attribute table. Intimidation is listed as "Reason or Force" here and bound to **Will** in the Appendix D Warrior — the Base Attribute is part of how each character builds the Skill, and examples illustrate rather than legislate.

---

## 12. Appendix C — Example Items (p.27)

| Item | Rarity / Usage | Effect(s) as printed |
|---|---|---|
| Stimpack (Sci-Fi) | Common, 1 Charge | Recovery: instantly heals 1 Injury Level |
| Strength Potion (Fantasy) | Common, 1 Charge | Bonus: +1d6 to Force rolls for the next minute |
| Frag Grenade (Modern) | Common, 1 Charge | Empowerment: performs a "Scale" Burn on a Distant Attack capability without spending a Burn Charge |
| Tactical Vest (Modern) | Rare, Passive | Protection: reduces incoming Distant Damage by 2 |
| Elven Cloak (Fantasy) | Rare, Passive | Bonus: +1d6 to Stealth (Deftness) rolls |
| Cybernetic Eye (Cyberpunk) | Rare, Passive | Grant: Night Vision and Thermal Vision (Utility) |
| Lucky Coin (Noir) | Rare, 1/Rest | Advantage: gain The Upper Hand on any single roll |
| Excalibur (Mythic) | Legendary, Passive & Refresh | Enhancement: Force die size +1 step (e.g. d8 → d10); Empowerment (3/Rest): activate a "Potency" Burn on an attack for free |
| Gravity Gun (Sci-Fi) | Legendary, Refresh | Utility: lift/move heavy objects at range; Advantage (3/Rest): The Upper Hand when using the environment to attack enemies |

Note the examples freely combine multiple effect types/usages on one item (e.g. Excalibur) — §7's categories are components, not mutually exclusive templates.

---

## 13. Appendix D — Example Starting Characters (pp.28–30)

All nine are built to standard creation (6 Attribute points, max d8, skills at Level 2). Concepts use the §4 template.

### Fantasy

**The Warrior** — "I am a Stoic Dwarf Mercenary who seeks to reclaim my family's lost honor."
Attributes: Force d8, Resilience d8, Deftness d6, Reason d4, Will d6, Acuity d4.
Skills: Swordplay (Force), Shield Block (Resilience), Athletics (Force), Intimidation (Will), Tactics (Reason), Endurance (Resilience).

**The Rogue** — "I am a Charming Elf Thief who is running from a debt I can never pay."
Attributes: Force d6, Resilience d4, Deftness d8, Reason d6, Will d4, Acuity d8.
Skills: Stealth (Deftness), Lockpicking (Deftness), Daggers (Deftness), Crossbows (Deftness), Perception (Acuity), Acrobatics (Deftness).

**The Wizard** — "I am a Brilliant Human Scholar who fears the power I wield."
Attributes: Force d4, Resilience d6, Deftness d4, Reason d8, Will d8, Acuity d6.
Skills: Wizardry (Reason, EMPOWER), Arcana (Reason), History (Reason), Resolve (Will), Quarterstaff (Force), Investigation (Acuity), Shocking Touch (Reason, Power), Arcing Bolt (Reason, Power).

### Sci-Fi

**The Marine** — "I am a Grizzled Human Marine who has seen too many good soldiers die."
Attributes: Force d6, Resilience d8, Deftness d8, Reason d4, Will d6, Acuity d4.
Skills: Rifles (Deftness), Zero-G Movement (Deftness), Tactics (Reason), First Aid (Reason), Brawl (Force), Demolitions (Reason).

**The Pilot** — "I am a Cocky Human Ace who trusts my ship more than any person."
Attributes: Force d4, Resilience d4, Deftness d8, Reason d6, Will d6, Acuity d8.
Skills: Piloting (Deftness), Gunnery (Deftness), Mechanics (Reason), Astrogation (Reason), Handguns (Deftness), Gambler (Acuity).

**The Hacker** — "I am a Reclusive Cyborg Hacker who is erasing my own history."
Attributes: Force d4, Resilience d4, Deftness d6, Reason d8, Will d6, Acuity d8.
Skills: Cyborg (Acuity, EMPOWER), Hacking (Reason), Security Systems (Acuity), Drones (Reason), Stealth (Deftness), Electronics (Reason), Gun Done (Acuity, Power) *[sic — as printed]*, Mecha-Arm (Acuity, Power).

### Horror

**The Investigator** — "I am a Cynical Human Detective who knows the monsters are real."
Attributes: Force d4, Resilience d4, Deftness d6, Reason d8, Will d6, Acuity d8.
Skills: Investigation (Acuity), Handguns (Deftness), Psychology (Acuity), Interrogation (Reason), Research (Reason), Driving (Deftness).

**The Occultist** — "I am a Doomed Human Professor who read the words that cannot be unread."
Attributes: Force d4, Resilience d6, Deftness d4, Reason d8, Will d8, Acuity d6.
Skills: Occult Lore (Reason), Rituals (Will), Ancient Languages (Reason), Resolve (Will), First Aid (Reason), Perception (Acuity).

**The Survivor** — "I am a Resourceful Human Mechanic who will do anything to protect my family."
Attributes: Force d6, Resilience d8, Deftness d6, Reason d4, Will d8, Acuity d4.
Skills: Scavenging (Acuity), Stealth (Deftness), Improvised Weapons (Force), Running (Force), Hiding (Deftness), Persuasion (Reason).

*(Transcription note: "Gun Done" in the Hacker's skill list is reproduced exactly as printed [sic] — likely a typo in the book; do not silently "fix" or canonize it without a maintainer ruling.)*

---

## 14. Flagged ambiguities index (consolidated)

These are points the PDF does not resolve. Per §0's precedence note, treat any implementation choice here as a house/maintainer ruling to be recorded, not as book text:

- **A1** — Reaching Superhuman (d20) Attributes: no stated gate beyond ladder top (§2.3).
- **A2** — Skill Type taxonomy is exemplary ("such as"), not closed (§2.4).
- **A3** — Slot accounting for Empower-granted Power Attacks; the 6-vs-8 skill count in Appendix D (§2.6).
- **A4** — Untrained learning vs. slot limits; repeat untrained attempts after failure (§2.7).
- **A5** — Shine vs. GM-Shine interaction; Shine counting for advancement Successes (§2.9).
- **A6** — Group CLASH cutoff with mixed opposing pools; tie-reroll composition; support-die Attribute wording edge cases (§2.10).
- **A7** — Scale over-purchase; Duration re-CLASH per Round (§3.2).
- **A8** — Gambit eligibility beyond 0 charges; multi-charge Gambits; repeated Gambits (§3.3).
- **A9** — Multi-way mixed Initiative tie ordering (§6.2).
- **A10** — Injury representation: per-injury vs. aggregate worsening/healing; which Injury Die Treatment opposes with mixed severities (§6.4) — **most consequential for implementation**.
- **A11** — Lethal (NA die) treatment (§6.4).
- **A12** — Treatment opposing pool construction (dice count) (§6.5).
- **A13** — Minion damage-to-controller is optional GM guidance, not a mandate (§6.9).
- **A14** — Companion activation opposing pool construction; multiple-summon rolls (§6.9).
- **A15** — Battle Form step stacking (§6.10).
- **A16** — Vehicle "Tier" undefined (§6.11).
- **A17** — Item rarity budgets/enhancement magnitudes are typical guidelines (§7.4).
- **A18** — Breakthrough Success consumption, attempt limits, GM matching pool (§8.2).
- **A19** — NPC Skill Slots; raising Will above fixed Power Level die with Build Points (§9.3).
- **A20** — No canonical Skill→Attribute bindings; examples vary (§11).

### Common misreadings this reference exists to prevent

- "Skill Level 1–6" — **trained Skills are 2–6**; 1 die is the *untrained* roll only.
- "Injury penalty dice" — the penalty is **flat −level**; the Injury Die belongs to the severity table/Treatment opposition, and Lethal's die is **NA**.
- "Superhuman d20" (PC rank) vs. "Pinnacle d20" (NPC Power Level) — different labels, same die, different systems.
- Upper Hand as reroll/advantage — it is **+1 die**, stackable per Potency charge.
- Gambit "whenever you can't afford it" — the book prints eligibility at **0 charges**.
- Burns as learned abilities/specializations — **anyone, any Skill, just declare and pay**.
- Shine as players-only — the GM also has one per session.
- D&D imports (AC, HP pools, proficiency bonus, spell slots, classes, d20+modifier) — **none exist in CLASH**; Damage is a margin that becomes Injury.
- "Exhaustion tiers" — **not in the book**; an unadopted proposal only (§15.1).
- Item types `technique` or `empower`, or `active` / `inactive` / `carried` equipment states — **not in the book**. Items are Skills and equipment; `empower` is a Skill *source*, and an item is either equipped (at most 3) or not (§2.6, §7.1).
- "The Upper Hand does not stack" — Potency grants The Upper Hand (+1 die) **for every charge spent** (§3.2).
- "Character creation uses a fixed 2×d8 / 2×d6 / 2×d4 array" — the book gives **6 points to distribute freely**, maximum Capable `d8`; the nine sample characters merely happen to use that array (§4, §13).
- "A new NPC skill at Level 2 costs 2 Build Points" — it costs **1 Build Point**, and each level increase costs 1 more (§9.3).

---

## 15. Not in the PDF: recorded non-canonical material

Everything in §§0–14 comes from the Core Rules. This section is the only place for material that does not, so that it is never mistaken for a rule.

### 15.1 Proposed: Exhaustion tiers (not a rule — awaiting a maintainer ruling)

An early AI planning handoff proposed a second escalating track alongside Injury. It is **not in the Core Rules** and **not implemented**: `module/config.mjs`, the data models, templates, and `lang/en.json` contain no exhaustion field or penalty. Do not implement it as a rule unless the maintainer adopts it. If it is adopted, define how it interacts with Breaks, Core Rests, and Burn recovery first, and record the ruling here.

| Tier | Status | Penalty | Penalty Die |
| :--- | :--- | :--- | :--- |
| 0 | Fresh | 0 | None |
| 1 | Fatigued | -1 | `d4` |
| 2 | Weary | -2 | `d6` |
| 3 | Drained | -3 | `d8` |
| 4 | Exhausted | -4 | `d10` |
| 5 | Depleted | -5 | `d12` |
| 6 | Collapsed | -6 | `d20` |

Reproduced as proposed. CLASH has no "penalty die" mechanic (see §0, invariant 4), so that column has no rules meaning unless the maintainer defines one.
