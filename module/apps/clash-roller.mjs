import { CLASH, severityForDamage, dieSize } from "../config.mjs";

const SYS = "clash-system";
const TEMPLATES = {
  rollDialog: `systems/${SYS}/templates/dialog/roll-dialog.hbs`,
  rollCard: `systems/${SYS}/templates/chat/roll-card.hbs`,
  attackCard: `systems/${SYS}/templates/chat/attack-card.hbs`,
  resultCard: `systems/${SYS}/templates/chat/result-card.hbs`,
  treatmentCard: `systems/${SYS}/templates/chat/treatment-card.hbs`,
  groupCard: `systems/${SYS}/templates/chat/group-card.hbs`,
  groupResultCard: `systems/${SYS}/templates/chat/group-result-card.hbs`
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
   * @param {boolean} [options.allowGroup]     Whether to offer the Group CLASH Lead option.
   * @returns {Promise<object|null>} Roll package, or null if cancelled.
   */
  static async prompt(actor, { skill = null, attribute = null, title = null, isDefense = false, allowGroup = false } = {}) {
    attribute = attribute ?? skill?.system.attribute ?? "force";
    const die = actor.attributeDie(attribute);
    const level = skill ? skill.system.level : 1;
    const penalty = actor.injuryPenalty ?? 0;
    const burnAvailable = actor.system.burn?.value ?? 0;

    // For defense rolls, let the defender pick any of their skills (defense skills first).
    let skillChoices = null;
    if (isDefense) {
      const skills = actor.skills.filter(s => s.system.isRollable);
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

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.rollDialog, {
      actor,
      config: CLASH,
      skill,
      isDefense,
      allowGroup,
      skillChoices,
      attribute,
      attributes: Object.entries(CLASH.attributes).map(([k, v]) => ({
        key: k,
        label: game.i18n.localize(v),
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
          label: game.i18n.localize("CLASH.Roll.RollButton"),
          icon: "fa-solid fa-dice-d20",
          default: true,
          callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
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

    return this.#buildRoll(actor, { skill, attribute, formData: result, isDefense });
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
      const tradeoffRow = form.querySelector("[data-tradeoff-row]");
      if (tradeoffRow) tradeoffRow.classList.toggle("hidden", !data.gambit);
    };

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
  static async #buildRoll(actor, { skill, attribute, formData, isDefense }) {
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
      scale: Math.max(0, Number(formData.scale) || 0),
      reach: !!formData.reach,
      duration: Math.max(0, Number(formData.duration) || 0),
      gambit: !!formData.gambit,
      tradeoff: (formData.tradeoff ?? "").trim()
    };
    const cost = this.#burnCost(burns) + (burns.reach ? 0 : 0);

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
    const roll = new Roll(formula, actor.getRollData());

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
      groupLead: !!formData.groupLead
    };
  }

  /* -------------------------------------------- */
  /*  Action Entry Point                          */
  /* -------------------------------------------- */

  /**
   * Perform an action roll from an actor sheet. Dispatches to the correct flow:
   * - Stabilization skill + injured target -> Treatment CLASH (both pools roll together).
   * - Any roll with a target -> opposed CLASH: the attacker's dice are HELD,
   *   then rolled simultaneously with the defense when the defender answers.
   * - Otherwise -> plain skill roll card (rolled immediately).
   * @param {Actor} actor
   * @param {object} options
   * @param {Item|null} [options.skill]
   * @param {string|null} [options.attribute]
   */
  static async performAction(actor, { skill = null, attribute = null } = {}) {
    const pkg = await this.prompt(actor, { skill, attribute, allowGroup: true });
    if (!pkg) return;

    const targetToken = game.user.targets.first() ?? null;
    const target = targetToken?.actor ?? null;

    if (pkg.groupLead) {
      return this.#createGroupCard(pkg, target, targetToken);
    }
    if (target && skill?.system.type === "stabilization" && target.system.needsStabilization) {
      return this.#resolveTreatment(pkg, target);
    }
    if (target && target !== actor) {
      return this.#createAttackCard(pkg, target, targetToken);
    }
    await pkg.roll.evaluate();
    return this.#createRollCard(pkg);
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
   * answers, so both sides roll and reveal simultaneously.
   */
  static async #createAttackCard(pkg, target, targetToken) {
    const context = await this.#cardContext(pkg);
    context.targetName = targetToken?.name ?? target.name;
    context.targetImg = target.img;
    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.attackCard, context);
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: pkg.actor }),
      content,
      flags: {
        [SYS]: {
          card: "attack",
          resolved: false,
          attackerUuid: pkg.actor.uuid,
          targetUuid: target.uuid,
          targetName: targetToken?.name ?? target.name,
          skillId: pkg.skill?.id ?? null,
          skillName: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
            attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
          }),
          isAttack: !pkg.skill || pkg.skill.system.type === "attack",
          formula: pkg.formula,
          burns: pkg.burns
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
   */
  static async #resolveClash(attackMessage, defensePkg) {
    const flags = attackMessage.flags[SYS];
    const attacker = await fromUuid(flags.attackerUuid);

    // Roll both sides at the same instant.
    let attackRoll = await new Roll(flags.formula).evaluate();
    let defenseRoll = await defensePkg.roll.evaluate();
    let attackTotal = attackRoll.total;
    let defenseTotal = defenseRoll.total;
    const rolls = [attackRoll, defenseRoll];
    const rerolls = [];

    // Ties are rerolled until a clear winner emerges.
    let guard = 0;
    while (attackTotal === defenseTotal && guard++ < 20) {
      const ra = await new Roll(flags.formula).evaluate();
      const rd = await new Roll(defensePkg.formula).evaluate();
      rolls.push(ra, rd);
      rerolls.push({ attack: ra.total, defense: rd.total });
      attackRoll = ra;
      defenseRoll = rd;
      attackTotal = ra.total;
      defenseTotal = rd.total;
    }

    const attackerWins = attackTotal > defenseTotal;
    const isAttack = flags.isAttack !== false;
    const damage = attackerWins && isAttack ? attackTotal - defenseTotal : 0;
    const severity = severityForDamage(damage);

    const context = {
      attackerName: attacker?.name ?? game.i18n.localize("CLASH.Unknown"),
      attackerImg: attacker?.img,
      defenderName: flags.targetName,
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
      winnerName: attackerWins ? (attacker?.name ?? "?") : flags.targetName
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
          targetUuid: flags.targetUuid,
          attackerWins,
          damage,
          severity,
          skillName: flags.skillName,
          // Advancement: the winner may mark a success on the skill they used.
          successActorUuid: attackerWins ? flags.attackerUuid : flags.targetUuid,
          successSkillId: attackerWins ? flags.skillId : (defensePkg.skill?.id ?? null)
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
  static async #createGroupCard(pkg, target, targetToken) {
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
      targetUuid: (target && target !== pkg.actor) ? target.uuid : null,
      targetName: (target && target !== pkg.actor) ? (targetToken?.name ?? target.name) : null,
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
    return foundry.applications.handlebars.renderTemplate(TEMPLATES.groupCard, {
      ...flags,
      attributeLabel: game.i18n.localize(CLASH.attributes[flags.attribute]),
      hasSupporters: flags.supporters.length > 0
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
   * Handle the GM's "Resolve Group CLASH" button. The opposition is either the
   * targeted actor's defense pool or a GM-defined task pool. Everything —
   * Lead pool, every support die, and the opposition — rolls simultaneously.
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
    let opposition;
    const target = flags.targetUuid ? await fromUuid(flags.targetUuid) : null;
    if (target) {
      const defaultSkill = target.items.find(i => i.type === "skill" && i.system.type === "defense") ?? null;
      const pkg = await this.prompt(target, {
        skill: defaultSkill,
        attribute: defaultSkill?.system.attribute ?? "deftness",
        isDefense: true,
        title: game.i18n.format("CLASH.Roll.DefendAgainst", { name: flags.skillName })
      });
      if (!pkg) return;
      opposition = {
        name: flags.targetName ?? target.name,
        skillName: pkg.skill?.name ?? game.i18n.format("CLASH.Roll.UntrainedLabel", {
          attribute: game.i18n.localize(CLASH.attributes[pkg.attribute])
        }),
        formula: pkg.formula,
        die: target.attributeDie(pkg.attribute)
      };
    } else {
      opposition = await this.#promptTaskPool();
      if (!opposition) return;
    }

    // Support cutoff: half the die size of the opposing pool (d8 task -> 4).
    const cutoff = Math.ceil(dieSize(opposition.die) / 2);

    // Roll everything at the same instant; ties repeat the entire CLASH.
    const rolls = [];
    let leadRoll, oppositionRoll, supportResults, groupTotal, oppositionTotal;
    let rerollCount = -1;
    let guard = 0;
    do {
      leadRoll = await new Roll(flags.formula).evaluate();
      oppositionRoll = await new Roll(opposition.formula).evaluate();
      supportResults = [];
      for (const s of flags.supporters) {
        const roll = await new Roll(`1${s.die}`).evaluate();
        rolls.push(roll);
        supportResults.push({ ...s, total: roll.total, success: roll.total >= cutoff });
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
          targetUuid: flags.targetUuid,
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

    const count = Math.clamp(Number(result.count) || 3, 1, 12);
    const die = CLASH.dieSteps.includes(result.die) ? result.die : "d8";
    const modifier = Number(result.modifier) || 0;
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
    const injuryRoll = await new Roll(`1${injuryDie}`).evaluate();
    let injuryTotal = injuryRoll.total;
    const rolls = [pkg.roll, injuryRoll];

    let guard = 0;
    while (healerTotal === injuryTotal && guard++ < 20) {
      const rh = await new Roll(pkg.formula).evaluate();
      const ri = await new Roll(`1${injuryDie}`).evaluate();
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
   * against a matching GM pool. Ties reroll. Success resets the skill's marks.
   * @param {Actor} actor
   * @param {Item} skill
   */
  static async breakthrough(actor, skill) {
    if ((skill.system.successes ?? 0) < 1) {
      return ui.notifications.warn(game.i18n.localize("CLASH.Warn.NoSuccesses"));
    }

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CLASH.Advancement.Breakthrough") },
      content: `<p>${game.i18n.format("CLASH.Advancement.ConfirmBody", { skill: skill.name, pool: `${skill.system.level}${actor.attributeDie(skill.system.attribute)}` })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    const formula = `${skill.system.level}${actor.attributeDie(skill.system.attribute)}`;
    let playerRoll = await new Roll(formula).evaluate();
    let gmRoll = await new Roll(formula).evaluate();
    const rolls = [playerRoll, gmRoll];
    let guard = 0;
    while (playerRoll.total === gmRoll.total && guard++ < 20) {
      playerRoll = await new Roll(formula).evaluate();
      gmRoll = await new Roll(formula).evaluate();
      rolls.push(playerRoll, gmRoll);
    }
    const success = playerRoll.total > gmRoll.total;

    if (success) await skill.update({ "system.successes": 0 });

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

    return ChatMessage.create({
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
  }
}
