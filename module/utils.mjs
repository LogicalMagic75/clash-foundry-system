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
