import test from "node:test";
import assert from "node:assert/strict";
import { diceOwner, flattenAppearance, hideSpecialEffectsTab, mutePlayerDice } from "../module/dice-appearance.mjs";

const LEVELS = { OWNER: 3 };

/** Minimal stand-in for Foundry's Users collection. */
function userCollection(users, activeGM = null) {
  const map = new Map(users.map(user => [user.id, user]));
  map.find = predicate => [...map.values()].find(predicate);
  map.activeGM = activeGM;
  return map;
}

const gm = { id: "gm", isGM: true, character: null };

test("flattenAppearance renames DSN's map fields for one die type", () => {
  const map = {
    global: {
      colorset: "custom", labelColor: "#ffffff", diceColor: "#000000",
      outlineColor: "#222222", edgeColor: "#111111", texture: "none",
      material: "auto", font: "Arial", system: "standard", systemSettings: { theme: "g" }
    },
    d8: { colorset: "gemstone", labelColor: "#ffcc00", systemSettings: { theme: "d8" } }
  };
  assert.deepEqual(flattenAppearance(map, "d8"), {
    colorset: "gemstone",
    foreground: "#ffcc00",
    background: "#000000",
    outline: "#222222",
    edge: "#111111",
    texture: "none",
    material: "auto",
    font: "Arial",
    system: "standard",
    systemSettings: { theme: "d8" }
  });
});

test("flattenAppearance falls back to global and then to defaults", () => {
  const global = flattenAppearance({ global: { colorset: "marble", labelColor: "" } }, "d6");
  assert.equal(global.colorset, "marble");
  assert.equal(global.foreground, "#FFFFFF", "empty strings fall back");

  const empty = flattenAppearance(null, "d4");
  assert.equal(empty.colorset, "custom");
  assert.equal(empty.background, "#000000");
  assert.equal(empty.system, "standard");
  assert.deepEqual(empty.systemSettings, {});
});

test("diceOwner prefers the user assigned the actor as their character", () => {
  const actor = { id: "a1", ownership: {}, hasPlayerOwner: true };
  const player = { id: "u1", isGM: false, character: { id: "a1" } };
  const other = { id: "u2", isGM: false, character: null };
  assert.equal(diceOwner(actor, { users: userCollection([gm, player, other]), ownershipLevels: LEVELS }), player);
});

test("diceOwner falls back to a sole non-GM owner", () => {
  const actor = { id: "a1", ownership: { default: 0, u2: 3 }, hasPlayerOwner: true };
  const owner = { id: "u2", isGM: false, character: null };
  assert.equal(diceOwner(actor, { users: userCollection([gm, owner]), ownershipLevels: LEVELS }), owner);
});

test("diceOwner counts named non-GM owners, not the default level", () => {
  const actor = { id: "a1", ownership: { default: 3, u2: 3 }, hasPlayerOwner: true };
  const owner = { id: "u2", isGM: false, character: null };
  assert.equal(diceOwner(actor, { users: userCollection([gm, owner]), ownershipLevels: LEVELS }), owner);
});

test("diceOwner leaves ambiguous player ownership alone", () => {
  const actor = { id: "a1", ownership: { u1: 3, u2: 3 }, hasPlayerOwner: true };
  const users = userCollection([
    gm,
    { id: "u1", isGM: false, character: null },
    { id: "u2", isGM: false, character: null }
  ]);
  assert.equal(diceOwner(actor, { users, ownershipLevels: LEVELS }), null);
});

test("diceOwner gives an NPC's dice to the active GM", () => {
  const actor = { id: "npc", ownership: { default: 0 }, hasPlayerOwner: false };
  assert.equal(diceOwner(actor, { users: userCollection([gm], gm), ownershipLevels: LEVELS }), gm);
  assert.equal(diceOwner(null, { users: userCollection([gm]), ownershipLevels: LEVELS }), null);
});

/** Minimal stand-in for a Foundry User document's flag API. */
function fakeUser(flags = {}, { isGM = false } = {}) {
  const store = structuredClone(flags);
  const user = {
    isGM,
    flags: store,
    writes: 0,
    getFlag(scope, key) { return store[scope]?.[key]; },
    async setFlag(scope, key, value) { user.writes++; store[scope] ??= {}; store[scope][key] = value; },
    async unsetFlag(scope, key) { user.writes++; delete store[scope]?.[key]; }
  };
  return user;
}

test("mutePlayerDice strips audio and special effects but keeps appearance", async () => {
  const user = fakeUser({
    "dice-so-nice": {
      settings: { sounds: true, soundsVolume: 0.5, hideAfterRoll: true, scale: 75 },
      appearance: { global: { diceColor: "#ff0000", texture: "marble", font: "Lato" } },
      sfxList: [{ onResult: "1", specialEffect: "PlayAnimationBright" }]
    }
  });

  assert.equal(await mutePlayerDice(user), true);
  assert.deepEqual(user.flags["dice-so-nice"].settings, {
    sounds: false, soundsVolume: 0, hideAfterRoll: true, scale: 75
  }, "other preferences survive the mute");
  assert.deepEqual(user.flags["dice-so-nice"].appearance, {
    global: { diceColor: "#ff0000", texture: "marble", font: "Lato" }
  }, "appearance is never touched");
  assert.equal(user.flags["dice-so-nice"].sfxList, undefined, "special effects are cleared");
});

test("mutePlayerDice leaves GMs and already-muted players alone", async () => {
  const gm = fakeUser({ "dice-so-nice": { settings: { sounds: true } } }, { isGM: true });
  assert.equal(await mutePlayerDice(gm), false);
  assert.equal(gm.writes, 0);

  const muted = fakeUser({ "dice-so-nice": { settings: { sounds: false, soundsVolume: 0 }, sfxList: [] } });
  assert.equal(await mutePlayerDice(muted), false);
  assert.equal(muted.writes, 0);
});

test("hideSpecialEffectsTab removes the sfx navigation entry and panel", () => {
  const removed = [];
  const nodes = [{ name: "nav" }, { name: "panel" }];
  const element = {
    querySelectorAll(selector) {
      assert.equal(selector, '[data-group="dsn-main"][data-tab="sfx"]');
      return nodes.map(node => ({ remove: () => removed.push(node.name) }));
    }
  };

  hideSpecialEffectsTab(element);
  assert.deepEqual(removed, ["nav", "panel"]);
  assert.doesNotThrow(() => hideSpecialEffectsTab(null));
});
