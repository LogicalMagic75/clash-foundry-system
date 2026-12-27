import test from "node:test";
import assert from "node:assert/strict";
import { readJSON, i18nKeys, quotedLocalizationKeys } from "./helpers.mjs";
import { CLASH } from "../module/config.mjs";

const PACK_FILES = ["characters.json", "skills.json", "equipment.json", "rules.json"];

function assertSkill(item, where) {
  const system = item.system;
  assert.ok(system, `${where}: missing system data`);
  assert.ok(CLASH.skillLevels.includes(system.level), `${where}: level ${system.level} is not 2-6`);
  assert.ok(Object.hasOwn(CLASH.attributes, system.attribute), `${where}: unknown attribute "${system.attribute}"`);
  assert.ok(Object.hasOwn(CLASH.skillTypes, system.type), `${where}: unknown skill type "${system.type}"`);
  assert.ok(Object.hasOwn(CLASH.skillRanges, system.range), `${where}: unknown range "${system.range}"`);
  assert.ok(Object.hasOwn(CLASH.skillSources, system.source), `${where}: unknown source "${system.source}"`);
  assert.equal(typeof system.success, "boolean", `${where}: success must be boolean`);
  assert.ok(!Object.hasOwn(system, "successes"), `${where}: legacy successes counter is not allowed`);
  for (const key of ["breakthrough", "trainable"]) {
    if (Object.hasOwn(system, key)) assert.equal(typeof system[key], "boolean", `${where}: ${key} must be boolean`);
  }
}

function assertEquipment(item, where) {
  const system = item.system;
  assert.ok(system, `${where}: missing system data`);
  assert.ok(Object.hasOwn(CLASH.rarities, system.rarity), `${where}: unknown rarity "${system.rarity}"`);
  assert.ok(Object.hasOwn(CLASH.effectTypes, system.effectType), `${where}: unknown effect type "${system.effectType}"`);
  assert.ok(Object.hasOwn(CLASH.usageTypes, system.usage.type), `${where}: unknown usage type "${system.usage.type}"`);
  assert.ok(Number.isInteger(system.usage.value) && system.usage.value >= 0, `${where}: invalid usage value`);
  assert.ok(Number.isInteger(system.usage.max) && system.usage.max >= system.usage.value, `${where}: invalid usage max`);
}

test("every compendium source file parses and names its collection", () => {
  const types = { "characters.json": "Actor", "skills.json": "Item", "equipment.json": "Item", "rules.json": "JournalEntry" };
  for (const file of PACK_FILES) {
    const pack = readJSON(`packs-src/${file}`);
    assert.equal(pack.type, types[file], `${file}: wrong collection type`);
    assert.ok(Array.isArray(pack.documents) && pack.documents.length > 0, `${file}: no documents`);
    const names = pack.documents.map(doc => doc.name);
    assert.equal(new Set(names).size, names.length, `${file}: duplicate document names`);

    // Ids are frozen in source so renames do not change a document's identity.
    const ids = pack.documents.flatMap(doc => [
      doc._id,
      ...(doc.items ?? []).map(item => item._id),
      ...(doc.pages ?? []).map(page => page._id)
    ]);
    assert.ok(ids.every(id => typeof id === "string" && /^[A-Za-z0-9]{16}$/.test(id)),
      `${file}: every document, item and page needs a frozen _id (npm run freeze:ids)`);
    assert.equal(new Set(ids).size, ids.length, `${file}: duplicate document ids`);
  }
});

test("starting characters have legal attributes, burn, injury and skills", () => {
  const pack = readJSON("packs-src/characters.json");
  const attributes = Object.keys(CLASH.attributes).sort();

  for (const doc of pack.documents) {
    const where = `characters/${doc.name}`;
    assert.ok(["character", "npc"].includes(doc.type), `${where}: unknown actor type`);

    const system = doc.system;
    assert.deepEqual(Object.keys(system.attributes ?? {}).sort(), attributes, `${where}: wrong attribute set`);
    for (const [attribute, die] of Object.entries(system.attributes)) {
      assert.ok(CLASH.dieSteps.includes(die), `${where}: ${attribute} has invalid die "${die}"`);
    }

    assert.ok(Number.isInteger(system.burn.value), `${where}: invalid burn value`);
    assert.equal(system.burn.max, CLASH.maxBurnCharges, `${where}: burn max must be ${CLASH.maxBurnCharges}`);
    assert.ok(system.burn.value >= 0 && system.burn.value <= system.burn.max, `${where}: burn value out of range`);

    assert.ok(Number.isInteger(system.injury.level), `${where}: invalid injury level`);
    assert.ok(system.injury.level >= 0 && system.injury.level <= CLASH.deathThreshold, `${where}: injury level out of range`);
    assert.equal(typeof system.injury.stabilized, "boolean", `${where}: injury.stabilized must be boolean`);
    assert.ok(!Object.hasOwn(system, "injuries"), `${where}: legacy injuries[] array is not allowed`);

    if (doc.type === "character") {
      assert.equal(typeof system.shine.used, "boolean", `${where}: shine.used must be boolean`);
      assert.equal(system.creationComplete, true, `${where}: prebuilt characters ship creation-complete`);
    } else {
      assert.ok(Object.hasOwn(CLASH.powerLevels, system.powerLevel), `${where}: unknown power level`);
    }

    const skills = (doc.items ?? []).filter(item => item.type === "skill");
    assert.ok(skills.length > 0, `${where}: no skills`);
    const skillNames = skills.map(skill => skill.name);
    assert.equal(new Set(skillNames).size, skillNames.length, `${where}: duplicate skill names`);

    const usedPerAttribute = {};
    for (const skill of skills) {
      assertSkill(skill, `${where}/${skill.name}`);
      usedPerAttribute[skill.system.attribute] = (usedPerAttribute[skill.system.attribute] ?? 0) + 1;
    }
    for (const [attribute, used] of Object.entries(usedPerAttribute)) {
      const max = CLASH.slotsForDie[system.attributes[attribute]];
      assert.ok(used <= max, `${where}: ${used} ${attribute} skills exceed ${max} slots`);
    }

    const empowerAttributes = new Set(
      skills.filter(skill => skill.system.source === "empower").map(skill => skill.system.attribute)
    );
    for (const skill of skills) {
      if (skill.system.source !== "power") continue;
      assert.ok(
        empowerAttributes.has(skill.system.attribute),
        `${where}/${skill.name}: Power skill on ${skill.system.attribute} has no matching Empower gateway`
      );
    }

    for (const item of doc.items ?? []) {
      if (item.type === "equipment") assertEquipment(item, `${where}/${item.name}`);
      assert.ok(["skill", "equipment"].includes(item.type), `${where}: unknown item type "${item.type}"`);
    }
  }
});

test("standalone skill and equipment items are legal", () => {
  const skills = readJSON("packs-src/skills.json");
  for (const item of skills.documents) {
    assert.equal(item.type, "skill", `skills/${item.name}: wrong item type`);
    assertSkill(item, `skills/${item.name}`);
  }

  const equipment = readJSON("packs-src/equipment.json");
  for (const item of equipment.documents) {
    assert.equal(item.type, "equipment", `equipment/${item.name}: wrong item type`);
    assertEquipment(item, `equipment/${item.name}`);
    assert.ok(!/reroll your entire dice pool/i.test(item.system.description ?? ""),
      `equipment/${item.name}: must not use D&D reroll-advantage instead of The Upper Hand`);
  }
});

test("the rules journal has readable text pages with no known rules errors", () => {
  const [journal] = readJSON("packs-src/rules.json").documents;
  assert.ok(journal.pages.length > 0, "journal has no pages");
  const names = journal.pages.map(page => page.name);
  assert.equal(new Set(names).size, names.length, "journal has duplicate page names");

  for (const page of journal.pages) {
    assert.ok(page.name, "journal page has no name");
    assert.equal(typeof page.text?.content, "string", `journal page "${page.name}" has no text content`);
    assert.ok(page.text.content.length > 0, `journal page "${page.name}" is empty`);
  }

  // Regression guard for the PDF-alignment fixes: these were the wrong
  // statements the journal used to ship.
  const text = journal.pages.map(page => page.text.content).join("\n");
  const wrongStatements = [
    /does not stack/i,
    /each rolls their own pool/i,
    /Level 2\s*=\s*2\s*points/i,
    /two at d8, two at d6, two at d4/i,
    /Manipulates the dice themselves/i,
    /Baseline Die/i,
    /nine ready-to-play/i
  ];
  for (const pattern of wrongStatements) {
    assert.ok(!pattern.test(text), `journal still contains ${pattern}`);
  }
});

test("every localization key used by code and templates is defined", () => {
  const defined = i18nKeys();
  const missing = [];
  for (const [key, files] of quotedLocalizationKeys()) {
    if (!defined.has(key)) missing.push(`${key} (${[...files].join(", ")})`);
  }
  assert.deepEqual(missing, []);
});

test("every localization key referenced by CLASH constants is defined", () => {
  const defined = i18nKeys();
  const referenced = new Set();
  const labelGroups = [
    CLASH.attributes,
    CLASH.dieRanks,
    CLASH.skillTypes,
    CLASH.skillRanges,
    CLASH.skillSources,
    CLASH.burnEffects,
    CLASH.rarities,
    CLASH.effectTypes,
    CLASH.usageTypes
  ];
  for (const group of labelGroups) {
    for (const key of Object.values(group)) referenced.add(key);
  }
  for (const injury of Object.values(CLASH.injuries)) referenced.add(injury.label);
  for (const level of Object.values(CLASH.powerLevels)) referenced.add(level.label);

  const missing = [...referenced].filter(key => !defined.has(key));
  assert.deepEqual(missing, []);
});
