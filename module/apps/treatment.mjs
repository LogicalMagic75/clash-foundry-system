/**
 * Resolve a Treatment CLASH and post its result card.
 */
import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { evaluatePool } from "./roll-utils.mjs";

const TEMPLATE = `systems/${SYS}/templates/chat/treatment-card.hbs`;


  /**
   * Resolve a Treatment CLASH: healer's pool vs the target's Injury Die for their injury level.
   * @param {object} pkg      Healer roll package.
   * @param {Actor} target    The injured actor.
   */
  export async function resolveTreatment(pkg, target) {
    const level = target.system.injury.level ?? 0;
    const injuryDie = target.system.injuryDie;
    const injuryLabelKey = target.system.injuryLabelKey;

    // Lethal (level 6+) has no injury die; at that point the patient is dying/dead.
    if (!injuryDie) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.LethalUntreatable"));
    }

    // Healer and injury pools roll together.
    let healerRoll = await pkg.roll.evaluate();
    let injuryRoll = await evaluatePool(`1${injuryDie}`, target);
    if (!injuryRoll) return null;
    let healerTotal = healerRoll.total;
    let injuryTotal = injuryRoll.total;
    const rolls = [healerRoll, injuryRoll];
    const rerolls = [];

    let guard = 0;
    while (healerTotal === injuryTotal && guard++ < 20) {
      const rh = await evaluatePool(pkg.formula, pkg.actor);
      const ri = await evaluatePool(`1${injuryDie}`, target);
      if (!rh || !ri) return null;
      rolls.push(rh, ri);
      rerolls.push({ healer: rh.total, injury: ri.total });
      healerRoll = rh;
      injuryRoll = ri;
      healerTotal = rh.total;
      injuryTotal = ri.total;
    }

    const success = healerTotal > injuryTotal;
    const canApply = target.canUserModify(game.user, "update");
    if (success && canApply) await target.stabilize();

    const context = {
      healerName: pkg.actor.name,
      healerImg: pkg.actor.img,
      targetName: target.name,
      targetImg: target.img,
      skillName: pkg.skill?.name ?? game.i18n.localize("CLASH.Treatment.Untrained"),
      injuryLabel: game.i18n.localize(injuryLabelKey ?? CLASH.injuries[Math.min(6, level)].label),
      injuryDie,
      healerTotal,
      injuryTotal,
      success,
      applied: success && canApply,
      needsApply: success && !canApply,
      rerolls,
      hadRerolls: rerolls.length > 0,
      burns: pkg.burns,
      hasBurns: (pkg.burnCost ?? 0) > 0 || !!pkg.burns?.gambit,
      healerRollHTML: await healerRoll.render(),
      injuryRollHTML: await injuryRoll.render()
    };
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, context);

    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: pkg.actor }),
      content,
      rolls,
      flags: {
        [SYS]: {
          card: "treatment",
          targetUuid: target.uuid,
          success,
          applied: success && canApply,
          successActorUuid: pkg.actor.uuid,
          successSkillId: pkg.skill?.id ?? null
        }
      }
    });
  }

