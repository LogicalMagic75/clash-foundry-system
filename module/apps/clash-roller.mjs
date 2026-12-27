import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { scaleTargetCap, selectScaleTargets } from "../pools.mjs";
import { attemptBreakthrough } from "./breakthrough.mjs";
import { GroupClash } from "./group-clash.mjs";
import { OpposedClash } from "./opposed-clash.mjs";
import { RollDialog } from "./roll-dialog.mjs";
import { resolveTreatment } from "./treatment.mjs";

const TEMPLATES = {
  rollCard: `systems/${SYS}/templates/chat/roll-card.hbs`,
  attackCard: `systems/${SYS}/templates/chat/attack-card.hbs`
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
      attackerSkillId: pkg.skill?.id ?? null,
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
  /*  Opposed CLASH API                          */
  /* -------------------------------------------- */

  /** @see {@link OpposedClash#rollDefense} */
  static async rollDefense(message) {
    return OpposedClash.rollDefense(message);
  }

  /** @see {@link OpposedClash#resolveOpposition} */
  static async resolveOpposition(message) {
    return OpposedClash.resolveOpposition(message);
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
