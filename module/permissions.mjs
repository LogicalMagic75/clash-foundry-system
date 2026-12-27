/**
 * GM approval for skill and attribute changes made outside training or
 * character creation.
 *
 * Foundry applies document changes immediately, so a player's change is
 * cancelled in the document lifecycle hook and re-posted to the GM as a
 * whispered chat card. The GM approves or denies it; approval re-applies the
 * change with GM permissions.
 */

import { SYS } from "./constants.mjs";
const TEMPLATE = `systems/${SYS}/templates/chat/skill-request-card.hbs`;

/** The attribute update paths a GM may approve. */
export const ATTRIBUTE_PATHS = [
  "system.attributes.force",
  "system.attributes.resilience",
  "system.attributes.deftness",
  "system.attributes.reason",
  "system.attributes.will",
  "system.attributes.acuity"
];

/** Skill fields that need GM approval when changed outside training/creation. */
export const SKILL_GATED_PATHS = [
  "name",
  "system.level",
  "system.attribute",
  "system.type",
  "system.range",
  "system.source",
  "system.trainable"
];

/** Localization keys for the fields shown on a request card. */
const PATH_LABELS = {
  name: "CLASH.Skill.Name",
  "system.level": "CLASH.Skill.Level",
  "system.attribute": "CLASH.Skill.Attribute",
  "system.type": "CLASH.Skill.Type",
  "system.range": "CLASH.Skill.Range",
  "system.source": "CLASH.Skill.Source",
  "system.trainable": "CLASH.Advancement.Trainable"
};

/**
 * Whether an object has a dotted property path.
 * @param {object} object
 * @param {string} path
 * @returns {boolean}
 */
export function hasPath(object, path) {
  let value = object;
  for (const part of path.split(".")) {
    if (value === null || typeof value !== "object" || !(part in value)) return false;
    value = value[part];
  }
  return true;
}

/**
 * Read a dotted property path.
 * @param {object} object
 * @param {string} path
 * @returns {*}
 */
export function getPath(object, path) {
  return path.split(".").reduce((value, part) => value?.[part], object);
}

/**
 * Write a dotted property path, creating intermediate objects.
 * @param {object} object
 * @param {string} path
 * @param {*} value
 * @returns {object}
 */
export function setPath(object, path, value) {
  const parts = path.split(".");
  let cursor = object;
  for (const part of parts.slice(0, -1)) cursor = cursor[part] ??= {};
  cursor[parts.at(-1)] = value;
  return object;
}

/**
 * Copy only the given dotted paths from one object into a new one.
 * @param {object} source
 * @param {string[]} paths
 * @returns {object}
 */
export function pickPaths(source, paths) {
  const result = {};
  for (const path of paths) {
    if (hasPath(source, path)) setPath(result, path, getPath(source, path));
  }
  return result;
}

/**
 * The gated skill fields present in an update payload.
 * @param {object} changed
 * @returns {string[]}
 */
export function gatedSkillPaths(changed) {
  return SKILL_GATED_PATHS.filter(path => hasPath(changed, path));
}

/**
 * The attribute paths present in an actor update payload.
 * @param {object} changed
 * @returns {string[]}
 */
export function gatedAttributePaths(changed) {
  const attributes = changed?.system?.attributes;
  if (!attributes || typeof attributes !== "object") return [];
  return Object.keys(attributes)
    .filter(key => attributes[key] !== undefined)
    .map(key => `system.attributes.${key}`);
}

/**
 * Whether a change may commit without asking the GM.
 * @param {object} options
 * @param {boolean} [options.isGM]
 * @param {boolean} [options.creationMode]  The actor is still being created.
 * @param {object} [options.options]        Document update options.
 * @returns {boolean}
 */
export function isAuthorizedChange({ isGM = false, creationMode = false, options = {} } = {}) {
  return isGM || creationMode || options?.clashAuthorized === true;
}

/**
 * The actor's character-creation mode flag.
 * @param {Actor} actor
 * @returns {boolean}
 */
export function inCreationMode(actor) {
  return actor?.getFlag?.(SYS, "creationMode") === true;
}

/* -------------------------------------------- */
/*  Request cards                               */
/* -------------------------------------------- */

/** Localized label for a changed path. */
function pathLabel(path) {
  if (path.startsWith("system.attributes.")) {
    return game.i18n.localize(`CLASH.Attribute.${path.split(".").pop()}`);
  }
  return game.i18n.localize(PATH_LABELS[path] ?? path);
}

/** Human-readable old -> new rows for a set of paths. */
function changeRows(source, changed, paths) {
  return paths.map(path => ({
    label: pathLabel(path),
    from: String(getPath(source, path) ?? "—"),
    to: String(getPath(changed, path) ?? "—")
  }));
}

/** Only the fields a skill may be created with through an approval card. */
export function sanitizeSkillData(data, fallback = {}) {
  const system = data?.system ?? {};
  const fb = fallback ?? {};
  return {
    name: String(data?.name ?? fb.name ?? game.i18n.localize("CLASH.Skill.New")),
    type: "skill",
    img: data?.img ?? fb.img,
    system: {
      level: system.level ?? fb.level ?? 2,
      attribute: system.attribute ?? fb.attribute ?? "force",
      type: system.type ?? fb.type ?? "other",
      range: system.range ?? fb.range ?? "adjacent",
      source: system.source ?? fb.source ?? "mundane",
      description: system.description ?? fb.description ?? "",
      success: false,
      breakthrough: false,
      trainable: false
    }
  };
}

/**
 * Whisper a GM approval card for a cancelled change.
 * @param {object} request
 * @param {Actor} request.actor
 * @param {Item|null} [request.item]
 * @param {"create"|"update"|"delete"} request.operation
 * @param {object} [request.data]    Sanitized data to apply on approval.
 * @param {object[]} [request.rows]  Display rows `{ label, from, to }`.
 * @returns {Promise<ChatMessage|null>}
 */
export async function requestGMApproval({ actor, item = null, operation, data = {}, rows = [] }) {
  const gmIds = game.users.filter(user => user.isGM).map(user => user.id);
  if (!gmIds.length) {
    ui.notifications.warn(game.i18n.localize("CLASH.Permission.NoGM"));
    return null;
  }

  const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, {
    title: game.i18n.localize("CLASH.Permission.Title"),
    actorName: actor.name,
    actorImg: actor.img,
    operationLabel: game.i18n.localize(`CLASH.Permission.Operation.${operation}`),
    itemName: item?.name ?? "",
    rows,
    approveLabel: game.i18n.localize("CLASH.Permission.Approve"),
    denyLabel: game.i18n.localize("CLASH.Permission.Deny")
  });

  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content,
    whisper: [...new Set([...gmIds, game.user.id])],
    flags: {
      [SYS]: {
        card: "skill-request",
        resolved: false,
        operation,
        actorUuid: actor.uuid,
        itemId: item?.id ?? null,
        requesterId: game.user.id,
        data
      }
    }
  });
}

/** Ask the GM to approve creating a skill. */
export async function requestSkillCreate(item, data) {
  const sanitized = sanitizeSkillData(data, {
    name: item.name,
    img: item.img,
    ...(item.system ?? {})
  });
  return requestGMApproval({
    actor: item.parent,
    item,
    operation: "create",
    data: sanitized,
    rows: [
      { label: game.i18n.localize("CLASH.Skill.Skill"), from: "", to: sanitized.name },
      { label: game.i18n.localize("CLASH.Skill.Attribute"), from: "", to: game.i18n.localize(`CLASH.Attribute.${sanitized.system.attribute}`) },
      { label: game.i18n.localize("CLASH.Skill.Level"), from: "", to: String(sanitized.system.level) }
    ]
  });
}

/** Ask the GM to approve changing gated skill fields. */
export async function requestSkillUpdate(item, changed) {
  const paths = gatedSkillPaths(changed);
  return requestGMApproval({
    actor: item.parent,
    item,
    operation: "update",
    data: pickPaths(changed, paths),
    rows: changeRows(item, changed, paths)
  });
}

/** Ask the GM to approve deleting a skill. */
export async function requestSkillDelete(item) {
  return requestGMApproval({
    actor: item.parent,
    item,
    operation: "delete",
    rows: [{
      label: game.i18n.localize("CLASH.Skill.Skill"),
      from: item.name,
      to: game.i18n.localize("CLASH.Permission.Deleted")
    }]
  });
}

/** Ask the GM to approve changing attribute dice. */
export async function requestAttributeUpdate(actor, changed) {
  const paths = gatedAttributePaths(changed);
  return requestGMApproval({
    actor,
    operation: "update",
    data: pickPaths(changed, paths),
    rows: changeRows(actor, changed, paths)
  });
}
