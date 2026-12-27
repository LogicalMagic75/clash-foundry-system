import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { acquire, escapeHTML, selectOptions } from "../utils.mjs";

const CARD = `systems/${SYS}/templates/chat/training-card.hbs`;
const DIALOG = `systems/${SYS}/templates/dialog/training-dialog.hbs`;

/**
 * Training after a kept Breakthrough (Core Rules §8.3). The GM offers training
 * from the End of Session harness when the fiction provides a trainer; the
 * owning player chooses one legal advancement from the whispered card.
 */
export class Training {

  /** In-flight guards so double-clicking cannot open two training dialogs. */
  static #opening = new Set();

  /**
   * GM trigger: whisper a training offer for one trainable skill.
   * @param {Actor} actor
   * @param {Item} skill
   * @returns {Promise<ChatMessage|null>}
   */
  static async offer(actor, skill) {
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Training.NotGM"));
      return null;
    }
    if (!actor || skill?.type !== "skill" || !skill.system.trainable) {
      ui.notifications.warn(game.i18n.localize("CLASH.Training.NothingToTrain"));
      return null;
    }

    const content = await foundry.applications.handlebars.renderTemplate(CARD, {
      actorName: actor.name,
      actorImg: actor.img,
      skillName: skill.name,
      attributeLabel: game.i18n.localize(CLASH.attributes[skill.system.attribute]),
      pool: `${skill.system.level}${actor.attributeDie(skill.system.attribute)}`,
      title: game.i18n.localize("CLASH.Training.OfferTitle"),
      body: game.i18n.format("CLASH.Training.OfferBody", { actor: actor.name, skill: skill.name }),
      buttonLabel: game.i18n.localize("CLASH.Training.Begin")
    });

    const gmIds = game.users.filter(user => user.isGM).map(user => user.id);
    const ownerIds = game.users
      .filter(user => !user.isGM && actor.testUserPermission(user, "OWNER"))
      .map(user => user.id);

    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content,
      whisper: [...new Set([...gmIds, ...ownerIds])],
      flags: {
        [SYS]: {
          card: "training",
          actorUuid: actor.uuid,
          skillId: skill.id,
          completed: false
        }
      }
    });
  }

  /**
   * Open the training dialog from a whispered card.
   * @param {ChatMessage} message
   * @returns {Promise<string|null>}  A summary of the applied advancement.
   */
  static async open(message) {
    const flags = message.flags?.[SYS] ?? {};
    if (flags.card !== "training" || flags.completed) return null;

    const actor = await fromUuid(flags.actorUuid);
    const skill = actor?.items.get(flags.skillId);
    if (!actor || skill?.type !== "skill") {
      ui.notifications.warn(game.i18n.localize("CLASH.Warn.SkillMissing"));
      return null;
    }
    if (!skill.system.trainable) {
      ui.notifications.warn(game.i18n.localize("CLASH.Training.NothingToTrain"));
      return null;
    }
    if (!skill.canUserModify(game.user, "update")) {
      ui.notifications.warn(game.i18n.localize("CLASH.Training.NotOwner"));
      return null;
    }

    const release = acquire(this.#opening, message.id);
    if (!release) return null;

    try {
      const attribute = skill.system.attribute;
      const attributeLabel = game.i18n.localize(CLASH.attributes[attribute]);
      const die = actor.attributeDie(attribute);
      const dieIndex = CLASH.dieSteps.indexOf(die);
      const nextDie = dieIndex >= 0 ? CLASH.dieSteps[dieIndex + 1] ?? null : null;
      const slots = actor.system.slots?.[attribute] ?? { used: 0, max: 0 };
      const canAttribute = !!nextDie;
      const canLevel = skill.system.level < 6;
      const canSkill = slots.used < slots.max;

      const options = [
        {
          key: "attribute",
          enabled: canAttribute,
          selected: canAttribute,
          label: game.i18n.localize("CLASH.Training.Attribute"),
          detail: canAttribute
            ? game.i18n.format("CLASH.Training.AttributeDetail", {
                attribute: attributeLabel,
                from: die,
                to: nextDie,
                slotsFrom: slots.max,
                slotsTo: CLASH.slotsForDie[nextDie] ?? slots.max
              })
            : game.i18n.format("CLASH.Training.AttributeMax", { attribute: attributeLabel })
        },
        {
          key: "level",
          enabled: canLevel,
          selected: !canAttribute && canLevel,
          label: game.i18n.localize("CLASH.Training.Level"),
          detail: canLevel
            ? game.i18n.format("CLASH.Training.LevelDetail", {
                skill: skill.name,
                from: skill.system.level,
                to: skill.system.level + 1
              })
            : game.i18n.localize("CLASH.Training.LevelMax")
        },
        {
          key: "skill",
          enabled: canSkill,
          selected: !canAttribute && !canLevel && canSkill,
          label: game.i18n.localize("CLASH.Training.NewSkill"),
          detail: canSkill
            ? game.i18n.format("CLASH.Training.NewSkillDetail", {
                attribute: attributeLabel,
                used: slots.used,
                max: slots.max
              })
            : game.i18n.format("CLASH.Training.NoSlots", { attribute: attributeLabel })
        }
      ];

      if (!options.some(option => option.enabled)) {
        ui.notifications.warn(game.i18n.localize("CLASH.Training.NoOptions"));
        return null;
      }

      const content = await foundry.applications.handlebars.renderTemplate(DIALOG, {
        actorName: actor.name,
        skillName: skill.name,
        attributeLabel,
        pool: `${skill.system.level}${die}`,
        hint: game.i18n.localize("CLASH.Training.Hint"),
        chooseOne: game.i18n.localize("CLASH.Training.ChooseOne"),
        options,
        nameLabel: game.i18n.localize("CLASH.Skill.Name"),
        typeLabel: game.i18n.localize("CLASH.Skill.Type"),
        rangeLabel: game.i18n.localize("CLASH.Skill.Range"),
        sourceLabel: game.i18n.localize("CLASH.Skill.Source"),
        namePlaceholder: game.i18n.localize("CLASH.Training.NewSkillPlaceholder"),
        typeOptions: selectOptions(CLASH.skillTypes, "other"),
        rangeOptions: selectOptions(CLASH.skillRanges, "adjacent"),
        sourceOptions: selectOptions(CLASH.skillSources, "mundane")
      });

      const result = await foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("CLASH.Training.Title"), icon: "fa-solid fa-graduation-cap" },
        position: { width: 560 },
        classes: ["clash", "clash-training-dialog"],
        content,
        rejectClose: false,
        render: (event, dialog) => this.#syncDialog(dialog.element),
        buttons: [
          {
            action: "train",
            label: game.i18n.localize("CLASH.Training.Complete"),
            icon: "fa-solid fa-graduation-cap",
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
      const summary = await this.apply(actor, skill, result);
      if (!summary) return null;

      if (message.canUserModify(game.user, "update")) {
        await this.markCompleted(message, actor.uuid);
      } else {
        game.socket.emit(`system.${SYS}`, {
          type: "trainingComplete",
          messageId: message.id,
          actorUuid: actor.uuid,
          userId: game.user.id
        });
      }
      return summary;
    } finally {
      release();
    }
  }

  /**
   * Mark a whispered training offer card completed so its button stays disabled.
   * Runs directly when this user can update the message (GM), or via the GM
   * socket relay when a player completes training on a GM-authored card.
   * @param {ChatMessage} message
   * @param {string|null} [actorUuid]
   * @returns {Promise<void>}
   */
  static async markCompleted(message, actorUuid = null) {
    const flags = message?.flags?.[SYS];
    if (!flags || flags.card !== "training" || flags.completed) return;
    if (actorUuid && flags.actorUuid !== actorUuid) return;
    if (!message.canUserModify(game.user, "update")) return;
    await message.update({ [`flags.${SYS}.completed`]: true });
  }

  /** Show the new-skill fields only when that option is selected. */
  static #syncDialog(element) {
    const form = element.querySelector("form") ?? element;
    const box = form.querySelector("[data-new-skill]");
    if (!box) return;
    const sync = () => {
      box.hidden = form.querySelector("[name='option']:checked")?.value !== "skill";
    };
    form.addEventListener("change", sync);
    sync();
  }

  /**
   * Apply one legal training choice and clear the skill's trainable flag.
   * @param {Actor} actor
   * @param {Item} skill
   * @param {object} choice
   * @param {"attribute"|"level"|"skill"} choice.option
   * @param {string} [choice.name]   New skill name.
   * @param {string} [choice.type]
   * @param {string} [choice.range]
   * @param {string} [choice.source]
   * @returns {Promise<string|null>}  A summary of the applied advancement.
   */
  static async apply(actor, skill, { option, name = "", type = "other", range = "adjacent", source = "mundane" } = {}) {
    if (!skill?.system?.trainable) {
      ui.notifications.warn(game.i18n.localize("CLASH.Training.NothingToTrain"));
      return null;
    }
    const attribute = skill.system.attribute;
    const attributeLabel = game.i18n.localize(CLASH.attributes[attribute]);
    let summary = null;

    if (option === "attribute") {
      const die = actor.attributeDie(attribute);
      const next = CLASH.dieSteps[CLASH.dieSteps.indexOf(die) + 1];
      if (!next) {
        ui.notifications.warn(game.i18n.format("CLASH.Training.AttributeMax", { attribute: attributeLabel }));
        return null;
      }
      await actor.update({ [`system.attributes.${attribute}`]: next }, { clashAuthorized: true });
      summary = game.i18n.format("CLASH.Training.AttributeDone", {
        name: actor.name, attribute: attributeLabel, from: die, to: next
      });
    } else if (option === "level") {
      const from = skill.system.level;
      if (from >= 6) {
        ui.notifications.warn(game.i18n.localize("CLASH.Training.LevelMax"));
        return null;
      }
      await skill.update({ "system.level": from + 1 }, { clashAuthorized: true });
      summary = game.i18n.format("CLASH.Training.LevelDone", {
        name: actor.name, skill: skill.name, from, to: from + 1
      });
    } else if (option === "skill") {
      const trimmed = String(name).trim();
      if (!trimmed) {
        ui.notifications.warn(game.i18n.localize("CLASH.Training.NameRequired"));
        return null;
      }
      const slots = actor.system.slots?.[attribute] ?? { used: 0, max: 0 };
      if (slots.used >= slots.max) {
        ui.notifications.warn(game.i18n.format("CLASH.Training.NoSlots", { attribute: attributeLabel }));
        return null;
      }
      const [created] = await actor.createEmbeddedDocuments("Item", [{
        name: trimmed,
        type: "skill",
        system: { level: 2, attribute, type, range, source }
      }], { clashAuthorized: true });
      summary = game.i18n.format("CLASH.Training.NewSkillDone", {
        name: actor.name, skill: created.name, attribute: attributeLabel
      });
    } else {
      return null;
    }

    await skill.update({ "system.trainable": false }, { clashAuthorized: true });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="clash-card clash-training-result">
        <h3><i class="fa-solid fa-graduation-cap"></i> ${game.i18n.localize("CLASH.Training.Title")}</h3>
        <p>${escapeHTML(summary)}</p>
      </div>`,
      flags: {
        [SYS]: {
          card: "training-result",
          actorUuid: actor.uuid,
          skillId: skill.id
        }
      }
    });
    return summary;
  }
}
