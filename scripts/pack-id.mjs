import { createHash } from "node:crypto";

/**
 * Deterministic 16-character alphanumeric id from a seed string.
 * @param {string} seed
 * @returns {string}
 */
export function makeId(seed) {
  const hash = createHash("sha256").update(seed).digest("base64").replace(/[^a-zA-Z0-9]/g, "");
  return hash.slice(0, 16);
}
