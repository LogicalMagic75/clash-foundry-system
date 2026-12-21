/**
 * Freeze compendium document ids into packs-src/*.json.
 *
 * An id is written once for each document, embedded item and journal page, in
 * place, so the hand formatting of the source files is preserved. Existing ids
 * are left alone: the command is idempotent and safe to run after adding new
 * documents. Once an id is frozen, renaming the document no longer changes it.
 *
 * Usage: npm run freeze:ids
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import url from "node:url";
import { makeId } from "./pack-id.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "packs-src");

/** Every object that gets a document id, in JSON property order. */
function entriesFor(packName, data) {
  const entries = [];
  for (const doc of data.documents) {
    entries.push({ object: doc, seed: `${packName}.${doc.name}` });
    for (const item of doc.items ?? []) {
      entries.push({ object: item, seed: `${packName}.${doc.name}.${item.name}` });
    }
    for (const page of doc.pages ?? []) {
      entries.push({ object: page, seed: `${packName}.${doc.name}.${page.name}` });
    }
  }
  return entries;
}

/**
 * Insert a `_id` before each object's leading `name` key.
 * @param {string} text
 * @param {(string|null)[]} ids  One entry per `name` key, or null to leave it.
 * @returns {string}
 */
function injectIds(text, ids) {
  const positions = [...text.matchAll(/(?<!\\)"name"\s*:/g)].map(match => match.index);
  if (positions.length !== ids.length) {
    throw new Error(`expected ${ids.length} name keys, found ${positions.length}`);
  }

  const insertions = [];
  for (const [index, id] of ids.entries()) {
    if (!id) continue;
    const at = positions[index];
    const before = text.slice(text.lastIndexOf("\n", at) + 1, at);
    // Multi-line objects put "name" at the start of its own line; compact
    // inline objects (some embedded items) share the line with other keys.
    const value = before.trim() === ""
      ? `"_id": "${id}",\n${before}`
      : `"_id": "${id}", `;
    insertions.push({ at, value });
  }

  let output = text;
  for (const { at, value } of insertions.sort((a, b) => b.at - a.at)) {
    output = output.slice(0, at) + value + output.slice(at);
  }
  return output;
}

const files = (await readdir(SRC)).filter(file => file.endsWith(".json")).sort();
let frozen = 0;

for (const file of files) {
  const packName = path.basename(file, ".json");
  const text = await readFile(path.join(SRC, file), "utf8");
  const entries = entriesFor(packName, JSON.parse(text));
  const existing = entries.map(({ object }) => object._id ?? null);
  const wanted = entries.map(({ object, seed }) => object._id ?? makeId(seed));
  const toInsert = existing.map((id, index) => id === null ? wanted[index] : null);
  const output = injectIds(text, toInsert);

  // Prove the result parses and every object kept (or got) the expected id
  // before touching the source file.
  entriesFor(packName, JSON.parse(output)).forEach(({ object }, index) => {
    if (object._id !== wanted[index]) throw new Error(`${file}: id mismatch at object ${index}`);
  });
  if (output !== text) await writeFile(path.join(SRC, file), output);
  frozen += existing.filter(id => id === null).length;
  console.log(`${file}: ${existing.filter(id => id === null).length} id(s) frozen`);
}

console.log(`Frozen ${frozen} compendium id(s).`);
