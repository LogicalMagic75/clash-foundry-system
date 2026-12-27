/**
 * End-of-session Breakthrough attempt for one skill.
 */
import { SYS } from "../constants.mjs";
import { breakthroughUpdates } from "../advancement.mjs";
import { attributeRoll } from "../dice-appearance.mjs";
import { escapeHTML } from "../utils.mjs";


  /**
   * Attempt an end-of-session Breakthrough for a skill: the player's pool
   * against a matching GM pool. Ties reroll. The attempt spends the success
   * mark; a win records the Breakthrough on the skill, and the End of Session
   * harness decides what is kept.
   * @param {Actor} actor
   * @param {Item} skill
   * @returns {Promise<boolean>}  Whether the Breakthrough was achieved.
   */
  export async function attemptBreakthrough(actor, skill) {
    if (!skill.system.success) {
      ui.notifications.warn(game.i18n.localize("CLASH.Warn.NoSuccesses"));
      return false;
    }

    const safeSkill = escapeHTML(skill.name);
    const safeActor = escapeHTML(actor.name);
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Advancement.Breakthrough") },
      content: `<p>${game.i18n.format("CLASH.Advancement.ConfirmBody", { skill: safeSkill, pool: `${skill.system.level}${actor.attributeDie(skill.system.attribute)}` })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return false;

    const formula = `${skill.system.level}${actor.attributeDie(skill.system.attribute)}`;
    const rollPlayerPool = () => attributeRoll(new foundry.dice.Roll(formula), actor).evaluate();
    const rollGmPool = () => attributeRoll(new foundry.dice.Roll(formula), null, game.users.activeGM).evaluate();
    let playerRoll = await rollPlayerPool();
    let gmRoll = await rollGmPool();
    const rolls = [playerRoll, gmRoll];
    let guard = 0;
    while (playerRoll.total === gmRoll.total && guard++ < 20) {
      playerRoll = await rollPlayerPool();
      gmRoll = await rollGmPool();
      rolls.push(playerRoll, gmRoll);
    }
    const success = playerRoll.total > gmRoll.total;

    // The attempt spends the success mark; a win records the Breakthrough.
    await skill.update(breakthroughUpdates(success));

    const body = success
      ? game.i18n.format("CLASH.Advancement.SuccessBody", { name: safeActor, skill: safeSkill })
      : game.i18n.format("CLASH.Advancement.FailureBody", { name: safeActor, skill: safeSkill });
    const options = success
      ? `<ul>
          <li>${game.i18n.localize("CLASH.Advancement.OptionAttribute")}</li>
          <li>${game.i18n.localize("CLASH.Advancement.OptionLevel")}</li>
          <li>${game.i18n.localize("CLASH.Advancement.OptionNewSkill")}</li>
        </ul>`
      : "";

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="clash-card clash-breakthrough ${success ? "success" : "failure"}">
        <h3><i class="fa-solid fa-arrow-trend-up"></i> ${game.i18n.localize("CLASH.Advancement.Breakthrough")}: ${safeSkill}</h3>
        <div class="clash-vs-row">
          <div class="clash-vs-side"><label>${safeActor}</label><span class="clash-total">${playerRoll.total}</span></div>
          <span class="clash-vs">${game.i18n.localize("CLASH.VS")}</span>
          <div class="clash-vs-side"><label>${game.i18n.localize("CLASH.GM")}</label><span class="clash-total">${gmRoll.total}</span></div>
        </div>
        <p class="clash-outcome">${body}</p>
        ${options}
      </div>`,
      rolls,
      flags: {
        [SYS]: {
          card: "breakthrough",
          actorUuid: actor.uuid,
          skillId: skill.id,
          success
        }
      }
    });
    return success;
  }
