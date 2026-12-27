/**
 * Opposed CLASH resolution: defense, task pools and unopposed rolls.
 */
import { SYS } from "../constants.mjs";
import { CLASH, severityForDamage } from "../config.mjs";
import { attributeRoll } from "../dice-appearance.mjs";
import { promptDefenseOpposition } from "./defense-prompt.mjs";
import { OppositionDialog } from "./opposition-dialog.mjs";
import { RollDialog } from "./roll-dialog.mjs";
import { evaluatePool, findResult, validPoolFormula } from "./roll-utils.mjs";

const TEMPLATES = {
  rollCard: `systems/${SYS}/templates/chat/roll-card.hbs`,
  resultCard: `systems/${SYS}/templates/chat/result-card.hbs`
};

export class OpposedClash {

  /* -------------------------------------------- */
  /*  Opposed Resolution                          */
  /* -------------------------------------------- */

  /**
   * Handle the "Roll Defense" button on a pending attack card.
   * @param {ChatMessage} message
   */
  static async rollDefense(message) {
    const flags = message.flags[SYS];
    if (!flags || flags.card !== "attack") return;
    if (!validPoolFormula(flags.formula)) return;

    // Guard against double resolution.
    if (flags.resolved || findResult(message.id)) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.AlreadyResolved"));
    }
    if (!flags.targetUuid) return;

    const defender = await fromUuid(flags.targetUuid);
    if (!defender) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
    if (!defender.isOwner) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.NotDefenderOwner"));
    }

    const defaultSkill = defender.items.find(i => i.type === "skill" && i.system.type === "defense") ?? null;
    const pkg = await RollDialog.prompt(defender, {
      skill: defaultSkill,
      attribute: defaultSkill?.system.attribute ?? "deftness",
      isDefense: true,
      title: game.i18n.format("CLASH.Roll.DefendAgainst", { name: flags.skillName })
    });
    if (!pkg) return;

    await this.#resolveClash(message, pkg);
  }

  /**
   * The simultaneous CLASH: both pools are evaluated together in this moment —
   * the attacker's held dice and the defense — then compared, rerolling ties,
   * and the result card reveals everything at once.
   * @param {ChatMessage} attackMessage
   * @param {object} defensePkg
   * @param {object} [options]
   * @param {Actor|null} [options.defender]  Defender selected by the GM for an open card.
   */
  static async #resolveClash(attackMessage, defensePkg, { defender = null } = {}) {
    const flags = attackMessage.flags[SYS];
    const attacker = await fromUuid(flags.attackerUuid);
    const defenderActor = defender ?? defensePkg.actor;
    const defenderName = flags.targetName ?? defenderActor?.name ?? game.i18n.localize("CLASH.Unknown");

    // Roll both sides at the same instant, each pool keeping its own identity.
    let attackRoll = await evaluatePool(flags.formula, attacker);
    if (!attackRoll) return;
    let defenseRoll = await defensePkg.roll.evaluate();
    let attackTotal = attackRoll.total;
    let defenseTotal = defenseRoll.total;
    const rolls = [attackRoll, defenseRoll];
    const rerolls = [];

    // Ties are rerolled until a clear winner emerges.
    let guard = 0;
    while (attackTotal === defenseTotal && guard++ < 20) {
      const ra = await evaluatePool(flags.formula, attacker);
      const rd = await evaluatePool(defensePkg.formula, defensePkg.actor);
      if (!ra || !rd) return;
      rolls.push(ra, rd);
      rerolls.push({ attack: ra.total, defense: rd.total });
      attackRoll = ra;
      defenseRoll = rd;
      attackTotal = ra.total;
      defenseTotal = rd.total;
    }

    const attackerWins = attackTotal > defenseTotal;
    const isAttack = flags.isAttack !== false && !!defenderActor;
    const damage = attackerWins && defenderActor ? attackTotal - defenseTotal : 0;
    const severity = severityForDamage(damage);
    const successActorUuid = attackerWins ? flags.attackerUuid : (defenderActor?.uuid ?? flags.targetUuid ?? null);
    const successSkillId = attackerWins ? flags.skillId : (defensePkg.skill?.id ?? null);

    const context = {
      attackerName: attacker?.name ?? game.i18n.localize("CLASH.Unknown"),
      attackerImg: attacker?.img,
      defenderName,
      defenderImg: defensePkg.actor.img,
      skillName: flags.skillName,
      defenseSkillName: defensePkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
        attribute: game.i18n.localize(CLASH.attributes[defensePkg.attribute])
      }),
      attackTotal,
      defenseTotal,
      attackerWins,
      isAttack,
      damage,
      severity,
      severityLabel: severity ? game.i18n.localize(CLASH.injuries[severity].label) : null,
      rerolls,
      hadRerolls: rerolls.length > 0,
      attackBurns: flags.burns,
      hasAttackBurns: (flags.burns?.potency || flags.burns?.scale || flags.burns?.duration || flags.burns?.reach || flags.burns?.gambit) ? true : false,
      defenseBurns: defensePkg.burns,
      hasDefenseBurns: defensePkg.burnCost > 0 || defensePkg.burns.gambit,
      attackRollHTML: await attackRoll.render(),
      defenseRollHTML: await defenseRoll.render(),
      winnerName: attackerWins ? (attacker?.name ?? "?") : defenderName,
      canMarkSuccess: !!successSkillId
    };
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.resultCard, context);

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: defensePkg.actor }),
      content,
      rolls,
      flags: {
        [SYS]: {
          card: "result",
          resolves: attackMessage.id,
          applied: false,
          attackerUuid: flags.attackerUuid,
          targetUuid: defenderActor?.uuid ?? flags.targetUuid ?? null,
          attackerWins,
          damage,
          severity,
          skillName: flags.skillName,
          // Advancement: the winner may mark a success on the skill they used.
          successActorUuid,
          successSkillId
        }
      }
    });

    // Mark the original card resolved if this user is allowed to update it.
    if (attackMessage.canUserModify(game.user, "update")) {
      await attackMessage.update({ [`flags.${SYS}.resolved`]: true });
    }
  }

  /* -------------------------------------------- */
  /*  Open Opposition (GM decides / Environmental)*/
  /* -------------------------------------------- */

  /**
   * Handle the GM's "Set Opposition" / "Set Task Pool" button on an open CLASH
   * card. Environmental cards go straight to a task pool; GM-decides cards let
   * the GM pick a defender, define a task pool, or allow the held roll unopposed.
   * @param {ChatMessage} message
   */
  static async resolveOpposition(message) {
    const flags = message.flags[SYS];
    if (!flags || flags.card !== "attack") return;
    if (flags.oppositionKind !== "gm" && flags.oppositionKind !== "environmental") return;
    if (!game.user.isGM) return;
    if (!validPoolFormula(flags.formula)) return;
    if (flags.resolved || findResult(message.id)) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.AlreadyResolved"));
    }

    if (flags.oppositionKind === "environmental") {
      const opposition = await OppositionDialog.promptTaskPool();
      if (!opposition) return;
      return this.#resolveTaskClash(message, opposition);
    }

    const choice = await OppositionDialog.promptChoice({ allowUnopposed: true });
    if (!choice) return;
    if (choice.kind === "unopposed") return this.#resolveUnopposed(message);
    if (choice.kind === "task") return this.#resolveTaskClash(message, choice.opposition);
    if (choice.kind === "actor") {
      const defender = choice.actor;
      const defended = await promptDefenseOpposition(defender, null, flags.skillName);
      if (!defended) return;
      return this.#resolveClash(message, defended.pkg, { defender });
    }
  }

  /**
   * Resolve a held pool against a GM-defined task pool (environmental opposition
   * or a GM-decided task). Both sides roll at once and ties reroll together.
   */
  static async #resolveTaskClash(attackMessage, opposition) {
    const flags = attackMessage.flags[SYS];
    const attacker = await fromUuid(flags.attackerUuid);

    let attackRoll = await evaluatePool(flags.formula, attacker);
    let oppositionRoll = await evaluatePool(opposition.formula, null, game.users.activeGM);
    if (!attackRoll || !oppositionRoll) return;
    let attackTotal = attackRoll.total;
    let oppositionTotal = oppositionRoll.total;
    const rolls = [attackRoll, oppositionRoll];
    const rerolls = [];

    let guard = 0;
    while (attackTotal === oppositionTotal && guard++ < 20) {
      const ra = await evaluatePool(flags.formula, attacker);
      const ro = await evaluatePool(opposition.formula, null, game.users.activeGM);
      if (!ra || !ro) return;
      rolls.push(ra, ro);
      rerolls.push({ attack: ra.total, defense: ro.total });
      attackRoll = ra;
      oppositionRoll = ro;
      attackTotal = ra.total;
      oppositionTotal = ro.total;
    }

    const attackerWins = attackTotal > oppositionTotal;
    const successSkillId = attackerWins ? flags.skillId : null;
    const context = {
      attackerName: attacker?.name ?? game.i18n.localize("CLASH.Unknown"),
      attackerImg: attacker?.img,
      defenderName: opposition.name,
      defenderImg: null,
      skillName: flags.skillName,
      defenseSkillName: opposition.skillName ?? null,
      attackTotal,
      defenseTotal: oppositionTotal,
      attackerWins,
      isAttack: flags.isAttack !== false,
      damage: 0,
      severity: 0,
      severityLabel: null,
      rerolls,
      hadRerolls: rerolls.length > 0,
      attackBurns: flags.burns,
      hasAttackBurns: (flags.burns?.potency || flags.burns?.scale || flags.burns?.duration || flags.burns?.reach || flags.burns?.gambit) ? true : false,
      defenseBurns: null,
      hasDefenseBurns: false,
      attackRollHTML: await attackRoll.render(),
      defenseRollHTML: await oppositionRoll.render(),
      winnerName: attackerWins ? (attacker?.name ?? "?") : opposition.name,
      canMarkSuccess: !!successSkillId
    };
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.resultCard, context);

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: attacker ?? undefined }),
      content,
      rolls,
      flags: {
        [SYS]: {
          card: "result",
          resolves: attackMessage.id,
          applied: false,
          attackerUuid: flags.attackerUuid,
          targetUuid: null,
          attackerWins,
          damage: 0,
          severity: 0,
          skillName: flags.skillName,
          successActorUuid: attackerWins ? flags.attackerUuid : null,
          successSkillId
        }
      }
    });

    if (attackMessage.canUserModify(game.user, "update")) {
      await attackMessage.update({ [`flags.${SYS}.resolved`]: true });
    }
  }

  /** GM explicitly allows an open "GM decides" pool to stand unopposed. */
  static async #resolveUnopposed(message) {
    const flags = message.flags[SYS];
    const attacker = await fromUuid(flags.attackerUuid);
    if (!attacker) return ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));

    const roll = attributeRoll(new foundry.dice.Roll(flags.formula, attacker.getRollData()), attacker);
    await roll.evaluate();
    const skill = flags.skillId ? attacker.items.get(flags.skillId) ?? null : null;
    const context = {
      actor: attacker,
      img: attacker.img,
      skillName: skill?.name ?? null,
      attributeLabel: game.i18n.localize(CLASH.attributes[flags.attribute] ?? "CLASH.Attribute.force"),
      formula: flags.formula,
      untrained: flags.untrained ?? !skill,
      penalty: flags.penalty ?? 0,
      situational: flags.situational ?? 0,
      upperHand: flags.upperHand ?? false,
      burns: flags.burns ?? {},
      burnCost: flags.burnCost ?? 0,
      hasBurns: (flags.burnCost ?? 0) > 0 || !!flags.burns?.gambit,
      rollHTML: await roll.render(),
      total: roll.total,
      canMarkSuccess: !!skill,
      oppositionNote: game.i18n.localize("CLASH.Chat.GMAllowedUnopposed")
    };
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.rollCard, context);

    const rollMessage = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: attacker }),
      content,
      rolls: [roll],
      flags: {
        [SYS]: {
          card: "roll",
          actorUuid: attacker.uuid,
          skillId: flags.skillId ?? null,
          resolves: message.id,
          gmAllowedUnopposed: true
        }
      }
    });

    if (message.canUserModify(game.user, "update")) {
      await message.update({ [`flags.${SYS}.resolved`]: true });
    }
    return rollMessage;
  }
}
