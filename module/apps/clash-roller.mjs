import { CLASH, severityForDamage, dieSize } from "../config.mjs";
import { breakthroughUpdates } from "../advancement.mjs";
import { attributeRoll } from "../dice-appearance.mjs";
import { scaleTargetCap, selectScaleTargets } from "../pools.mjs";

const SYS = "clash-system";
const TEMPLATES = {
  rollDialog: `systems/${SYS}/templates/dialog/roll-dialog.hbs`,
  rollCard: `systems/${SYS}/templates/chat/roll-card.hbs`,
  attackCard: `systems/${SYS}/templates/chat/attack-card.hbs`,
  resultCard: `systems/${SYS}/templates/chat/result-card.hbs`,
  treatmentCard: `systems/${SYS}/templates/chat/treatment-card.hbs`,
  groupCard: `systems/${SYS}/templates/chat/group-card.hbs`,
  groupResultCard: `systems/${SYS}/templates/chat/group-result-card.hbs`,
  oppositionDialog: `systems/${SYS}/templates/dialog/opposition-dialog.hbs`
};

/**
 * The CLASH roll engine: builds skill dice pools, applies Burns and modifiers,
 * and resolves opposed CLASHes through chat cards.
 */
export class ClashRoller {

  /* -------------------------------------------- */
  /*  Dialog                                      */
  /* -------------------------------------------- */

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

  /**
   * Evaluate a pool formula, attributed to its actor when one is known.
   * A pool with no actor (a GM-defined task pool) is attributed to the GM.
   */
  static async #evaluateRoll(formula, actor = null, user = null) {
    return attributeRoll(new Roll(formula), actor, user).evaluate();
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
    const cost = this.#burnCost(burns) + (burns.reach ? 0 : 0);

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
        return this.#createGroupCard(pkg, opposition.actor, opposition.token, "target");
      }
      const kind = opposition.kind === "target" ? "gm" : opposition.kind;
      return this.#createGroupCard(pkg, null, null, kind);
    }

    if (opposition.kind === "target") {
      const target = opposition.actor;
      if (skill?.system.type === "stabilization" && target.system.needsStabilization) {
        return this.#resolveTreatment(pkg, target);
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
    if (flags.resolved || this.#findResult(message.id)) {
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
    let attackRoll = await this.#evaluateRoll(flags.formula, attacker);
    let defenseRoll = await defensePkg.roll.evaluate();
    let attackTotal = attackRoll.total;
    let defenseTotal = defenseRoll.total;
    const rolls = [attackRoll, defenseRoll];
    const rerolls = [];

    // Ties are rerolled until a clear winner emerges.
    let guard = 0;
    while (attackTotal === defenseTotal && guard++ < 20) {
      const ra = await this.#evaluateRoll(flags.formula, attacker);
      const rd = await this.#evaluateRoll(defensePkg.formula, defensePkg.actor);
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

  /** Find an existing result message for a pending attack card. */
  static #findResult(attackMessageId) {
    return game.messages.find(m => m.flags[SYS]?.resolves === attackMessageId);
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
    if (flags.resolved || this.#findResult(message.id)) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.AlreadyResolved"));
    }

    if (flags.oppositionKind === "environmental") {
      const opposition = await this.#promptTaskPool();
      if (!opposition) return;
      return this.#resolveTaskClash(message, opposition);
    }

    const choice = await this.#promptOppositionChoice({ allowUnopposed: true });
    if (!choice) return;
    if (choice.kind === "unopposed") return this.#resolveUnopposed(message);
    if (choice.kind === "task") return this.#resolveTaskClash(message, choice.opposition);
    if (choice.kind === "actor") {
      const defender = choice.actor;
      const defended = await this.#promptDefenseOpposition(defender, null, flags.skillName);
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

    let attackRoll = await this.#evaluateRoll(flags.formula, attacker);
    let oppositionRoll = await this.#evaluateRoll(opposition.formula, null, game.users.activeGM);
    let attackTotal = attackRoll.total;
    let oppositionTotal = oppositionRoll.total;
    const rolls = [attackRoll, oppositionRoll];
    const rerolls = [];

    let guard = 0;
    while (attackTotal === oppositionTotal && guard++ < 20) {
      const ra = await this.#evaluateRoll(flags.formula, attacker);
      const ro = await this.#evaluateRoll(opposition.formula, null, game.users.activeGM);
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

  /**
   * Ask the GM how to oppose an open pool: a defending actor, a task pool, or
   * (when allowed) letting the roll stand unopposed.
   * @param {object} [options]
   * @param {boolean} [options.allowUnopposed=true]
   * @returns {Promise<{kind: "actor", actor: Actor}|{kind: "task", opposition: object}|{kind: "unopposed"}|null>}
   */
  static async #promptOppositionChoice({ allowUnopposed = true } = {}) {
    const actors = game.actors
      .filter(actor => actor.type === "character" || actor.type === "npc")
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === "character" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    const gmTarget = game.user.targets?.first?.()?.actor ?? null;
    const defaultActor = actors.find(actor => actor === gmTarget) ?? actors[0] ?? null;
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.oppositionDialog, {
      hasActors: actors.length > 0,
      actorSelected: !!defaultActor,
      taskSelected: !defaultActor,
      allowUnopposed,
      actors: actors.map(actor => ({
        uuid: actor.uuid,
        name: actor.name,
        typeLabel: game.i18n.localize(`TYPES.Actor.${actor.type}`),
        selected: actor === defaultActor
      })),
      dieSteps: CLASH.dieSteps.map(die => ({ value: die, selected: die === "d8" }))
    });
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Opposition.Title"), icon: "fa-solid fa-scale-balanced" },
      position: { width: 420 },
      classes: ["clash", "clash-roll-dialog"],
      content,
      rejectClose: false,
      render: (event, dialog) => this.#activateOppositionDialog(dialog.element),
      buttons: [
        {
          action: "ok",
          label: game.i18n.localize("CLASH.Opposition.Confirm"),
          icon: "fa-solid fa-dice",
          default: true,
          callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
        },
        { action: "cancel", label: game.i18n.localize("CLASH.Cancel"), icon: "fa-solid fa-times", callback: () => null }
      ]
    });
    if (!result || typeof result !== "object") return null;

    const mode = result.mode;
    if (mode === "actor") {
      const actor = result.actorUuid ? await fromUuid(result.actorUuid) : null;
      if (!actor) {
        ui.notifications.error(game.i18n.localize("CLASH.Warn.TargetMissing"));
        return null;
      }
      return { kind: "actor", actor };
    }
    if (mode === "unopposed" && allowUnopposed) return { kind: "unopposed" };
    return { kind: "task", opposition: this.#taskPoolFromData(result) };
  }

  /** Toggle the opposition dialog panels for the selected mode. */
  static #activateOppositionDialog(element) {
    const form = element.querySelector("form") ?? element;
    const update = () => {
      const mode = form.querySelector("[name='mode']")?.value ?? "task";
      for (const panel of form.querySelectorAll("[data-mode-panel]")) {
        panel.classList.toggle("hidden", panel.dataset.modePanel !== mode);
      }
    };
    form.addEventListener("change", update);
    form.addEventListener("input", update);
    update();
  }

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
  static async #createGroupCard(pkg, target, targetToken, oppositionKind = "target") {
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
      isAttack: pkg.skill?.system.type === "attack",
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
   * allowed to update the message (author or GM).
   * @param {ChatMessage} message
   * @param {string} actorUuid
   */
  static async applyGroupJoin(message, actorUuid) {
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
   * Prompt the defender's defense pool for an opposed CLASH and package the
   * opposition values group resolution needs.
   */
  static async #promptDefenseOpposition(defender, displayName, attackSkillName) {
    const defaultSkill = defender.items.find(i => i.type === "skill" && i.system.type === "defense") ?? null;
    const pkg = await this.prompt(defender, {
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
    if (flags.resolved || this.#findResult(message.id)) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.AlreadyResolved"));
    }

    // Determine the opposing pool.
    let target = flags.targetUuid ? await fromUuid(flags.targetUuid) : null;
    let targetName = flags.targetName ?? target?.name ?? null;
    let opposition;
    if (target) {
      const defended = await this.#promptDefenseOpposition(target, targetName, flags.skillName);
      if (!defended) return;
      opposition = defended.opposition;
    } else if (flags.oppositionKind === "gm") {
      const choice = await this.#promptOppositionChoice({ allowUnopposed: false });
      if (!choice) return;
      if (choice.kind === "task") {
        opposition = choice.opposition;
      } else if (choice.kind === "actor") {
        target = choice.actor;
        targetName = target.name;
        const defended = await this.#promptDefenseOpposition(target, targetName, flags.skillName);
        if (!defended) return;
        opposition = defended.opposition;
      }
    } else {
      opposition = await this.#promptTaskPool();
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
      leadRoll = await this.#evaluateRoll(flags.formula, lead);
      oppositionRoll = await this.#evaluateRoll(opposition.formula, target, target ? null : game.users.activeGM);
      supportResults = [];
      for (const s of supporters) {
        const roll = await this.#evaluateRoll(`1${s.die}`, s.actor);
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
    const damage = groupWins && flags.isAttack && target ? groupTotal - oppositionTotal : 0;
    const severity = severityForDamage(damage);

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
      winnerName: groupWins ? flags.leadName : opposition.name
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
          successActorUuid: groupWins ? flags.leadUuid : null,
          successSkillId: groupWins ? flags.skillId : null
        }
      }
    });

    if (message.canUserModify(game.user, "update")) {
      await message.update({ [`flags.${SYS}.resolved`]: true });
    }
  }

  /** GM dialog defining an opposing task pool for an untargeted Group CLASH. */
  static async #promptTaskPool() {
    const dieOptions = CLASH.dieSteps
      .map(d => `<option value="${d}" ${d === "d8" ? "selected" : ""}>${d}</option>`)
      .join("");
    const content = `
      <p class="hint">${game.i18n.localize("CLASH.Group.TaskHint")}</p>
      <div class="form-group">
        <label>${game.i18n.localize("CLASH.Group.TaskDice")}</label>
        <input type="number" name="count" value="3" min="1" max="12" step="1"/>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("CLASH.Group.TaskDie")}</label>
        <select name="die">${dieOptions}</select>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("CLASH.Roll.Situational")}</label>
        <input type="number" name="modifier" value="0" step="1"/>
      </div>`;
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("CLASH.Group.TaskTitle"), icon: "fa-solid fa-mountain" },
      position: { width: 360 },
      classes: ["clash"],
      content,
      rejectClose: false,
      buttons: [
        {
          action: "ok",
          label: game.i18n.localize("CLASH.Group.Resolve"),
          icon: "fa-solid fa-dice",
          default: true,
          callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
        },
        { action: "cancel", label: game.i18n.localize("CLASH.Cancel"), callback: () => null }
      ]
    });
    if (!result || typeof result !== "object") return null;
    return this.#taskPoolFromData(result);
  }

  /** Build a task-pool opposition object from dialog/form data. */
  static #taskPoolFromData(result) {
    const count = Math.clamp(Number(result.count) || 3, 1, 12);
    const die = CLASH.dieSteps.includes(result.die) ? result.die : "d8";
    const modifier = Math.trunc(Number(result.modifier) || 0);
    let formula = `${count}${die}`;
    if (modifier !== 0) formula += modifier > 0 ? ` + ${modifier}` : ` - ${Math.abs(modifier)}`;
    return {
      name: game.i18n.localize("CLASH.Group.TheTask"),
      skillName: null,
      formula,
      die
    };
  }

  /* -------------------------------------------- */
  /*  Treatment (Stabilization)                   */
  /* -------------------------------------------- */

  /**
   * Resolve a Treatment CLASH: healer's pool vs the target's Injury Die for their injury level.
   * @param {object} pkg      Healer roll package.
   * @param {Actor} target    The injured actor.
   */
  static async #resolveTreatment(pkg, target) {
    const level = target.system.injury.level ?? 0;
    const injuryDie = target.system.injuryDie;
    const injuryLabelKey = target.system.injuryLabelKey;

    // Lethal (level 6+) has no injury die; at that point the patient is dying/dead.
    if (!injuryDie) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.LethalUntreatable"));
    }

    // Healer and injury pools roll together.
    await pkg.roll.evaluate();
    let healerTotal = pkg.roll.total;
    const injuryRoll = await this.#evaluateRoll(`1${injuryDie}`, target);
    let injuryTotal = injuryRoll.total;
    const rolls = [pkg.roll, injuryRoll];

    let guard = 0;
    while (healerTotal === injuryTotal && guard++ < 20) {
      const rh = await this.#evaluateRoll(pkg.formula, pkg.actor);
      const ri = await this.#evaluateRoll(`1${injuryDie}`, target);
      rolls.push(rh, ri);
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
      rollHTML: await pkg.roll.render()
    };
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.treatmentCard, context);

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

  /* -------------------------------------------- */
  /*  Breakthrough (Advancement)                  */
  /* -------------------------------------------- */

  /**
   * Attempt an end-of-session Breakthrough for a skill: the player's pool
   * against a matching GM pool. Ties reroll. The attempt spends the success
   * mark; a win records the Breakthrough on the skill, and the End of Session
   * harness decides what is kept.
   * @param {Actor} actor
   * @param {Item} skill
   * @returns {Promise<boolean>}  Whether the Breakthrough was achieved.
   */
  static async breakthrough(actor, skill) {
    if (!skill.system.success) {
      ui.notifications.warn(game.i18n.localize("CLASH.Warn.NoSuccesses"));
      return false;
    }

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Advancement.Breakthrough") },
      content: `<p>${game.i18n.format("CLASH.Advancement.ConfirmBody", { skill: skill.name, pool: `${skill.system.level}${actor.attributeDie(skill.system.attribute)}` })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return false;

    const formula = `${skill.system.level}${actor.attributeDie(skill.system.attribute)}`;
    const rollPlayerPool = () => attributeRoll(new Roll(formula), actor).evaluate();
    const rollGmPool = () => attributeRoll(new Roll(formula), null, game.users.activeGM).evaluate();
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
      ? game.i18n.format("CLASH.Advancement.SuccessBody", { name: actor.name, skill: skill.name })
      : game.i18n.format("CLASH.Advancement.FailureBody", { name: actor.name, skill: skill.name });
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
        <h3><i class="fa-solid fa-arrow-trend-up"></i> ${game.i18n.localize("CLASH.Advancement.Breakthrough")}: ${skill.name}</h3>
        <div class="clash-vs-row">
          <div class="clash-vs-side"><label>${actor.name}</label><span class="clash-total">${playerRoll.total}</span></div>
          <span class="clash-vs">${game.i18n.localize("CLASH.VS")}</span>
          <div class="clash-vs-side"><label>${game.i18n.localize("CLASH.GM")}</label><span class="clash-total">${gmRoll.total}</span></div>
        </div>
        <p class="clash-outcome">${body}</p>
        ${options}
      </div>`,
      rolls
    });
    return success;
  }
}
