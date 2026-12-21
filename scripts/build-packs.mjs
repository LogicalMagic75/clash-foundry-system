/**
 * Compile compendium packs from packs-src/*.json authoring files into
 * LevelDB packs under packs/.
 *
 * Each packs-src/<name>.json contains { "type": "<documentCollection>", "documents": [...] }.
 * Document _ids are generated deterministically from names so rebuilds are stable.
 *
 * Usage: npm run build:packs
 */
import { compilePack } from "@foundryvtt/foundryvtt-cli";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "packs-src");
const OUT = path.join(ROOT, "packs");

/** Map compendium document collection name -> _key prefix. */
const COLLECTIONS = {
  Item: "items",
  Actor: "actors",
  JournalEntry: "journal"
};

/**
 * Deterministic 16-character alphanumeric id from a seed string.
 * An explicit `_id` in packs-src is always preserved. Before renaming a
 * document, or referencing it from another document, give it an explicit
 * `_id`: otherwise its id is derived from its current name and changes.
 */
function makeId(seed) {
  const hash = createHash("sha256").update(seed).digest("base64").replace(/[^a-zA-Z0-9]/g, "");
  return hash.slice(0, 16);
}

/** Ensure ids on embedded collections (actor items, journal pages). */
function prepareDocument(doc, collection, packName) {
  doc._id ??= makeId(`${packName}.${doc.name}`);
  doc._key = `!${COLLECTIONS[collection]}!${doc._id}`;
  doc.ownership ??= { default: 0 };
  doc.flags ??= {};
  doc.sort ??= 0;

  if (collection === "Actor") {
    doc.items ??= [];
    for (const item of doc.items) {
      item._id ??= makeId(`${packName}.${doc.name}.${item.name}`);
      item._key = `!actors.items!${doc._id}.${item._id}`;
      item.ownership ??= { default: 0 };
      item.flags ??= {};
      item.sort ??= 0;
      item.effects ??= [];
    }
    doc.effects ??= [];
  }
  if (collection === "Item") {
    doc.effects ??= [];
  }
  if (collection === "JournalEntry") {
    doc.pages ??= [];
    let sort = 0;
    for (const page of doc.pages) {
      page._id ??= makeId(`${packName}.${doc.name}.${page.name}`);
      page._key = `!journal.pages!${doc._id}.${page._id}`;
      page.type ??= "text";
      page.title ??= { show: true, level: 1 };
      page.text ??= {};
      page.text.format ??= 1;
      page.sort = sort += 100000;
      page.ownership ??= { default: -1 };
      page.flags ??= {};
    }
  }
  return doc;
}

async function buildPack(file) {
  const packName = path.basename(file, ".json");
  const { type, documents } = JSON.parse(await readFile(path.join(SRC, file), "utf8"));
  if (!COLLECTIONS[type]) throw new Error(`Unknown collection type "${type}" in ${file}`);

  const tmp = path.join(ROOT, ".packs-tmp", packName);
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });

  for (const doc of documents) {
    prepareDocument(doc, type, packName);
    const filename = `${doc.name.replace(/[^a-zA-Z0-9]/g, "_")}_${doc._id}.json`;
    await writeFile(path.join(tmp, filename), JSON.stringify(doc, null, 2));
  }

  const dest = path.join(OUT, packName);
  await rm(dest, { recursive: true, force: true });
  await compilePack(tmp, dest, { log: true });
  console.log(`Compiled ${documents.length} documents into packs/${packName}`);
}

const files = (await readdir(SRC)).filter(f => f.endsWith(".json"));
for (const file of files) await buildPack(file);
await rm(path.join(ROOT, ".packs-tmp"), { recursive: true, force: true });
console.log("All packs compiled.");
