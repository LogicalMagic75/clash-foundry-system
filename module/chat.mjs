import { ClashRoller } from "./apps/clash-roller.mjs";

const SYS = "clash-system";

/**
 * Wire interactive buttons on CLASH chat cards.
 */
export function registerChatHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const flags = message.flags?.[SYS];
    if (!flags) return;

    html.classList.add("clash-message");

    // Remove GM-only controls for non-GMs.
    if (!game.user.isGM) {
      for (const el of html.querySelectorAll("[data-gm-only]")) el.remove();
    }

    // Disable already-consumed buttons.
    if (flags.card === "attack" && (flags.resolved || findResult(message.id))) {
      disable(html, "roll-defense", "CLASH.Chat.Resolved");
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
    if (flags?.card !== "attack" || flags.resolved) return;

    const defender = await fromUuid(flags.targetUuid);
    if (!defender) return;

    const owners = game.users.filter(u => u.active && defender.testUserPermission(u, "OWNER"));
    const players = owners.filter(u => !u.isGM).sort((a, b) => a.id.localeCompare(b.id));
    const designated = players[0] ?? game.users.activeGM;
    if (designated?.id !== game.user.id) return;

    ClashRoller.rollDefense(message);
  });

  // Socket relay: players cannot update a chat message they don't own, so
  // Group CLASH join requests are applied by the active GM's client.
  game.socket.on(`system.${SYS}`, async data => {
    if (data?.type !== "groupJoin") return;
    if (game.user !== game.users.activeGM) return;
    const message = game.messages.get(data.messageId);
    if (!message) return;
    const user = game.users.get(data.userId);
    const actor = await fromUuid(data.actorUuid);
    if (!user || !actor?.testUserPermission(user, "OWNER")) return;
    await ClashRoller.applyGroupJoin(message, data.actorUuid);
  });
}

function findResult(attackMessageId) {
  return game.messages.find(m => m.flags[SYS]?.resolves === attackMessageId);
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

    case "join-group":
      return ClashRoller.joinGroup(message);

    case "resolve-group":
      return ClashRoller.resolveGroup(message);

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
      await skill.markSuccess(1);
      ui.notifications.info(game.i18n.format("CLASH.Chat.SuccessMarkedFor", { skill: skill.name, count: skill.system.successes }));
      if (message.canUserModify(game.user, "update")) {
        await message.update({ [`flags.${SYS}.successMarked`]: true });
      }
      return;
    }
  }
}
