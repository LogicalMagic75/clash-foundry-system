import test from "node:test";
import assert from "node:assert/strict";
import {
  gatedAttributePaths,
  gatedSkillPaths,
  hasPath,
  isAuthorizedChange,
  pickPaths,
  sanitizeSkillData
} from "../module/permissions.mjs";

test("hasPath follows nested keys", () => {
  const object = { system: { level: 2, attributes: { force: "d8" } } };
  assert.equal(hasPath(object, "system.level"), true);
  assert.equal(hasPath(object, "system.attributes.force"), true);
  assert.equal(hasPath(object, "system.attribute"), false);
  assert.equal(hasPath(object, "name"), false);
  assert.equal(hasPath(null, "system.level"), false);
});

test("gatedSkillPaths finds only protected skill fields", () => {
  assert.deepEqual(gatedSkillPaths({ system: { level: 3, description: "x" } }), ["system.level"]);
  assert.deepEqual(gatedSkillPaths({ name: "New name" }), ["name"]);
  assert.deepEqual(gatedSkillPaths({ system: { attribute: "will", range: "distant" } }), [
    "system.attribute", "system.range"
  ]);
});

test("advancement marks are not gated", () => {
  assert.deepEqual(gatedSkillPaths({ system: { success: true, breakthrough: true } }), []);
});

test("gatedAttributePaths lists changed attribute dice only", () => {
  assert.deepEqual(gatedAttributePaths({ system: { attributes: { force: "d10", will: "d8" } } }), [
    "system.attributes.force", "system.attributes.will"
  ]);
  assert.deepEqual(gatedAttributePaths({ system: { burn: { value: 2 } } }), []);
  assert.deepEqual(gatedAttributePaths({}), []);
});

test("pickPaths copies only requested fields", () => {
  const source = { name: "Swordplay", system: { level: 3, attribute: "force", description: "x" } };
  assert.deepEqual(pickPaths(source, ["system.level", "name"]), {
    name: "Swordplay",
    system: { level: 3 }
  });
  assert.deepEqual(pickPaths(source, ["system.missing"]), {});
});

test("isAuthorizedChange allows GMs, creation mode, and explicit authorization", () => {
  assert.equal(isAuthorizedChange({ isGM: true }), true);
  assert.equal(isAuthorizedChange({ creationMode: true }), true);
  assert.equal(isAuthorizedChange({ options: { clashAuthorized: true } }), true);
  assert.equal(isAuthorizedChange({ options: {} }), false);
  assert.equal(isAuthorizedChange(), false);
});

test("sanitizeSkillData falls back to item defaults when creation data omits system fields", () => {
  const fromSparse = sanitizeSkillData({ name: "Archery", type: "skill" }, { attribute: "deftness", level: 2 });
  assert.equal(fromSparse.system.attribute, "deftness");
  assert.equal(fromSparse.system.level, 2);
  assert.equal(fromSparse.system.source, "mundane");

  const withNoFallback = sanitizeSkillData({ name: "Brawl", type: "skill" });
  assert.equal(withNoFallback.system.attribute, "force");
  assert.equal(withNoFallback.system.level, 2);
});
