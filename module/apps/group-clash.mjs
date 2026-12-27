/**
 * Group CLASH cards: a held Lead pool, joining supporters, and the GM resolution.
 */
import { SYS } from "../constants.mjs";
import { CLASH, severityForDamage, dieSize } from "../config.mjs";
import { serialize } from "../utils.mjs";
import { promptDefenseOpposition } from "./defense-prompt.mjs";
import { OppositionDialog } from "./opposition-dialog.mjs";
import { evaluatePool, findResult, validPoolFormula } from "./roll-utils.mjs";

const TEMPLATES = {
  groupCard: `systems/${SYS}/templates/chat/group-card.hbs`,
  groupResultCard: `systems/${SYS}/templates/chat/group-result-card.hbs`
};

export class GroupClash {

  /** Serialise supporter joins per card so simultaneous clicks cannot overwrite each other. */
  static #queue = new Map();

  /* -------------------------------------------- */
  /*  Group CLASH                                 */
  /* -------------------------------------------- */

  /**
   * A pending Group CLASH card. The Lead's pool is locked in and held.
   * Supporters join via the card; the GM resolves against a target or a task.
   * Per the core rules: each Support rolls a single die of their own rating in
   * the SAME attribute the Lead is using; a support die counts if it meets or
   * exceeds half the die size of the opposing pool, and successful support
   * values are added to the Lead's total.
   */
  static async create(pkg, target, targetToken, oppositionKind = "target") {
    const hasTarget = !!target && target !== pkg.actor;
    const flags = {
      card: "group",
      resolved: false,
      leadUuid: pkg.actor.uuid,
      leadName: pkg.actor.name,
      leadImg: pkg.actor.img,
      attribute: pkg.attribute,
      skillId: pkg.skill?.id ?? null,
      skillName: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
        attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
      }),
      isAttack: !pkg.skill || pkg.skill.system.type === "attack",
      formula: pkg.formula,
      burns: pkg.burns,
      hasBurns: pkg.burnCost > 0 || pkg.burns.gambit,
      targetUuid: hasTarget ? target.uuid : null,
      targetName: hasTarget ? (targetToken?.name ?? target.name) : null,
      oppositionKind: hasTarget ? "target" : oppositionKind,
      supporters: []
    };
    const content = await this.#renderGroupCard(flags);
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: pkg.actor }),
      content,
      flags: { [SYS]: flags }
    });
  }

  /** Render the pending group card content from its flag data. */
  static async #renderGroupCard(flags) {
    let oppositionLabel = null;
    if (!flags.targetName && flags.oppositionKind && flags.oppositionKind !== "target") {
      oppositionLabel = game.i18n.localize(flags.oppositionKind === "environmental"
        ? "CLASH.Roll.OppositionEnvironmental"
        : "CLASH.Roll.OppositionGM");
    }
    return foundry.applications.handlebars.renderTemplate(TEMPLATES.groupCard, {
      ...flags,
      attributeLabel: game.i18n.localize(CLASH.attributes[flags.attribute]),
      hasSupporters: flags.supporters.length > 0,
      oppositionLabel
    });
  }

  /**
   * Handle the "Join as Support" button. Uses the user's assigned character,
   * or the selected token's actor. The join is applied directly when this
   * user may modify the message, otherwise it is relayed to the GM via socket.
   * @param {ChatMessage} message
   */
  static async joinGroup(message) {
    const flags = message.flags[SYS];
    if (!flags || flags.card !== "group" || flags.resolved) return;

    const actor = game.user.character ?? canvas.tokens?.controlled[0]?.actor ?? null;
    if (!actor) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.NoSupportActor"));
    }
    if (!actor.isOwner) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.NotSupportOwner"));
    }
    if (actor.uuid === flags.leadUuid) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.LeadCannotSupport"));
    }
    if (flags.supporters.some(s => s.uuid === actor.uuid)) {
      return ui.notifications.warn(game.i18n.format("CLASH.Warn.AlreadySupporting", { name: actor.name }));
    }

    if (message.canUserModify(game.user, "update")) {
      return this.applyGroupJoin(message, actor.uuid);
    }
    game.socket.emit(`system.${SYS}`, {
      type: "groupJoin",
      messageId: message.id,
      actorUuid: actor.uuid,
      userId: game.user.id
    });
    ui.notifications.info(game.i18n.format("CLASH.Chat.SupportSent", { name: actor.name }));
  }

  /**
   * Record a supporter on a group card and re-render it. Runs on a client
   * allowed to update the message (author or GM), serialised per card.
   * @param {ChatMessage} message
   * @param {string} actorUuid
   */
  static async applyGroupJoin(message, actorUuid) {
    return serialize(this.#queue, message.id, () => this.#applyGroupJoin(message, actorUuid));
  }

  /** Apply one supporter join. Runs serialised via {@link applyGroupJoin}. */
  static async #applyGroupJoin(message, actorUuid) {
    const flags = foundry.utils.deepClone(message.flags[SYS]);
    if (!flags || flags.card !== "group" || flags.resolved) return;
    if (flags.supporters.some(s => s.uuid === actorUuid) || actorUuid === flags.leadUuid) return;

    const actor = await fromUuid(actorUuid);
    if (!actor) return;

    flags.supporters.push({
      uuid: actor.uuid,
      name: actor.name,
      img: actor.img,
      die: actor.attributeDie(flags.attribute)
    });
    const content = await this.#renderGroupCard(flags);
    await message.update({ content, [`flags.${SYS}.supporters`]: flags.supporters });
  }

  /**
   * Handle the GM's "Resolve Group CLASH" button. The opposition is either a
   * defending actor's pool or a GM-defined task pool (chosen by the GM when
   * the card is open). Everything — Lead pool, every support die, and the
   * opposition — rolls simultaneously.
   * @param {ChatMessage} message
   */
  static async resolveGroup(message) {
    const flags = message.flags[SYS];
    if (!flags || flags.card !== "group") return;
    if (!game.user.isGM) return;
    if (!validPoolFormula(flags.formula)) return;
    if (flags.resolved || findResult(message.id)) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.AlreadyResolved"));
    }

    // Determine the opposing pool.
    let target = flags.targetUuid ? await fromUuid(flags.targetUuid) : null;
    let targetName = flags.targetName ?? target?.name ?? null;
    let opposition;
    let defenseSkillId = null;
    if (target) {
      const defended = await promptDefenseOpposition(target, targetName, flags.skillName);
      if (!defended) return;
      opposition = defended.opposition;
      defenseSkillId = defended.pkg.skill?.id ?? null;
    } else if (flags.oppositionKind === "gm") {
      const choice = await OppositionDialog.promptChoice({ allowUnopposed: false });
      if (!choice) return;
      if (choice.kind === "task") {
        opposition = choice.opposition;
      } else if (choice.kind === "actor") {
        target = choice.actor;
        targetName = target.name;
        const defended = await promptDefenseOpposition(target, targetName, flags.skillName);
        if (!defended) return;
        opposition = defended.opposition;
        defenseSkillId = defended.pkg.skill?.id ?? null;
      }
    } else {
      opposition = await OppositionDialog.promptTaskPool();
      if (!opposition) return;
    }
    if (!opposition) return;

    // Support cutoff: half the die size of the opposing pool (d8 task -> 4).
    const cutoff = Math.ceil(dieSize(opposition.die) / 2);

    // Resolve every participant once so each pool's dice keep their identity.
    const lead = await fromUuid(flags.leadUuid);
    const supporters = await Promise.all(flags.supporters.map(async support => ({
      ...support,
      actor: await fromUuid(support.uuid)
    })));

    // Roll everything at the same instant; ties repeat the entire CLASH.
    const rolls = [];
    let leadRoll, oppositionRoll, supportResults, groupTotal, oppositionTotal;
    let rerollCount = -1;
    let guard = 0;
    do {
      leadRoll = await evaluatePool(flags.formula, lead);
      oppositionRoll = await evaluatePool(opposition.formula, target, target ? null : (game.users.activeGM ?? game.user));
      if (!leadRoll || !oppositionRoll) return;
      supportResults = [];
      for (const s of supporters) {
        const roll = await evaluatePool(`1${s.die}`, s.actor);
        if (!roll) return;
        rolls.push(roll);
        supportResults.push({ uuid: s.uuid, name: s.name, img: s.img, die: s.die, total: roll.total, success: roll.total >= cutoff });
      }
      rolls.push(leadRoll, oppositionRoll);
      groupTotal = leadRoll.total + supportResults.reduce((sum, s) => sum + (s.success ? s.total : 0), 0);
      oppositionTotal = oppositionRoll.total;
      rerollCount++;
    } while (groupTotal === oppositionTotal && guard++ < 20);

    const groupWins = groupTotal > oppositionTotal;
    const failedSupports = supportResults.filter(s => !s.success).length;
    const complication = flags.supporters.length > 0 && failedSupports > flags.supporters.length / 2;
    const damage = groupWins && target ? groupTotal - oppositionTotal : 0;
    const severity = severityForDamage(damage);
    const successActorUuid = groupWins ? flags.leadUuid : (target?.uuid ?? null);
    const successSkillId = groupWins ? flags.skillId : defenseSkillId;

    const context = {
      leadName: flags.leadName,
      leadImg: flags.leadImg,
      skillName: flags.skillName,
      oppositionName: opposition.name,
      oppositionSkillName: opposition.skillName ?? null,
      groupTotal,
      oppositionTotal,
      groupWins,
      cutoff,
      cutoffDie: opposition.die,
      leadTotal: leadRoll.total,
      leadRollHTML: await leadRoll.render(),
      oppositionRollHTML: await oppositionRoll.render(),
      supports: supportResults,
      hasSupports: supportResults.length > 0,
      complication,
      failedSupports,
      hadRerolls: rerollCount > 0,
      rerollCount,
      damage,
      severity,
      severityLabel: severity ? game.i18n.localize(CLASH.injuries[severity].label) : null,
      winnerName: groupWins ? flags.leadName : opposition.name,
      canMarkSuccess: !!successSkillId
    };
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.groupResultCard, context);

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: target ?? undefined }),
      content,
      rolls,
      flags: {
        [SYS]: {
          card: "group-result",
          resolves: message.id,
          applied: false,
          targetUuid: target?.uuid ?? flags.targetUuid ?? null,
          attackerWins: groupWins,
          damage,
          severity,
          skillName: flags.skillName,
          successActorUuid,
          successSkillId
        }
      }
    });

    if (message.canUserModify(game.user, "update")) {
      await message.update({ [`flags.${SYS}.resolved`]: true });
    }
  }
}
