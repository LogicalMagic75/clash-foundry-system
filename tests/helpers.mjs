/**
 * Shared helpers for the CLASH test suite.
 *
 * The tests are intentionally dependency-free: they run with `node --test`
 * and never load Foundry. Anything that needs the Foundry runtime (documents,
 * sheets, dialogs) is verified by an in-world playtest instead.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import url from "node:url";

export const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

/** Read and parse a JSON file relative to the repository root. */
export function readJSON(relativePath) {
  return JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
}

/** Read a UTF-8 text file relative to the repository root. */
export function readText(relativePath) {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

/**
 * Recursively list files under a directory (relative to the repository root).
 * Generated and third-party folders are skipped.
 * @param {string} relativeDir
 * @returns {string[]} POSIX-style paths relative to the repository root
 */
export function walk(relativeDir) {
  const files = [];
  const visit = dir => {
    for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      if (["node_modules", ".git", "packs", ".packs-tmp"].includes(entry.name)) continue;
      const child = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) visit(child);
      else files.push(child);
    }
  };
  visit(relativeDir);
  return files;
}

/** Flatten a nested localization object into a set of dotted keys. */
export function flattenKeys(object, prefix = "") {
  const keys = [];
  for (const [key, value] of Object.entries(object)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) keys.push(...flattenKeys(value, full));
    else keys.push(full);
  }
  return keys;
}

/** All localization keys defined in `lang/en.json`. */
export function i18nKeys() {
  return new Set(flattenKeys(readJSON("lang/en.json")));
}

/**
 * Localization keys quoted in JavaScript or Handlebars.
 * Only literal keys are collected; `CLASH.attributes` style property reads
 * are code, not localization keys.
 * @returns {Map<string, Set<string>>} key -> files that use it
 */
export function quotedLocalizationKeys() {
  const usage = new Map();
  for (const file of [...walk("module"), ...walk("templates")]) {
    if (!/\.(mjs|hbs)$/.test(file)) continue;
    const text = readText(file);
    for (const match of text.matchAll(/["'](CLASH\.[A-Za-z0-9_.]+)["']/g)) {
      const key = match[1];
      if (!usage.has(key)) usage.set(key, new Set());
      usage.get(key).add(file);
    }
  }
  return usage;
}

/**
 * Every `templates/...hbs` path referenced from module code or another template.
 *
 * Paths are usually built as `` `systems/${SYS}/templates/...` ``, so match the
 * stable `templates/...hbs` suffix instead of requiring a fully literal string.
 * @returns {Map<string, Set<string>>} path -> files that reference it
 */
export function referencedTemplates() {
  const usage = new Map();
  for (const file of [...walk("module"), ...walk("templates")]) {
    if (!/\.(mjs|hbs)$/.test(file)) continue;
    const text = readText(file);
    for (const match of text.matchAll(/templates\/[A-Za-z0-9_./-]+\.hbs/g)) {
      const template = match[0];
      if (!usage.has(template)) usage.set(template, new Set());
      usage.get(template).add(file);
    }
  }
  return usage;
}
