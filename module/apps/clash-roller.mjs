import { CLASH, severityForDamage } from "../config.mjs";
import { attributeRoll } from "../dice-appearance.mjs";
import { scaleTargetCap, selectScaleTargets } from "../pools.mjs";
import { attemptBreakthrough } from "./breakthrough.mjs";
import { promptDefenseOpposition } from "./defense-prompt.mjs";
import { GroupClash } from "./group-clash.mjs";
import { OppositionDialog } from "./opposition-dialog.mjs";
import { RollDialog } from "./roll-dialog.mjs";
import { evaluatePool, findResult } from "./roll-utils.mjs";
import { resolveTreatment } from "./treatment.mjs";

const SYS = "clash-system";
const TEMPLATES = {
  rollCard: `systems/${SYS}/templates/chat/roll-card.hbs`,
  attackCard: `systems/${SYS}/templates/chat/attack-card.hbs`,
  resultCard: `systems/${SYS}/templates/chat/result-card.hbs`
};

/**
 * The CLASH roll engine: builds skill dice pools, applies Burns and modifiers,
 * and resolves opposed CLASHes through chat cards.
 */
export class ClashRoller {

  /* -------------------------------------------- */
  /*  Dialog                                      */
  /* -------------------------------------------- */

  /** Configure a roll through {@link RollDialog}. */
  static async prompt(actor, options = {}) {
    return RollDialog.prompt(actor, options);
  }

  /* -------------------------------------------- */
  /*  Action Entry Point                          */
  /* -------------------------------------------- */

  /**
   * Perform an action roll from an actor sheet. Dispatches to the correct flow:
   * - Group Lead -> Group CLASH card (targeted defender or open GM opposition).
   * - Stabilization skill + injured target -> Treatment CLASH (both pools roll together).
   * - Any targeted roll -> opposed CLASH: the attacker's dice are HELD,
   *   then rolled simultaneously with the defense when the defender answers.
   * - GM decides / Environmental -> open CLASH card: the pool is held until the
   *   GM sets a defender, a task pool, or (GM decides only) allows the roll.
   * @param {Actor} actor
   * @param {object} options
   * @param {Item|null} [options.skill]
   * @param {string|null} [options.attribute]
   */
  static async performAction(actor, { skill = null, attribute = null } = {}) {
    const pkg = await this.prompt(actor, { skill, attribute, allowGroup: true, selectTarget: true });
    if (!pkg) return;

    // Scale: the pool is held and every checked target locks in a defense;
    // everything then rolls together on the multi-target card.
    if (pkg.scaleTargets?.length) {
      return this.#startScaleAttack(pkg, pkg.scaleTargets);
    }

    const opposition = pkg.opposition;
    if (!opposition) return;

    if (pkg.groupLead) {
      if (opposition.kind === "target" && !opposition.isSelf) {
        return GroupClash.create(pkg, opposition.actor, opposition.token, "target");
      }
      const kind = opposition.kind === "target" ? "gm" : opposition.kind;
      return GroupClash.create(pkg, null, null, kind);
    }

    if (opposition.kind === "target") {
      const target = opposition.actor;
      if (skill?.system.type === "stabilization" && target.system.needsStabilization) {
        return resolveTreatment(pkg, target);
      }
      if (!opposition.isSelf) {
        return this.#createAttackCard(pkg, target, opposition.token, { oppositionKind: "target" });
      }
      // Explicit self-target without Treatment is acknowledged on the roll card.
      await pkg.roll.evaluate();
      return this.#createRollCard(pkg);
    }

    // GM decides or Environmental: hold the pool on an open card for the GM.
    return this.#createAttackCard(pkg, null, null, { oppositionKind: opposition.kind });
  }

  /**
   * Turn a Scale Burn attack into the public multi-target table. The pool is
   * held, every checked target locks in a defense, then all pools roll at once.
   * @param {object} pkg
   * @param {Actor[]} targets
   * @returns {Promise<ChatMessage|null>}
   */
  static async #startScaleAttack(pkg, targets) {
    const { targets: allowed, dropped } = selectScaleTargets(targets, pkg.actor, pkg.burns.scale);
    if (!allowed.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NoActors"));
      return null;
    }
    if (dropped) {
      ui.notifications.warn(game.i18n.format("CLASH.Burn.ScaleOverflow", {
        cap: scaleTargetCap(pkg.burns.scale),
        dropped
      }));
    }
    // Lazy import: multi-target-defense depends on this module for its defense
    // prompt, so a static import here would close an import cycle.
    const { MultiTargetDefense } = await import("./multi-target-defense.mjs");
    return MultiTargetDefense.start({
      actorUuids: allowed.map(target => target.uuid),
      label: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
        attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
      }),
      attackerName: pkg.actor.name,
      attacker: pkg.actor,
      attackerFormula: pkg.formula,
      burns: pkg.burns
    });
  }

  /* -------------------------------------------- */
  /*  Card Creation                               */
  /* -------------------------------------------- */

  /** Shared card context for a roll package. Roll fields only when evaluated. */
  static async #cardContext(pkg) {
    const evaluated = pkg.roll.total !== undefined;
    return {
      actor: pkg.actor,
      img: pkg.actor.img,
      skillName: pkg.skill?.name ?? null,
      attributeLabel: game.i18n.localize(CLASH.attributes[pkg.attribute]),
      formula: pkg.formula,
      untrained: pkg.untrained,
      penalty: pkg.penalty,
      situational: pkg.situational,
      upperHand: pkg.upperHand,
      burns: pkg.burns,
      burnCost: pkg.burnCost,
      hasBurns: pkg.burnCost > 0 || pkg.burns.gambit,
      rollHTML: evaluated ? await pkg.roll.render() : null,
      total: evaluated ? pkg.roll.total : null
    };
  }

  /** A plain (unopposed) skill roll card. */
  static async #createRollCard(pkg) {
    const context = await this.#cardContext(pkg);
    context.canMarkSuccess = !!pkg.skill;
    if (pkg.opposition?.kind === "target" && pkg.opposition.isSelf) {
      context.oppositionNote = game.i18n.localize("CLASH.Chat.SelfUnopposed");
    }
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.rollCard, context);
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: pkg.actor }),
      content,
      rolls: [pkg.roll],
      flags: {
        [SYS]: {
          card: "roll",
          actorUuid: pkg.actor.uuid,
          skillId: pkg.skill?.id ?? null
        }
      }
    });
  }

  /**
   * A pending opposed CLASH card. The attacker's dice are NOT rolled yet —
   * the pool is locked in (Burns already paid) and held until the defender
   * answers, so both sides roll and reveal simultaneously. When there is no
   * target (GM decides / Environmental), the GM sets the opposition first.
   */
  static async #createAttackCard(pkg, target, targetToken, { oppositionKind = "target" } = {}) {
    const context = await this.#cardContext(pkg);
    const isOpenOpposition = !target || oppositionKind !== "target";
    const kind = isOpenOpposition ? oppositionKind : "target";
    const targetName = target ? (targetToken?.name ?? target.name) : null;
    context.targetName = targetName;
    context.targetImg = target?.img ?? null;
    context.isOpenOpposition = isOpenOpposition;
    context.oppositionKind = kind;
    context.oppositionLabel = isOpenOpposition
      ? game.i18n.localize(kind === "environmental" ? "CLASH.Roll.OppositionEnvironmental" : "CLASH.Roll.OppositionGM")
      : null;
    context.oppositionButtonLabel = isOpenOpposition
      ? game.i18n.localize(kind === "environmental" ? "CLASH.Chat.SetTaskPool" : "CLASH.Chat.SetOpposition")
      : null;
    context.oppositionHint = isOpenOpposition
      ? game.i18n.localize(kind === "environmental" ? "CLASH.Chat.AwaitingTaskPool" : "CLASH.Chat.AwaitingOpposition")
      : null;
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.attackCard, context);
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: pkg.actor }),
      content,
      flags: {
        [SYS]: {
          card: "attack",
          resolved: false,
          attackerUuid: pkg.actor.uuid,
          targetUuid: target?.uuid ?? null,
          targetName,
          oppositionKind: kind,
          skillId: pkg.skill?.id ?? null,
          skillName: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
            attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
          }),
          isAttack: !pkg.skill || pkg.skill.system.type === "attack",
          formula: pkg.formula,
          burns: pkg.burns,
          attribute: pkg.attribute,
          untrained: pkg.untrained,
          penalty: pkg.penalty,
          situational: pkg.situational,
          upperHand: pkg.upperHand,
          burnCost: pkg.burnCost
        }
      }
    });
  }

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
    const pkg = await this.prompt(defender, {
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
      rolls.push(ra, rd);
      rerolls.push({ attack: ra.total, defense: rd.total });
      attackRoll = ra;
      defenseRoll = rd;
      attackTotal = ra.total;
      defenseTotal = rd.total;
    }

    const attackerWins = attackTotal > defenseTotal;
    const isAttack = flags.isAttack !== false && !!defenderActor;
    const damage = attackerWins && isAttack ? attackTotal - defenseTotal : 0;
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
    let attackTotal = attackRoll.total;
    let oppositionTotal = oppositionRoll.total;
    const rolls = [attackRoll, oppositionRoll];
    const rerolls = [];

    let guard = 0;
    while (attackTotal === oppositionTotal && guard++ < 20) {
      const ra = await evaluatePool(flags.formula, attacker);
      const ro = await evaluatePool(opposition.formula, null, game.users.activeGM);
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

    const roll = attributeRoll(new Roll(flags.formula, attacker.getRollData()), attacker);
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

  /* -------------------------------------------- */
  /*  Group CLASH API                             */
  /* -------------------------------------------- */

  /** @see {@link GroupClash#joinGroup} */
  static async joinGroup(message) {
    return GroupClash.joinGroup(message);
  }

  /** @see {@link GroupClash#applyGroupJoin} */
  static async applyGroupJoin(message, actorUuid) {
    return GroupClash.applyGroupJoin(message, actorUuid);
  }

  /** @see {@link GroupClash#resolveGroup} */
  static async resolveGroup(message) {
    return GroupClash.resolveGroup(message);
  }

  /* -------------------------------------------- */
  /*  Breakthrough (Advancement)                  */
  /* -------------------------------------------- */

  /** @see {@link attemptBreakthrough} */
  static async breakthrough(actor, skill) {
    return attemptBreakthrough(actor, skill);
  }
}
