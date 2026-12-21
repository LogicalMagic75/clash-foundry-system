/**
 * Register hotbar hooks.
 *
 * Foundry's default behavior for dropping an Item on the hotbar is to create a
 * macro that only toggles the item sheet. A Skill belongs to an Actor, though,
 * so its macro should roll the skill instead.
 */
import { SYS } from "./constants.mjs";

export function registerHotbarHooks() {
  Hooks.on("hotbarDrop", (hotbar, data, slot) => {
    const item = resolveDroppedItem(data);
    if (item?.type !== "skill" || item.parent?.documentName !== "Actor") return;

    createSkillMacro(item)
      .then(macro => macro && game.user.assignHotbarMacro(macro, slot))
      .catch(err => console.error(`${SYS} | Failed to create a Skill macro`, err));

    // Suppress Foundry's default "toggle sheet" macro.
    return false;
  });
}

/**
 * Resolve a dropped Item synchronously from its drag data.
 *
 * The `hotbarDrop` hook must decide before Foundry's default handler runs, so it
 * cannot await `Item.fromDropData`. Items dragged from an Actor sheet carry a
 * UUID that can be walked synchronously instead. Compendium drops (and any
 * other drop that does not resolve to an owned Item) fall back to the default.
 * @param {object} data  The drag event data.
 * @returns {Item|null}
 */
function resolveDroppedItem(data) {
  if (data?.type !== "Item" || !data.uuid) return null;
  const parsed = foundry.utils.parseUuid(data.uuid);
  if (!parsed?.collection) return null;
  if (parsed.collection instanceof foundry.documents.collections.CompendiumCollection) return null;

  let doc = parsed.collection.get(parsed.primaryId ?? parsed.id);
  const embedded = parsed.embedded ?? [];
  for (let i = 0; doc && i < embedded.length; i += 2) {
    const [documentName, id] = [embedded[i], embedded[i + 1]];
    // A TokenDocument exposes its synthetic Actor as a property, not an embedded collection.
    doc = documentName === "Actor" ? doc.actor : doc.getEmbeddedDocument(documentName, id);
  }
  return doc?.documentName === "Item" ? doc : null;
}

/**
 * Create (or reuse) a script macro which rolls a Skill for its Actor.
 * @param {Item} item  The Skill item.
 * @returns {Promise<Macro|null>}
 */
async function createSkillMacro(item) {
  const actor = item.parent;
  // A token actor's Item UUID cannot be resolved later, but its Token UUID can.
  const actorUuid = actor.token?.uuid ?? actor.uuid;
  const command = [
    `const doc = await fromUuid(${JSON.stringify(actorUuid)});`,
    `const actor = doc?.actor ?? doc;`,
    `const skill = actor?.items.get(${JSON.stringify(item.id)});`,
    `if ( !skill ) return ui.notifications.warn(game.i18n.localize("CLASH.Warn.SkillMissing"));`,
    `if ( !skill.system.isRollable ) return ui.notifications.info(game.i18n.localize("CLASH.Warn.EmpowerNotRollable"));`,
    `await game.clash.ClashRoller.performAction(actor, { skill });`
  ].join("\n");

  // Reuse a matching macro the user can update instead of piling up duplicates.
  const existing = game.macros.find(macro =>
    macro.command === command && macro.canUserModify(game.user, "update"));
  if (existing) return existing;

  return Macro.implementation.create({
    name: `${actor.name}: ${item.name}`,
    type: "script",
    img: item.img,
    command
  });
}
