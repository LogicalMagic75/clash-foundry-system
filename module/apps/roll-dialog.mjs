/**
 * The skill/pool configuration dialog shared by every CLASH roll.
 */
import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { attributeRoll } from "../dice-appearance.mjs";
import { selectScaleTargets } from "../pools.mjs";

const TEMPLATES = {
  rollDialog: `systems/${SYS}/templates/dialog/roll-dialog.hbs`
};

export class RollDialog {

  /**
   * Prompt the user to configure a skill dice pool roll.
   * @param {Actor} actor
   * @param {object} options
   * @param {Item|null} [options.skill]        A skill item, or null for an untrained roll.
   * @param {string|null} [options.attribute]  Attribute key for untrained rolls or overrides.
   * @param {string} [options.title]           Dialog title override.
   * @param {boolean} [options.isDefense]      Whether this pool defends in an opposed CLASH.
   * @param {boolean} [options.defenseOnly]    Limit the defense skill list to `defense` skills.
   * @param {string|null} [options.skillType]  With `isDefense`, list only skills of this type.
   * @param {boolean} [options.allowGroup]     Whether to offer the Group CLASH Lead option.
   * @param {boolean} [options.selectTarget]   Require an explicit target/opposition choice in the dialog.
   * @param {string|null} [options.pickerLabel]  Label for the skill picker (defense dialogs only).
   * @returns {Promise<object|null>} Roll package, or null if cancelled.
   */
  static async prompt(actor, { skill = null, attribute = null, title = null, isDefense = false, defenseOnly = false, skillType = null, allowGroup = false, selectTarget = false, confirmLabel = null, pickerLabel = null } = {}) {
    attribute = attribute ?? skill?.system.attribute ?? "force";
    const die = actor.attributeDie(attribute);
    const level = skill ? skill.system.level : 1;
    const penalty = actor.injuryPenalty ?? 0;
    const burnAvailable = actor.system.burn?.value ?? 0;

    // For defense rolls, let the defender pick any of their skills (defense skills first).
    // A multi-target defense may narrow the list to actual Defense-type skills, and the
    // Initiative prompt to Initiative-type skills — for which an untrained roll is
    // always raw Deftness (Core Rules §6.2).
    let skillChoices = null;
    let picker = pickerLabel ?? "CLASH.Roll.DefenseSkill";
    let untrainedAttributes = Object.keys(CLASH.attributes);
    if (isDefense) {
      const type = defenseOnly ? "defense" : skillType;
      if (type === "initiative") {
        picker = "CLASH.Initiative.PickerLabel";
        untrainedAttributes = ["deftness"];
      }
      const skills = actor.skills.filter(s => s.system.isRollable && (!type || s.system.type === type));
      skillChoices = skills
        .sort((a, b) => {
          const da = a.system.type === "defense" ? 0 : 1;
          const db = b.system.type === "defense" ? 0 : 1;
          return da - db || a.name.localeCompare(b.name);
        })
        .map(s => ({
          id: s.id,
          label: `${s.name} (${s.system.level}${actor.attributeDie(s.system.attribute)})`,
          selected: skill?.id === s.id
        }));
    }

    // Action rolls must name an opposition. Targeted tokens come first; otherwise the
    // player explicitly chooses who decides (GM) or a GM-defined task pool.
    const targetChoices = selectTarget ? this.#targetedChoices(actor) : [];
    const selectedTarget = targetChoices[0]?.value ?? "";
    const chooseHint = game.i18n.localize("CLASH.Roll.OppositionChooseHint");
    const oppositionOptions = selectTarget ? [
      ...targetChoices.map(choice => ({
        value: choice.value,
        label: choice.label,
        hint: choice.hint,
        selected: choice.value === selectedTarget
      })),
      {
        value: "gm",
        label: game.i18n.localize("CLASH.Roll.OppositionGM"),
        hint: game.i18n.localize("CLASH.Roll.OppositionGMHint"),
        selected: false
      },
      {
        value: "environmental",
        label: game.i18n.localize("CLASH.Roll.OppositionEnvironmental"),
        hint: game.i18n.localize("CLASH.Roll.OppositionEnvironmentalHint"),
        selected: false
      }
    ] : [];
    const initialOppositionHint = targetChoices[0]?.hint ?? chooseHint;

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.rollDialog, {
      actor,
      config: CLASH,
      skill,
      isDefense,
      allowGroup,
      selectTarget,
      oppositionOptions,
      hasOpposition: !!selectedTarget,
      chooseHint,
      initialOppositionHint,
      skillChoices,
      pickerLabel: picker,
      attribute,
      attributes: untrainedAttributes.map(k => ({
        key: k,
        label: game.i18n.localize(CLASH.attributes[k]),
        die: actor.attributeDie(k),
        selected: k === attribute
      })),
      level,
      die,
      penalty,
      burnAvailable,
      pool: `${level}${die}`
    });

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: title ?? game.i18n.localize(isDefense ? "CLASH.Roll.DefenseTitle" : "CLASH.Roll.Title"), icon: "fa-solid fa-dice" },
      position: { width: 420 },
      classes: ["clash", "clash-roll-dialog"],
      content,
      rejectClose: false,
      render: (event, dialog) => this.#activateDialogListeners(dialog.element, actor),
      buttons: [
        {
          action: "roll",
          label: game.i18n.localize(confirmLabel ?? "CLASH.Roll.RollButton"),
          icon: "fa-solid fa-dice-d20",
          default: true,
          callback: (event, button) => {
            const data = new foundry.applications.ux.FormDataExtended(button.form).object;
            data.scaleTargets = [...button.form.querySelectorAll("[name='scaleTarget']:checked")].map(input => input.value);
            // The checklist can be empty if tokens were targeted after the
            // dialog rendered: fall back to the live targeting set.
            if (!data.scaleTargets.length) {
              data.scaleTargets = [...(game.user.targets ?? [])].map(token => token.actor?.uuid).filter(Boolean);
            }
            return data;
          }
        },
        {
          action: "cancel",
          label: game.i18n.localize("CLASH.Cancel"),
          icon: "fa-solid fa-times",
          callback: () => null
        }
      ]
    });
    if (!result || typeof result !== "object") return null;

    if (selectTarget) {
      const scale = Math.max(0, Number(result.scale) || 0);
      const scaleTargets = Array.isArray(result.scaleTargets) ? result.scaleTargets : [];
      if (scale > 0) {
        if (!scaleTargets.length) {
          ui.notifications.warn(game.i18n.localize("CLASH.Roll.ScaleTargetsRequired"));
          return null;
        }
      } else if (!this.#parseOpposition(result.opposition, targetChoices, actor)) {
        ui.notifications.warn(game.i18n.localize("CLASH.Roll.OppositionRequired"));
        return null;
      }
    }

    return this.#buildRoll(actor, {
      skill,
      attribute,
      formData: result,
      isDefense,
      selectTarget,
      targetChoices
    });
  }

  /** Build the available target choices from the user's targeted tokens. */
  static #targetedChoices(actor) {
    const choices = [];
    const seen = new Set();
    for (const token of game.user.targets ?? []) {
      const targetActor = token.actor;
      if (!targetActor) continue;
      const value = `target:${targetActor.uuid}`;
      if (seen.has(value)) continue;
      seen.add(value);
      const name = token.name ?? targetActor.name;
      const isSelf = targetActor === actor;
      choices.push({
        value,
        actor: targetActor,
        token,
        tokenName: name,
        isSelf,
        label: game.i18n.format(isSelf ? "CLASH.Roll.OppositionSelf" : "CLASH.Roll.OppositionTarget", { name }),
        hint: game.i18n.format(isSelf ? "CLASH.Roll.OppositionSelfHint" : "CLASH.Roll.OppositionTargetHint", { name })
      });
    }
    return choices;
  }

  /** Parse the opposition select value into a target, GM-decides, or environmental choice. */
  static #parseOpposition(raw, targetChoices, actor) {
    const value = String(raw ?? "");
    if (!value) return null;
    if (value === "gm") return { kind: "gm" };
    if (value === "environmental") return { kind: "environmental" };
    if (!value.startsWith("target:")) return null;
    const choice = targetChoices.find(option => option.value === value);
    if (!choice) return null;
    return {
      kind: "target",
      actor: choice.actor,
      token: choice.token,
      tokenName: choice.tokenName,
      isSelf: choice.actor === actor
    };
  }

  /** Wire live cost/pool preview inside the roll dialog. */
  static #activateDialogListeners(element, actor) {
    const form = element.querySelector("form") ?? element;
    const configEl = element.querySelector("[data-roll-config]");
    const update = () => {
      const data = new foundry.applications.ux.FormDataExtended(form).object;
      const cost = this.#burnCost(data);
      const available = actor.system.burn?.value ?? 0;

      // Pool preview
      let level, die;
      const skillSelect = form.querySelector("[name='skillId']");
      if (skillSelect) {
        const chosen = actor.items.get(skillSelect.value);
        if (chosen) {
          level = chosen.system.level;
          die = actor.attributeDie(chosen.system.attribute);
        } else {
          const attr = form.querySelector("[name='attribute']")?.value ?? "deftness";
          level = 1;
          die = actor.attributeDie(attr);
        }
      } else {
        const attrSelect = form.querySelector("[name='attribute']");
        level = Number(configEl?.dataset.level ?? 1);
        die = attrSelect ? actor.attributeDie(attrSelect.value) : configEl?.dataset.die;
      }
      const dice = level + (data.upperHand ? 1 : 0) + (Number(data.potency) || 0) + (Number(data.extraDice) || 0);

      const poolEl = form.querySelector("[data-pool-preview]");
      if (poolEl) poolEl.textContent = `${dice}${die}`;

      const costEl = form.querySelector("[data-burn-cost]");
      if (costEl) {
        costEl.textContent = String(cost);
        costEl.classList.toggle("over-budget", !data.gambit && cost > available);
      }
      const gambitRow = form.querySelector("[data-gambit-row]");
      if (gambitRow) gambitRow.classList.toggle("hidden", cost === 0);
      const scaleActive = Number(data.scale) > 0;
      const scaleHint = form.querySelector("[data-scale-hint]");
      if (scaleHint) scaleHint.classList.toggle("hidden", !scaleActive);
      const tradeoffRow = form.querySelector("[data-tradeoff-row]");
      if (tradeoffRow) tradeoffRow.classList.toggle("hidden", !data.gambit);

      // Scale swaps the single opposition for the multi-target checklist.
      const single = form.querySelector("[data-single-target]");
      if (single) {
        single.classList.toggle("clash-scale-disabled", scaleActive);
        const select = single.querySelector("[name='opposition']");
        if (select) select.disabled = scaleActive;
      }
      const multi = form.querySelector("[data-scale-targets]");
      if (multi) multi.classList.toggle("hidden", !scaleActive);

      const oppositionSelect = form.querySelector("[name='opposition']");
      const oppositionHint = form.querySelector("[data-opposition-hint]");
      if (oppositionSelect && oppositionHint) {
        const option = oppositionSelect.selectedOptions?.[0];
        oppositionHint.textContent = option?.dataset.hint ?? "";
        oppositionHint.classList.toggle("clash-hint-invalid", !oppositionSelect.value && !scaleActive);
      }
    };

    // The Scale checklist follows the live targeting set: tokens can be
    // targeted or released while the dialog is open.
    const scaleList = form.querySelector("[data-scale-choice-list]");
    if (scaleList) {
      const renderTargets = () => {
        const previous = new Map([...scaleList.querySelectorAll("input")].map(input => [input.value, input.checked]));
        const seen = new Set();
        const choices = [];
        for (const token of game.user.targets ?? []) {
          const target = token.actor;
          if (!target || target === actor || seen.has(target.uuid)) continue;
          seen.add(target.uuid);
          choices.push({ uuid: target.uuid, name: token.name ?? target.name, img: target.img });
        }

        scaleList.replaceChildren(...choices.map(choice => {
          const label = document.createElement("label");
          label.className = "clash-scale-choice";
          const input = document.createElement("input");
          input.type = "checkbox";
          input.name = "scaleTarget";
          input.value = choice.uuid;
          input.checked = previous.has(choice.uuid) ? previous.get(choice.uuid) : true;
          const img = document.createElement("img");
          img.src = choice.img;
          img.alt = "";
          const span = document.createElement("span");
          span.textContent = game.i18n.format("CLASH.Roll.OppositionTarget", { name: choice.name });
          label.append(input, img, span);
          return label;
        }));

        const emptyHint = form.querySelector("[data-scale-empty]");
        if (emptyHint) emptyHint.classList.toggle("hidden", choices.length > 0);
      };
      renderTargets();
      const onTarget = user => {
        if (!element.isConnected) {
          Hooks.off("targetToken", onTarget);
          return;
        }
        if (user === game.user) renderTargets();
      };
      Hooks.on("targetToken", onTarget);
    }

    // Required choice: block the Roll button before the dialog closes.
    form.addEventListener("click", event => {
      const button = event.target.closest?.('button[data-action="roll"]');
      if (!button) return;
      // Scale only replaces the opposition picker on action rolls; a defense
      // dialog has no target picker and keeps its normal Roll button.
      const scaleActive = !!form.querySelector("[name='opposition']")
        && Number(form.querySelector("[name='scale']")?.value) > 0;
      if (scaleActive) {
        const hasTarget = form.querySelectorAll("[name='scaleTarget']:checked").length
          || (game.user.targets?.size ?? 0) > 0;
        if (hasTarget) return;
        event.preventDefault();
        event.stopPropagation();
        ui.notifications?.warn(game.i18n.localize("CLASH.Roll.ScaleTargetsRequired"));
        return;
      }
      const oppositionSelect = form.querySelector("[name='opposition']");
      if (!oppositionSelect || oppositionSelect.value) return;
      event.preventDefault();
      event.stopPropagation();
      oppositionSelect.focus();
      const oppositionHint = form.querySelector("[data-opposition-hint]");
      if (oppositionHint) oppositionHint.classList.add("clash-hint-invalid");
      ui.notifications?.warn(game.i18n.localize("CLASH.Roll.OppositionRequired"));
    }, { capture: true });

    form.addEventListener("click", event => {
      const btn = event.target.closest("[data-clash-step]");
      if (!btn || !form.contains(btn)) return;
      event.preventDefault();
      const input = btn.closest(".clash-stepper")?.querySelector("input[type='number']");
      if (!input || input.disabled) return;
      const delta = Number(btn.dataset.clashStep) || 0;
      const step = Number(input.step) || 1;
      let value = (Number(input.value) || 0) + (delta * step);
      if (input.min !== "") value = Math.max(Number(input.min), value);
      if (input.max !== "") value = Math.min(Number(input.max), value);
      input.value = String(value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    form.addEventListener("change", update);
    form.addEventListener("input", update);
    update();
  }

  /** Total Burn Charge cost of the configured effects. */
  static #burnCost(data) {
    let cost = 0;
    cost += Number(data.potency) || 0;
    cost += Number(data.scale) || 0;
    cost += Number(data.duration) || 0;
    if (data.reach) cost += 1;
    return cost;
  }

  /**
   * Build and evaluate the roll from dialog form data. Spends Burn Charges.
   * @returns {Promise<object|null>}
   */
  static async #buildRoll(actor, { skill, attribute, formData, isDefense, selectTarget = false, targetChoices = [] }) {
    // Resolve the targets before spending any Burn Charges. Scale replaces the
    // single opposition with the checked target list.
    const scale = Math.max(0, Number(formData.scale) || 0);
    let opposition = null;
    let scaleTargets = [];
    if (selectTarget) {
      if (scale > 0) {
        const uuids = [...new Set(Array.isArray(formData.scaleTargets) ? formData.scaleTargets : [])];
        scaleTargets = (await Promise.all(uuids.map(uuid => fromUuid(uuid)))).filter(Boolean);
        if (!scaleTargets.length) return null;
      } else {
        opposition = this.#parseOpposition(formData.opposition, targetChoices, actor);
        if (!opposition) return null;
      }
    }

    // Defense dialogs allow switching skill / untrained attribute at roll time.
    if (isDefense) {
      if (formData.skillId) {
        const chosen = actor.items.get(formData.skillId);
        if (chosen) {
          skill = chosen;
          attribute = chosen.system.attribute;
        } else {
          skill = null;
          attribute = formData.attribute || "deftness";
        }
      } else {
        skill = null;
        attribute = formData.attribute || "deftness";
      }
    } else if (!skill && formData.attribute) {
      attribute = formData.attribute;
    }

    const burns = {
      potency: Math.max(0, Number(formData.potency) || 0),
      scale,
      reach: !!formData.reach,
      duration: Math.max(0, Number(formData.duration) || 0),
      gambit: !!formData.gambit,
      tradeoff: (formData.tradeoff ?? "").trim()
    };
    const cost = this.#burnCost(burns);

    // Never charge for a Scale attack with nobody legal to hit.
    if (selectTarget && burns.scale > 0 && !selectScaleTargets(scaleTargets, actor, burns.scale).targets.length) {
      ui.notifications.warn(game.i18n.localize("CLASH.MultiTarget.NoActors"));
      return null;
    }

    // Pay for Burns (a Gambit performs the Burn without spending charges).
    if (cost > 0 && !burns.gambit) {
      const paid = await actor.spendBurn(cost);
      if (!paid) return null;
    }

    const die = actor.attributeDie(attribute);
    const level = skill ? skill.system.level : 1;
    const upperHand = !!formData.upperHand;
    const extraDice = Math.max(0, Number(formData.extraDice) || 0);
    const situational = Number(formData.situational) || 0;
    const penalty = actor.injuryPenalty ?? 0;

    const diceCount = level + (upperHand ? 1 : 0) + burns.potency + extraDice;
    const flat = situational - penalty;
    let formula = `${diceCount}${die}`;
    if (flat !== 0) formula += flat > 0 ? ` + ${flat}` : ` - ${Math.abs(flat)}`;

    // The roll is NOT evaluated here. Each flow decides when the dice actually
    // fall: instantly for unopposed rolls, but simultaneously with the
    // opposition for opposed CLASHes.
    const roll = attributeRoll(new Roll(formula, actor.getRollData()), actor);

    return {
      actor,
      skill: skill ?? null,
      attribute,
      formula,
      roll,
      burns,
      burnCost: cost,
      upperHand,
      situational,
      penalty,
      untrained: !skill,
      groupLead: !!formData.groupLead,
      opposition,
      scaleTargets
    };
  }
}
