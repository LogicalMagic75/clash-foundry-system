import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import { plainDescription } from "../creation.mjs";
import {
  canLowerNpcAttribute,
  canRaiseNpcAttribute,
  npcBuildPoints,
  npcPointsRemaining,
  npcPointsSpent,
  npcSkillCost,
  npcWillDie,
  validateNpcCreation
} from "../npc-creation.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Wizard pages, in order. */
const STEPS = ["power", "attributes", "skills", "review"];

/** Keys validated on the Power Level page. */
const POWER_KEYS = new Set(["nameRequired", "powerLevelInvalid"]);

/** Keys validated on the Attributes page. */
const ATTRIBUTE_KEYS = new Set(["attributeInvalid", "willFixed"]);

/** Open NPC wizards, one per actor. */
const instances = new Map();

/**
 * The GM's NPC Creation Wizard from Ch.7. A Power Level sets the fixed Will
 * die and the Build Point budget shared by Attributes and Skills.
 */
export class NpcWizard extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    classes: ["clash", "npc-wizard", "clash-wizard-window"],
    tag: "form",
    window: {
      title: "CLASH.NpcCreation.Title",
      icon: "fa-solid fa-user-shield",
      resizable: true
    },
    position: { width: 880, height: 720 },
    form: {
      handler: NpcWizard.#onFormSubmit
    },
    actions: {
      next: NpcWizard.#onNext,
      back: NpcWizard.#onBack,
      finish: NpcWizard.#onFinish,
      cancel: NpcWizard.#onCancel,
      setPowerLevel: NpcWizard.#onSetPowerLevel,
      adjustAttribute: NpcWizard.#onAdjustAttribute,
      addSkill: NpcWizard.#onAddSkill,
      removeSkill: NpcWizard.#onRemoveSkill
    }
  };

  static PARTS = {
    body: { template: `systems/${SYS}/templates/apps/npc-wizard.hbs` }
  };

  /**
   * Open (or focus) the NPC wizard.
   * @param {Actor} actor
   * @returns {Promise<NpcWizard|null>}
   */
  static open(actor) {
    if (!actor || actor.type !== "npc") return null;
    if (!game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.NpcCreation.NotGM"));
      return null;
    }
    let app = instances.get(actor.id);
    if (!app) {
      app = new NpcWizard(actor);
      instances.set(actor.id, app);
    }
    return app.render({ force: true });
  }

  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this.step = STEPS[0];
    this.draft = this.#initialDraft();
    this.attempted = new Set();
  }

  /* -------------------------------------------- */
  /*  Draft                                       */
  /* -------------------------------------------- */

  /** Seed the draft from the actor, with Will fixed by the Power Level. */
  #initialDraft() {
    const actor = this.actor;
    const powerLevel = Object.hasOwn(CLASH.powerLevels, actor.system.powerLevel)
      ? actor.system.powerLevel
      : "average";
    const attributes = Object.fromEntries(
      Object.keys(CLASH.attributes).map(key => [key, actor.system.attributes?.[key] ?? "d4"])
    );
    attributes.will = npcWillDie(powerLevel);
    const skills = actor.items
      .filter(item => item.type === "skill")
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(item => ({
        name: item.name,
        attribute: item.system.attribute,
        level: item.system.level,
        type: item.system.type,
        range: item.system.range,
        source: item.system.source,
        description: plainDescription(item.system.description)
      }));
    return {
      name: actor.name,
      powerLevel,
      attributes,
      skills
    };
  }

  /* -------------------------------------------- */
  /*  Validation                                  */
  /* -------------------------------------------- */

  /** Errors relevant to one page (all errors on the review page). */
  #stepErrors(step = this.step) {
    const errors = validateNpcCreation(this.draft);
    if (step === "review") return errors;
    if (step === "power") return errors.filter(error => POWER_KEYS.has(error.key));
    if (step === "attributes") {
      return errors.filter(error => ATTRIBUTE_KEYS.has(error.key) || error.key === "overBudget");
    }
    return errors.filter(error => !POWER_KEYS.has(error.key) && !ATTRIBUTE_KEYS.has(error.key));
  }

  /** Turn `{ key, params }` errors into localized sentences. */
  #localizedErrors(errors) {
    return errors.map(({ key, params = {} }) => {
      const values = { ...params };
      if (values.attribute) values.attribute = game.i18n.localize(`CLASH.Attribute.${values.attribute}`);
      return game.i18n.format(`CLASH.NpcCreation.Errors.${key}`, values);
    });
  }

  /** The first page that owns a validation error. */
  #firstErrorStep() {
    const errors = validateNpcCreation(this.draft);
    if (!errors.length) return null;
    if (errors.some(error => POWER_KEYS.has(error.key))) return "power";
    if (errors.some(error => ATTRIBUTE_KEYS.has(error.key))) return "attributes";
    if (errors.every(error => error.key === "overBudget")) {
      return this.draft.skills.length ? "skills" : "attributes";
    }
    return "skills";
  }

  /* -------------------------------------------- */
  /*  Context                                     */
  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const draft = this.draft;
    const stepIndex = STEPS.indexOf(this.step);
    const errors = this.#stepErrors();
    const budget = npcBuildPoints(draft.powerLevel);
    const spent = npcPointsSpent(draft.attributes, draft.skills);
    const remaining = npcPointsRemaining(draft.powerLevel, draft.attributes, draft.skills);
    const willDie = npcWillDie(draft.powerLevel);

    const attributeChoices = Object.entries(CLASH.attributes)
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    const typeChoices = Object.entries(CLASH.skillTypes)
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    const rangeChoices = Object.entries(CLASH.skillRanges)
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    const sourceChoices = Object.entries(CLASH.skillSources)
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    const withSelected = (choices, selected) => choices.map(choice => ({ ...choice, selected: choice.value === selected }));

    return {
      ...context,
      actor: this.actor,
      draft,
      step: this.step,
      steps: STEPS.map((id, index) => ({
        id,
        index: index + 1,
        label: game.i18n.localize(`CLASH.NpcCreation.Step.${id}`),
        active: id === this.step,
        done: index < stepIndex
      })),
      isFirst: stepIndex === 0,
      isLast: stepIndex === STEPS.length - 1,
      errors: this.#localizedErrors(this.attempted.has(this.step) ? errors : []),
      powerLevels: Object.entries(CLASH.powerLevels).map(([key, level]) => ({
        key,
        label: game.i18n.localize(level.label),
        die: level.die,
        points: level.points,
        selected: key === draft.powerLevel
      })),
      willDie,
      budget,
      spent,
      remaining,
      hasUnspent: remaining > 0,
      powerLevelLabel: game.i18n.localize((CLASH.powerLevels[draft.powerLevel] ?? CLASH.powerLevels.average).label),
      attributes: Object.entries(CLASH.attributes).map(([key, label]) => {
        const die = draft.attributes[key] ?? "d4";
        return {
          key,
          label: game.i18n.localize(label),
          die,
          rank: game.i18n.localize(CLASH.dieRanks[die] ?? die),
          fixed: key === "will",
          cost: key === "will" ? 0 : Math.max(0, CLASH.dieSteps.indexOf(die)),
          canRaise: canRaiseNpcAttribute(draft.powerLevel, draft.attributes, draft.skills, key),
          canLower: canLowerNpcAttribute(draft.attributes, key)
        };
      }),
      skills: draft.skills.map((skill, index) => ({
        ...skill,
        index,
        position: index + 1,
        cost: npcSkillCost(skill),
        attributeOptions: withSelected(attributeChoices, skill.attribute),
        typeOptions: withSelected(typeChoices, skill.type),
        rangeOptions: withSelected(rangeChoices, skill.range),
        sourceOptions: withSelected(sourceChoices, skill.source),
        levelOptions: CLASH.skillLevels.map(level => ({ value: level, selected: Number(skill.level) === level }))
      })),
      canAddSkill: remaining >= 1
    };
  }

  /* -------------------------------------------- */
  /*  Form and actions                            */
  /* -------------------------------------------- */

  /** Read the rendered fields into the draft. */
  #capture() {
    const form = this.form;
    if (!form) return;
    const formData = new foundry.applications.ux.FormDataExtended(form);
    const data = foundry.utils.expandObject(formData.object ?? {});
    if (typeof data.name === "string") this.draft.name = data.name;
    for (const [key, row] of Object.entries(data.skills ?? {})) {
      const skill = this.draft.skills[Number(key)];
      if (!skill || !row) continue;
      for (const field of ["name", "attribute", "type", "range", "source", "description"]) {
        if (typeof row[field] === "string") skill[field] = row[field];
      }
      if (row.level !== undefined) skill.level = Number(row.level) || 2;
    }
  }

  /** Move forward when the current page is valid. */
  async #advance() {
    if (this.#stepErrors().length) {
      this.attempted.add(this.step);
      await this.render();
      return;
    }
    const index = STEPS.indexOf(this.step);
    this.step = STEPS[Math.min(STEPS.length - 1, index + 1)];
    await this.render();
  }

  /** Pressing Enter submits the form; treat it like Next. */
  static async #onFormSubmit() {
    this.#capture();
    await this.#advance();
  }

  static async #onSetPowerLevel(event, target) {
    this.#capture();
    const key = target.dataset.powerLevel;
    if (!Object.hasOwn(CLASH.powerLevels, key)) return;
    this.draft.powerLevel = key;
    this.draft.attributes.will = npcWillDie(key);
    await this.render();
  }

  static async #onAdjustAttribute(event, target) {
    this.#capture();
    const key = target.dataset.attribute;
    const delta = Number(target.dataset.delta) || 0;
    const current = this.draft.attributes[key] ?? "d4";
    const index = CLASH.dieSteps.indexOf(current);
    if (delta > 0 && canRaiseNpcAttribute(this.draft.powerLevel, this.draft.attributes, this.draft.skills, key)) {
      this.draft.attributes[key] = CLASH.dieSteps[index + 1];
    } else if (delta < 0 && canLowerNpcAttribute(this.draft.attributes, key)) {
      this.draft.attributes[key] = CLASH.dieSteps[index - 1];
    }
    await this.render();
  }

  static async #onAddSkill() {
    this.#capture();
    const remaining = npcPointsRemaining(this.draft.powerLevel, this.draft.attributes, this.draft.skills);
    if (remaining < 1) return;
    this.draft.skills.push({
      name: "",
      attribute: "force",
      level: 2,
      type: "other",
      range: "adjacent",
      source: "mundane",
      description: ""
    });
    await this.render();
  }

  static async #onRemoveSkill(event, target) {
    this.#capture();
    const index = Number(target.dataset.index);
    if (Number.isInteger(index)) this.draft.skills.splice(index, 1);
    await this.render();
  }

  static async #onNext() {
    this.#capture();
    await this.#advance();
  }

  static async #onBack() {
    this.#capture();
    const index = STEPS.indexOf(this.step);
    this.step = STEPS[Math.max(0, index - 1)];
    await this.render();
  }

  static async #onCancel() {
    await this.close();
  }

  static async #onFinish() {
    this.#capture();
    const invalidStep = this.#firstErrorStep();
    if (invalidStep) {
      this.attempted.add(invalidStep);
      this.step = invalidStep;
      await this.render();
      return;
    }

    const actor = this.actor;
    const attributesChanged = Object.entries(this.draft.attributes)
      .some(([key, die]) => key !== "will" && actor.system.attributes?.[key] !== die);
    if (attributesChanged || actor.items.some(item => item.type === "skill")) {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize("CLASH.NpcCreation.Title") },
        content: `<p>${game.i18n.localize("CLASH.NpcCreation.ReplaceConfirm")}</p>`,
        rejectClose: false
      });
      if (!confirmed) return;
    }

    await actor.update({
      name: this.draft.name.trim(),
      "system.powerLevel": this.draft.powerLevel,
      ...Object.fromEntries(
        Object.entries(this.draft.attributes).map(([key, die]) => [`system.attributes.${key}`, die])
      )
    });

    const desired = this.draft.skills
      .map(skill => ({ ...skill, name: skill.name.trim() }))
      .filter(skill => skill.name);
    const existing = new Map(
      actor.items.filter(item => item.type === "skill").map(item => [item.name.toLowerCase(), item])
    );
    const used = new Set();
    const updates = [];
    const creates = [];
    for (const entry of desired) {
      const match = existing.get(entry.name.toLowerCase());
      if (match) {
        used.add(match.id);
        updates.push({
          _id: match.id,
          "system.level": entry.level,
          "system.attribute": entry.attribute,
          "system.type": entry.type,
          "system.range": entry.range,
          "system.source": entry.source,
          "system.description": entry.description
        });
      } else {
        creates.push({
          name: entry.name,
          type: "skill",
          system: {
            level: entry.level,
            attribute: entry.attribute,
            type: entry.type,
            range: entry.range,
            source: entry.source,
            description: entry.description
          }
        });
      }
    }
    const deletes = [...existing.values()]
      .filter(item => !used.has(item.id))
      .map(item => item.id);

    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
    if (creates.length) await actor.createEmbeddedDocuments("Item", creates);
    if (deletes.length) await actor.deleteEmbeddedDocuments("Item", deletes);

    ui.notifications.info(game.i18n.localize("CLASH.NpcCreation.Complete"));
    await this.close();
  }

  /* -------------------------------------------- */
  /*  Lifecycle                                   */
  /* -------------------------------------------- */

  /** @override */
  _onClose(options) {
    instances.delete(this.actor.id);
    super._onClose(options);
  }
}
