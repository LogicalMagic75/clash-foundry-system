/**
 * Shared defense prompt for opposed CLASH resolution.
 */
import { CLASH } from "../config.mjs";
import { RollDialog } from "./roll-dialog.mjs";

/**
 * Prompt the defender's defense pool for an opposed CLASH and package the
 * opposition values group resolution needs.
 * @param {Actor} defender
 * @param {string|null} displayName
 * @param {string} attackSkillName
 * @returns {Promise<{pkg: object, opposition: object}|null>}
 */
export async function promptDefenseOpposition(defender, displayName, attackSkillName) {
  const defaultSkill = defender.items.find(i => i.type === "skill" && i.system.type === "defense") ?? null;
  const pkg = await RollDialog.prompt(defender, {
    skill: defaultSkill,
    attribute: defaultSkill?.system.attribute ?? "deftness",
    isDefense: true,
    title: game.i18n.format("CLASH.Roll.DefendAgainst", { name: attackSkillName })
  });
  if (!pkg) return null;
  return {
    pkg,
    opposition: {
      name: displayName ?? defender.name,
      skillName: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
        attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
      }),
      formula: pkg.formula,
      die: defender.attributeDie(pkg.attribute)
    }
  };
}
