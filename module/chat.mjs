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

    case "apply-injury": {
      if (!game.user.isGM) return;
      if (flags.applied) return;
      const target = await fromUuid(flags.targetUuid);
      if (!target) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
      await target.addInjury(flags.severity, { description: flags.skillName ?? "" });
      await message.update({ [`flags.${SYS}.applied`]: true });
      return;
    }

    case "stabilize": {
      if (!game.user.isGM) return;
      if (flags.applied) return;
      const target = await fromUuid(flags.targetUuid);
      if (!target) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
      await target.stabilizeAll();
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
