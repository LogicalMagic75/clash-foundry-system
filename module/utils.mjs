/**
 * Small runtime-independent helpers shared across the CLASH apps.
 */

/**
 * Run async card work in order, one job at a time per key.
 *
 * A rejected job does not stop the next one: the chain continues from a
 * caught promise, and the queue entry is removed once it is the last job.
 * @param {Map<string, Promise>} queue  The per-caller queue.
 * @param {string} key
 * @param {() => Promise<*>} work
 * @returns {Promise<*>}  The result of `work`.
 */
export async function serialize(queue, key, work) {
  const previous = queue.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(work);
  queue.set(key, next);
  try {
    return await next;
  } finally {
    if (queue.get(key) === next) queue.delete(key);
  }
}

/**
 * Claim a keyed guard, returning its release function, or null when another
 * run already holds the key. The caller releases in a `finally` block.
 * @param {Set<string>} guard
 * @param {string} key
 * @returns {(() => void)|null}
 */
export function acquire(guard, key) {
  if (guard.has(key)) return null;
  guard.add(key);
  return () => guard.delete(key);
}

/**
 * Build localized select options from a config record.
 * @param {Record<string, string>} record  Value -> localization key.
 * @param {string} current               The selected value.
 * @returns {{value: string, label: string, selected: boolean}[]}
 */
export function selectOptions(record, current) {
  return Object.entries(record).map(([value, label]) => ({
    value,
    label: game.i18n.localize(label),
    selected: value === current
  }));
}

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#x27;" };

/**
 * Escape HTML special characters for safe inline markup interpolation.
 * Delegates to `foundry.utils.escapeHTML` in Foundry and falls back to an
 * identical replacement in headless Node tests.
 * @param {*} value
 * @returns {string}
 */
export function escapeHTML(value) {
  if (typeof globalThis.foundry?.utils?.escapeHTML === "function") {
    return globalThis.foundry.utils.escapeHTML(value);
  }
  return String(value ?? "").replace(/[&<>"']/g, ch => HTML_ESCAPES[ch]);
}
