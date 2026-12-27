import test from "node:test";
import assert from "node:assert/strict";
import { i18nKeys, readText, walk } from "./helpers.mjs";
import { shouldSpotlightCard } from "../module/high-stakes.mjs";

/**
 * Static contract checks for things the Foundry runtime normally enforces:
 * socket payloads must have a listener, and localization keys assembled at
 * runtime must still exist in `lang/en.json`.
 */

const MODULES = () => walk("module").filter(file => file.endsWith(".mjs"));

/** Payload `type` values passed to `game.socket.emit(...)`. */
function socketEmitTypes() {
  const types = new Set();
  for (const file of MODULES()) {
    const text = readText(file);
    for (const match of text.matchAll(/game\.socket\.emit\(/g)) {
      const nearby = text.slice(match.index, match.index + 600);
      const type = /type:\s*"([^"]+)"/.exec(nearby);
      if (type) types.add(type[1]);
    }
  }
  return types;
}

/** Payload `type` values compared in socket listeners. */
function socketHandlerTypes() {
  const types = new Set();
  for (const file of MODULES()) {
    for (const match of readText(file).matchAll(/data\??\.type\s*(?:===|!==|==|!=)\s*"([^"]+)"/g)) {
      types.add(match[1]);
    }
  }
  return types;
}

test("every emitted socket payload type has a listener", () => {
  const emitted = socketEmitTypes();
  const handled = socketHandlerTypes();
  assert.ok(emitted.size > 0, "no socket payloads found");
  assert.deepEqual([...emitted].filter(type => !handled.has(type)), []);
});

test("every dynamically assembled localization key family is defined", () => {
  const defined = i18nKeys();
  const missing = [];

  for (const tab of ["main", "status", "gear", "advancement", "bio"]) {
    if (!defined.has(`CLASH.Tabs.${tab}`)) missing.push(`CLASH.Tabs.${tab}`);
  }
  for (const operation of ["create", "update", "delete"]) {
    if (!defined.has(`CLASH.Permission.Operation.${operation}`)) {
      missing.push(`CLASH.Permission.Operation.${operation}`);
    }
  }

  const errorFiles = [
    ["module/creation.mjs", "CLASH.Creation.Errors"],
    ["module/npc-creation.mjs", "CLASH.NpcCreation.Errors"]
  ];
  for (const [file, prefix] of errorFiles) {
    for (const match of readText(file).matchAll(/key:\s*"([^"]+)"/g)) {
      if (!defined.has(`${prefix}.${match[1]}`)) missing.push(`${prefix}.${match[1]}`);
    }
  }

  assert.deepEqual(missing, []);
});

test("High-Stakes Spotlight only forces public on combat and roll card types", () => {
  for (const card of [
    "roll", "attack", "result", "group", "group-result", "treatment",
    "multi-defense", "multi-defense-result", "called-clash", "called-clash-result"
  ]) {
    assert.equal(shouldSpotlightCard(card), true, `${card} should be spotlighted`);
  }
  for (const card of [
    "secret", "training", "training-result", "skill-request", "initiative",
    "death", "restoration", "rest", "shine", "item", "breakthrough",
    null, undefined, ""
  ]) {
    assert.equal(shouldSpotlightCard(card), false, `${String(card)} must not be forced public`);
  }
});
