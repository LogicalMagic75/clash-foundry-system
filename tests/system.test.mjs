import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, readJSON, readText, referencedTemplates, walk } from "./helpers.mjs";
import { SYS } from "../module/constants.mjs";

const manifest = readJSON("system.json");

function exists(relativePath) {
  return existsSync(path.join(ROOT, relativePath));
}

function git(args) {
  return spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
}

test("the system manifest is well formed", () => {
  assert.equal(manifest.id, "clash-system");
  assert.equal(manifest.id, SYS, "module/constants.mjs must match the manifest id");
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.ok(manifest.title && manifest.description);
  assert.ok(Array.isArray(manifest.authors) && manifest.authors.length > 0);
  assert.match(manifest.compatibility?.minimum ?? "", /^14(\.|$)/, "the system targets V14 only");
  assert.match(manifest.compatibility?.verified ?? "", /^14(\.|$)/);
  assert.equal(typeof manifest.socket, "boolean");
  // Runtime contracts that static code does not otherwise prove.
  assert.equal(manifest.socket, true, "the socket relay needs the manifest socket flag");
  assert.equal(manifest.primaryTokenAttribute, "burn", "the token bar reads system.burn");
});

test("the manifest points at files that exist", () => {
  for (const modulePath of manifest.esmodules ?? []) assert.ok(exists(modulePath), `missing ${modulePath}`);
  for (const stylePath of manifest.styles ?? []) assert.ok(exists(stylePath), `missing ${stylePath}`);
  for (const language of manifest.languages ?? []) assert.ok(exists(language.path), `missing ${language.path}`);
  for (const media of manifest.media ?? []) {
    const asset = media.url.replace(/^systems\/clash-system\//, "");
    assert.ok(exists(asset), `missing media asset ${media.url}`);
  }
});

test("declared actor and item types have data models", () => {
  assert.deepEqual(Object.keys(manifest.documentTypes?.Actor ?? {}).sort(), ["character", "npc"]);
  assert.deepEqual(Object.keys(manifest.documentTypes?.Item ?? {}).sort(), ["equipment", "skill"]);
});

test("every declared compendium has a matching source file", () => {
  const packs = manifest.packs ?? [];
  assert.ok(packs.length > 0);
  assert.equal(new Set(packs.map(pack => pack.name)).size, packs.length, "duplicate pack names");

  for (const pack of packs) {
    const source = readJSON(`packs-src/${pack.name}.json`);
    assert.equal(source.type, pack.type, `packs-src/${pack.name}.json type does not match the manifest`);
  }

  const sourcePacks = readdirSync(path.join(ROOT, "packs-src"))
    .filter(file => file.endsWith(".json"))
    .map(file => path.basename(file, ".json"))
    .sort();
  assert.deepEqual(sourcePacks, packs.map(pack => pack.name).sort(), "packs-src and manifest disagree");

  const folded = new Set((manifest.packFolders ?? []).flatMap(folder => folder.packs ?? []));
  for (const pack of packs) assert.ok(folded.has(pack.name), `${pack.name} is not in a pack folder`);
});

test("compiled packs are complete once packs/ has been built", t => {
  const packs = manifest.packs ?? [];
  if (!packs.some(pack => existsSync(path.join(ROOT, pack.path)))) {
    t.skip("packs/ is build output; run npm run build:packs first");
    return;
  }
  for (const pack of packs) {
    const dir = path.join(ROOT, pack.path);
    assert.ok(existsSync(dir), `missing pack folder ${pack.path}`);
    const files = readdirSync(dir);
    assert.ok(files.includes("CURRENT"), `${pack.path} is not compiled (no CURRENT)`);
    assert.ok(files.some(file => file.endsWith(".ldb")), `${pack.path} has no LevelDB data`);
  }
});

test("every template referenced by code or a partial exists", () => {
  const missing = [];
  for (const [template, files] of referencedTemplates()) {
    if (!exists(template)) missing.push(`${template} (${[...files].join(", ")})`);
  }
  assert.deepEqual(missing, []);
});

test("every template file is referenced by code or a partial", () => {
  const referenced = referencedTemplates();
  const orphans = walk("templates").filter(file => file.endsWith(".hbs") && !referenced.has(file));
  assert.deepEqual(orphans, []);
});

test("the documentation map points at real files", () => {
  assert.ok(exists("AGENTS.md"), "AGENTS.md is missing");
  const agents = readText("AGENTS.md");
  const documented = new Set([...agents.matchAll(/`(docs\/[^`]+)`/g)].map(match => match[1]));
  assert.ok(documented.size >= 4, "AGENTS.md documentation map is incomplete");
  for (const doc of documented) assert.ok(exists(doc), `AGENTS.md points at missing ${doc}`);
});

test("the authority documents are tracked by git and not ignored", t => {
  const repo = git(["rev-parse", "--is-inside-work-tree"]);
  if (repo.status !== 0) {
    t.skip("not a git checkout");
    return;
  }

  const ignoreCheck = git(["check-ignore", "docs/clash-rules-reference.md"]);
  assert.equal(ignoreCheck.status, 1, "docs/ must not be git-ignored");

  const agents = readText("AGENTS.md");
  const documentation = new Set([...agents.matchAll(/`(docs\/[^`]+)`/g)].map(match => match[1]));
  for (const file of ["AGENTS.md", ...documentation]) {
    const tracked = git(["ls-files", "--error-unmatch", file]);
    assert.equal(tracked.status, 0, `${file} is not tracked by git`);
  }
});

test("the rules PDF is present and non-trivial", () => {
  const pdf = "docs/CASH_CoreRules.v1RELEASE.pdf";
  assert.ok(exists(pdf), "Core Rules PDF is missing");
  assert.ok(statSync(path.join(ROOT, pdf)).size > 1_000_000, "Core Rules PDF looks truncated");
});

test("the test suite itself is discoverable", () => {
  const tests = walk("tests").filter(file => file.endsWith(".test.mjs"));
  assert.ok(tests.length >= 4, `expected at least four test files, found ${tests.length}`);
});
