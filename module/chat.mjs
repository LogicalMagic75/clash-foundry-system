import { SYS } from "./constants.mjs";
import { ClashRoller } from "./apps/clash-roller.mjs";
import { CalledClash } from "./apps/called-clash.mjs";
import { MultiTargetDefense } from "./apps/multi-target-defense.mjs";
import { Training } from "./apps/training.mjs";
import { ATTRIBUTE_PATHS, pickPaths, SKILL_GATED_PATHS } from "./permissions.mjs";


/**
 * Wire interactive buttons on CLASH chat cards.
 */
export function registerChatHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const flags = message.flags?.[SYS];
    if (!flags) return;

    html.classList.add("clash-message");

    // Cards created during a High-Stakes Spotlight keep the Critical Stakes theme.
    if (flags.highStakes) {
      html.classList.add("clash-high-stakes");
      addHighStakesBanner(html);
    }

    // Remove GM-only controls for non-GMs.
    if (!game.user.isGM) {
      for (const el of html.querySelectorAll("[data-gm-only]")) el.remove();
    }

    // Disable already-consumed buttons.
    if (flags.card === "attack" && (flags.resolved || findResult(message.id))) {
      disable(html, "roll-defense", "CLASH.Chat.Resolved");
      disable(html, "resolve-opposition", "CLASH.Chat.Resolved");
    }
    if (flags.card === "group" && (flags.resolved || findResult(message.id))) {
      disable(html, "join-group", "CLASH.Chat.Resolved");
      disable(html, "resolve-group", "CLASH.Chat.Resolved");
    }
    if (flags.applied) {
      disable(html, "apply-injury", "CLASH.Chat.Applied");
      disable(html, "stabilize", "CLASH.Chat.Applied");
    }
    if (flags.successMarked) {
      disable(html, "mark-success", "CLASH.Chat.SuccessMarked");
    }
    if (flags.card === "training" && flags.completed) {
      disable(html, "start-training", "CLASH.Training.Completed");
    }
    if (flags.card === "skill-request" && flags.resolved) {
      for (const el of html.querySelectorAll('[data-clash-action="approve-skill"], [data-clash-action="deny-skill"]')) {
        el.remove();
      }
      const card = html.querySelector(".clash-card");
      if (card) {
        const status = document.createElement("p");
        status.className = "clash-request-status";
        status.textContent = game.i18n.localize(flags.approved ? "CLASH.Permission.Approved" : "CLASH.Permission.Denied");
        card.append(status);
      }
    }

    // Multi-target defense result: disable per-row Apply buttons once applied,
    // disable Apply All once every hit row has been applied, and hide attacker
    // Mark Success from viewers who do not own the attacker.
    if (flags.card === "multi-defense-result") {
      const applied = new Set(flags.appliedRows ?? []);
      for (const button of html.querySelectorAll('[data-clash-action="apply-multi-injury"]')) {
        if (applied.has(Number(button.dataset.rowIndex))) {
          button.disabled = true;
          button.classList.add("consumed");
          button.innerHTML = `<i class="fa-solid fa-check"></i> ${game.i18n.localize("CLASH.Chat.Applied")}`;
        }
      }
      const hits = (flags.rows ?? []).filter(row => row.severity > 0);
      if (hits.length > 0 && hits.every(row => applied.has(row.index))) {
        disable(html, "apply-all-multi-injury", "CLASH.Chat.Applied");
      }
      if (!flags.successMarked && flags.actorUuid && !canRollActor(flags.actorUuid)) {
        for (const button of html.querySelectorAll('[data-clash-action="mark-success"]')) button.remove();
      }
    }

    // Per-row Mark Success buttons on multi-row result cards.
    if (flags.card === "called-clash-result" || flags.card === "multi-defense-result") {
      const marked = new Set(flags.markedSuccessRows ?? []);
      for (const button of html.querySelectorAll('[data-clash-action="mark-row-success"]')) {
        const rowIndex = Number(button.dataset.rowIndex);
        const row = (flags.rows ?? []).find(entry => entry.index === rowIndex);
        if (marked.has(rowIndex)) {
          button.disabled = true;
          button.classList.add("consumed");
          button.innerHTML = `<i class="fa-solid fa-check"></i> ${game.i18n.localize("CLASH.Chat.SuccessMarked")}`;
        } else if (!row || !canRollActor(row.uuid)) {
          button.remove();
        }
      }
    }

    // Multi-target defense: lock rows that already have a defense, and hide
    // the button from viewers who cannot choose a pool for that actor.
    if (flags.card === "multi-defense") {
      for (const button of html.querySelectorAll('[data-clash-action="choose-multi-defense"]')) {
        const uuid = button.dataset.actorUuid;
        const row = flags.defenders?.find(defender => defender.uuid === uuid);
        if (flags.resolved || row?.formula) {
          button.disabled = true;
          button.classList.add("consumed");
          continue;
        }
        if (!canRollActor(uuid)) button.remove();
      }
    }

    // Called CLASH: a locked-in or shone row needs no buttons; a Shine button
    // disappears once another player has shone or this actor's Shine is spent.
    if (flags.card === "called-clash") {
      for (const button of html.querySelectorAll('[data-clash-action="respond-called-clash"]')) {
        const uuid = button.dataset.actorUuid;
        const row = flags.responders?.find(responder => responder.uuid === uuid);
        if (flags.resolved || row?.formula || row?.shine) {
          button.remove();
          continue;
        }
        if (!canRollActor(uuid)) button.remove();
      }
      for (const button of html.querySelectorAll('[data-clash-action="shine-called-clash"]')) {
        const uuid = button.dataset.actorUuid;
        const row = flags.responders?.find(responder => responder.uuid === uuid);
        if (flags.resolved || flags.shineBy || row?.formula || row?.shine
          || actorShineUsed(uuid) || !canRollActor(uuid)) {
          button.remove();
        }
      }
    }

    for (const button of html.querySelectorAll("[data-clash-action]")) {
      button.addEventListener("click", event => onChatAction(event, message));
    }
  });

  // When a pending CLASH is posted, automatically open the defense dialog on
  // the defender's client. Exactly one active user is designated: the first
  // non-GM owner of the target, or the active GM as a fallback. The card's
  // Roll Defense button remains as a manual fallback (e.g. after cancelling).
  Hooks.on("createChatMessage", async (message, options, userId) => {
    const flags = message.flags?.[SYS];
    if (!flags) return;

    // Auto-open the defense picker for the character assigned to this user.
    // The GM picks from the card instead, so a player's table does not get a
    // swarm of dialogs.
    if (flags.card === "multi-defense") {
      if (game.user.isGM || flags.resolved) return;
      const actor = game.user.character;
      const isDefender = actor && flags.defenders?.some(defender =>
        defender.uuid === actor.uuid && !defender.formula);
      if (isDefender) await MultiTargetDefense.chooseDefense(message, actor.uuid);
      return;
    }

    // Same for a called CLASH: the assigned character's owner gets the
    // response dialog; the card buttons remain as a manual fallback.
    if (flags.card === "called-clash") {
      if (game.user.isGM || flags.resolved) return;
      const actor = game.user.character;
      const isResponder = actor && flags.responders?.some(responder =>
        responder.uuid === actor.uuid && !responder.formula && !responder.shine);
      if (isResponder) await CalledClash.respond(message, actor.uuid);
      return;
    }

    if (flags.card !== "attack" || flags.resolved || !flags.targetUuid) return;

    const defender = await fromUuid(flags.targetUuid);
    if (!defender) return;

    const owners = game.users.filter(u => u.active && defender.testUserPermission(u, "OWNER"));
    const players = owners.filter(u => !u.isGM).sort((a, b) => a.id.localeCompare(b.id));
    const designated = players[0] ?? game.users.activeGM;
    if (designated?.id !== game.user.id) return;

    ClashRoller.rollDefense(message);
  });

  // Socket relay: players cannot update a chat message they don't own, so
  // Group CLASH joins and locked-in defenses are applied by the active GM.
  game.socket.on(`system.${SYS}`, async data => {
    if (game.user !== game.users.activeGM) return;
    if (!data?.messageId || !data?.actorUuid) return;
    const message = game.messages.get(data.messageId);
    if (!message) return;
    const user = game.users.get(data.userId);
    const actor = await fromUuid(data.actorUuid);
    if (!user || !actor?.testUserPermission(user, "OWNER")) return;

    if (data.type === "groupJoin") {
      await ClashRoller.applyGroupJoin(message, data.actorUuid);
    } else if (data.type === "multiDefenseChoice") {
      await MultiTargetDefense.applyChoice(message, data.actorUuid, {
        formula: data.formula,
        skillId: data.skillId,
        skillName: data.skillName,
        attribute: data.attribute
      });
    } else if (data.type === "calledClashResponse") {
      await CalledClash.applyResponse(message, data.actorUuid, {
        formula: data.formula,
        skillId: data.skillId,
        skillName: data.skillName,
        attribute: data.attribute
      });
    } else if (data.type === "calledClashShine") {
      await CalledClash.applyShine(message, data.actorUuid);
    } else if (data.type === "trainingComplete") {
      await Training.markCompleted(message, data.actorUuid);
    } else if (data.type === "markRowSuccess") {
      const flags = message.flags?.[SYS];
      if (!flags || (flags.card !== "called-clash-result" && flags.card !== "multi-defense-result")) return;
      const row = (flags.rows ?? []).find(entry => entry.index === Number(data.rowIndex));
      if (!row || row.uuid !== data.actorUuid) return;
      const marked = new Set(flags.markedSuccessRows ?? []);
      if (marked.has(row.index)) return;
      marked.add(row.index);
      await message.update({ [`flags.${SYS}.markedSuccessRows`]: [...marked] });
    } else if (data.type === "markCardSuccess") {
      const flags = message.flags?.[SYS];
      if (!flags || flags.successMarked) return;
      const expectedUuid = flags.successActorUuid ?? flags.actorUuid;
      if (expectedUuid !== data.actorUuid) return;
      await message.update({ [`flags.${SYS}.successMarked`]: true });
    }
  });
}

function findResult(attackMessageId) {
  return game.messages.find(m => m.flags[SYS]?.resolves === attackMessageId);
}

/** Prepend the Critical Stakes banner to a spotlighted card. */
function addHighStakesBanner(html) {
  const card = html.querySelector(".clash-card");
  if (!card || card.querySelector(".clash-high-stakes-banner")) return;

  const banner = document.createElement("div");
  banner.className = "clash-high-stakes-banner";
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-skull";
  const label = document.createElement("span");
  label.textContent = game.i18n.localize("CLASH.HighStakes.Banner");
  banner.append(icon, label);
  card.prepend(banner);
}

/** Resolve an actor synchronously for chat-card button checks. */
function findActor(actorUuid) {
  const id = actorUuid?.split(".").pop();
  let actor = id ? game.actors?.get(id) : null;
  if (!actor) {
    try {
      actor = globalThis.fromUuidSync?.(actorUuid) ?? null;
    } catch {
      actor = null;
    }
  }
  return actor;
}

/** Whether the current user may choose this actor's defense. */
function canRollActor(actorUuid) {
  return !!findActor(actorUuid)?.testUserPermission(game.user, "OWNER");
}

/** Whether this actor has already spent their Shine this session. */
function actorShineUsed(actorUuid) {
  return !!findActor(actorUuid)?.system?.shine?.used;
}

function disable(html, action, labelKey) {
  for (const el of html.querySelectorAll(`[data-clash-action="${action}"]`)) {
    el.disabled = true;
    el.classList.add("consumed");
    el.innerHTML = `<i class="fa-solid fa-check"></i> ${game.i18n.localize(labelKey)}`;
  }
}

/**
 * Route a chat card button click.
 * @param {PointerEvent} event
 * @param {ChatMessage} message
 */
async function onChatAction(event, message) {
  event.preventDefault();
  const action = event.currentTarget.dataset.clashAction;
  const flags = message.flags?.[SYS] ?? {};

  switch (action) {
    case "roll-defense":
      return ClashRoller.rollDefense(message);

    case "resolve-opposition":
      return ClashRoller.resolveOpposition(message);

    case "choose-multi-defense":
      return MultiTargetDefense.chooseDefense(message, event.currentTarget.dataset.actorUuid);

    case "resolve-multi-defense":
      return MultiTargetDefense.resolveEarly(message);

    case "apply-multi-injury":
      return MultiTargetDefense.applyRow(message, Number(event.currentTarget.dataset.rowIndex));

    case "apply-all-multi-injury":
      return MultiTargetDefense.applyAll(message);

    case "respond-called-clash":
      return CalledClash.respond(message, event.currentTarget.dataset.actorUuid);

    case "shine-called-clash":
      return CalledClash.declareShine(message, event.currentTarget.dataset.actorUuid);

    case "resolve-called-clash":
      return CalledClash.resolveEarly(message);

    case "join-group":
      return ClashRoller.joinGroup(message);

    case "resolve-group":
      return ClashRoller.resolveGroup(message);

    case "start-training":
      return Training.open(message);

    case "approve-skill": {
      if (!game.user.isGM || flags.resolved) return;
      const requester = game.users.get(flags.requesterId);
      const actor = await fromUuid(flags.actorUuid);
      if (!requester || !actor || !actor.testUserPermission(requester, "OWNER")) {
        return ui.notifications.warn(game.i18n.localize("CLASH.Permission.RequesterInvalid"));
      }
      const data = flags.data ?? {};
      if (flags.operation === "create") {
        if (data.type !== "skill") return ui.notifications.warn(game.i18n.localize("CLASH.Warn.SkillMissing"));
        await actor.createEmbeddedDocuments("Item", [data], { clashAuthorized: true });
      } else if (flags.operation === "update") {
        if (flags.itemId) {
          const item = actor.items.get(flags.itemId);
          if (item?.type !== "skill") return ui.notifications.warn(game.i18n.localize("CLASH.Warn.SkillMissing"));
          await item.update(pickPaths(data, SKILL_GATED_PATHS), { clashAuthorized: true });
        } else {
          await actor.update(pickPaths(data, ATTRIBUTE_PATHS), { clashAuthorized: true });
        }
      } else if (flags.operation === "delete") {
        const item = actor.items.get(flags.itemId);
        if (item?.type === "skill") await item.delete({ clashAuthorized: true });
      }
      await message.update({ [`flags.${SYS}.resolved`]: true, [`flags.${SYS}.approved`]: true });
      return;
    }

    case "deny-skill": {
      if (!game.user.isGM || flags.resolved) return;
      await message.update({ [`flags.${SYS}.resolved`]: true, [`flags.${SYS}.approved`]: false });
      return;
    }

    case "apply-injury": {
      if (!game.user.isGM) return;
      if (flags.applied) return;
      const target = await fromUuid(flags.targetUuid);
      if (!target) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
      await target.addInjury(flags.severity);
      await message.update({ [`flags.${SYS}.applied`]: true });
      return;
    }

    case "stabilize": {
      if (!game.user.isGM) return;
      if (flags.applied) return;
      const target = await fromUuid(flags.targetUuid);
      if (!target) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
      await target.stabilize();
      await message.update({ [`flags.${SYS}.applied`]: true });
      return;
    }

    case "mark-success": {
      const actorUuid = flags.successActorUuid ?? flags.actorUuid;
      const skillId = flags.successSkillId ?? flags.skillId;
      if (!actorUuid || !skillId) return;
      const actor = await fromUuid(actorUuid);
      const skill = actor?.items.get(skillId);
      if (!skill) return ui.notifications.warn(game.i18n.localize("CLASH.Warn.SkillMissing"));
      if (!skill.canUserModify(game.user, "update")) {
        return ui.notifications.warn(game.i18n.localize("CLASH.Warn.NotSkillOwner"));
      }
      await skill.markSuccess(true);
      ui.notifications.info(game.i18n.format("CLASH.Chat.SuccessMarkedFor", { skill: skill.name }));
      if (message.canUserModify(game.user, "update")) {
        await message.update({ [`flags.${SYS}.successMarked`]: true });
      } else {
        event.currentTarget.disabled = true;
        event.currentTarget.classList.add("consumed");
        event.currentTarget.innerHTML = `<i class="fa-solid fa-check"></i> ${game.i18n.localize("CLASH.Chat.SuccessMarked")}`;
        game.socket.emit(`system.${SYS}`, {
          type: "markCardSuccess",
          messageId: message.id,
          actorUuid,
          userId: game.user.id
        });
      }
      return;
    }

    case "mark-row-success": {
      const rowIndex = Number(event.currentTarget.dataset.rowIndex);
      const row = (flags.rows ?? []).find(entry => entry.index === rowIndex);
      if (!row?.uuid || !row?.skillId) return;
      const marked = new Set(flags.markedSuccessRows ?? []);
      if (marked.has(rowIndex)) return;
      const actor = await fromUuid(row.uuid);
      const skill = actor?.items.get(row.skillId);
      if (!skill) return ui.notifications.warn(game.i18n.localize("CLASH.Warn.SkillMissing"));
      if (!skill.canUserModify(game.user, "update")) {
        return ui.notifications.warn(game.i18n.localize("CLASH.Warn.NotSkillOwner"));
      }
      await skill.markSuccess(true);
      ui.notifications.info(game.i18n.format("CLASH.Chat.SuccessMarkedFor", { skill: skill.name }));
      if (message.canUserModify(game.user, "update")) {
        marked.add(rowIndex);
        await message.update({ [`flags.${SYS}.markedSuccessRows`]: [...marked] });
      } else {
        event.currentTarget.disabled = true;
        event.currentTarget.classList.add("consumed");
        event.currentTarget.innerHTML = `<i class="fa-solid fa-check"></i> ${game.i18n.localize("CLASH.Chat.SuccessMarked")}`;
        game.socket.emit(`system.${SYS}`, {
          type: "markRowSuccess",
          messageId: message.id,
          actorUuid: row.uuid,
          rowIndex,
          userId: game.user.id
        });
      }
      return;
    }
  }
}
