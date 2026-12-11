import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { ROOT, readJSON, readText, walk } from "./helpers.mjs";

test("every module and build script parses", () => {
  const files = [...walk("module"), ...walk("scripts")].filter(file => file.endsWith(".mjs"));
  assert.ok(files.length >= 10, `expected the full module tree, found ${files.length} files`);

  for (const file of files) {
    const result = spawnSync(process.execPath, ["--check", path.join(ROOT, file)], { encoding: "utf8" });
    assert.equal(result.status, 0, `${file}\n${result.stderr}`);
  }
});

test("all tracked JSON files parse", () => {
  const files = [
    "package.json",
    "system.json",
    "lang/en.json",
    ...walk("packs-src").filter(file => file.endsWith(".json"))
  ];
  for (const file of files) assert.doesNotThrow(() => readJSON(file), `${file} is not valid JSON`);
});

test("the code does not use the legacy APIs AGENTS.md forbids", () => {
  const forbidden = [
    { pattern: /from\s+["']jquery["']/, label: "jQuery import" },
    { pattern: /(?<![\w.])renderTemplate\s*\(/, label: "bare renderTemplate() call" },
    { pattern: /\bnew\s+(?:FormApplication|ActorSheet|ItemSheet|Dialog)\b/, label: "legacy application class" },
    { pattern: /\bextends\s+(?:FormApplication|ActorSheet|ItemSheet)\b/, label: "legacy sheet base class" },
    { pattern: /\bMeasuredTemplate\b/, label: "deprecated MeasuredTemplate API" },
    { pattern: /["'](?:-=|==)[A-Za-z]/, label: "removed update operator string" }
  ];

  const violations = [];
  for (const file of walk("module").filter(file => file.endsWith(".mjs"))) {
    const lines = readText(file).split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const rule of forbidden) {
        if (rule.pattern.test(line)) violations.push(`${file}:${index + 1} ${rule.label}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(violations, []);
});

test("sheet classes use the ApplicationV2 framework", () => {
  const sheetFiles = ["module/apps/actor-sheet.mjs", "module/apps/item-sheet.mjs"];
  for (const file of sheetFiles) {
    const text = readText(file);
    assert.match(text, /HandlebarsApplicationMixin\s*\(\s*(?:Actor|Item)SheetV2\s*\)/, `${file} is not an AppV2 sheet`);
    assert.match(text, /static\s+PARTS\s*=/, `${file} does not declare PARTS`);
  }
});

test("chat hooks use renderChatMessageHTML", () => {
  const chat = readText("module/chat.mjs");
  assert.match(chat, /Hooks\.on\(\s*["']renderChatMessageHTML["']/);
  assert.ok(!/Hooks\.on\(\s*["']renderChatMessage["']/.test(chat), "renderChatMessage is deprecated in V14");
});
