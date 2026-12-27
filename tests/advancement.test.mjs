import test from "node:test";
import assert from "node:assert/strict";
import {
  breakthroughUpdates,
  chooseBreakthrough,
  migrateLegacySuccess,
  sessionResetUpdates,
  sessionShineResetUpdates
} from "../module/advancement.mjs";

const skill = (id, overrides = {}) => ({
  id,
  success: false,
  breakthrough: false,
  trainable: false,
  ...overrides
});

test("the legacy success counter migrates to a binary flag", () => {
  assert.deepEqual(migrateLegacySuccess({ successes: 3 }), { success: true });
  assert.deepEqual(migrateLegacySuccess({ successes: 0 }), { success: false });
  assert.deepEqual(migrateLegacySuccess({ success: false, successes: 2 }), { success: false });
  assert.deepEqual(migrateLegacySuccess({ success: true }), { success: true });
});

test("a Breakthrough attempt spends the success mark", () => {
  assert.deepEqual(breakthroughUpdates(false), { "system.success": false });
  assert.deepEqual(breakthroughUpdates(true), { "system.success": false, "system.breakthrough": true });
});

test("a single Breakthrough is kept automatically", () => {
  const skills = [skill("a"), skill("b", { success: true, breakthrough: true })];
  assert.equal(chooseBreakthrough(skills), "b");
});

test("several Breakthroughs need an explicit choice", () => {
  const skills = [
    skill("a", { success: true, breakthrough: true }),
    skill("b", { success: true, breakthrough: true })
  ];
  assert.equal(chooseBreakthrough(skills), null);
  assert.equal(chooseBreakthrough(skills, "a"), "a");
  assert.equal(chooseBreakthrough(skills, "b"), "b");
});

test("an invalid or unachieved choice is ignored", () => {
  const skills = [
    skill("a", { success: true, breakthrough: true }),
    skill("b", { success: true }),
    skill("c", { success: true, breakthrough: true })
  ];
  assert.equal(chooseBreakthrough(skills, "b"), null);
  assert.equal(chooseBreakthrough(skills, "missing"), null);
});

test("no Breakthroughs means nothing to keep", () => {
  assert.equal(chooseBreakthrough([skill("a", { success: true })]), null);
});

test("the reset clears session state and marks only the kept skill trainable", () => {
  const skills = [
    skill("a", { success: true, breakthrough: true }),
    skill("b", { success: true }),
    skill("c")
  ];
  assert.deepEqual(sessionResetUpdates(skills, "a"), [
    { _id: "a", "system.success": false, "system.breakthrough": false, "system.trainable": true },
    { _id: "b", "system.success": false, "system.breakthrough": false }
  ]);
});

test("the reset leaves untouched skills and existing trainable state alone", () => {
  const skills = [
    skill("a", { trainable: true }),
    skill("b", { success: true, breakthrough: true })
  ];
  assert.deepEqual(sessionResetUpdates(skills, "b"), [
    { _id: "b", "system.success": false, "system.breakthrough": false, "system.trainable": true }
  ]);
});

test("sessionShineResetUpdates resets only characters whose Shine was used", () => {
  const characters = [
    { id: "a", shineUsed: true },
    { id: "b", shineUsed: false },
    { id: "c", shineUsed: true }
  ];
  assert.deepEqual(sessionShineResetUpdates(characters), [
    { _id: "a", "system.shine.used": false },
    { _id: "c", "system.shine.used": false }
  ]);
});
