import { SYS } from "../constants.mjs";
import { CLASH } from "../config.mjs";
import {
  CREATION_MAX_DIE,
  CREATION_POINTS,
  CREATION_SKILL_COUNT,
  attributePointsRemaining,
  canLowerAttribute,
  canRaiseAttribute,
  grantedPowerAttacks,
  plainDescription,
  skillUsage,
  slotsForAttributes,
  syncGatewaySkill,
  validateCreation
} from "../creation.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Wizard pages, in order. */
const STEPS = ["concept", "attributes", "path", "skills", "review"];

/** Keys validated on the Concept page. */
const CONCEPT_KEYS = new Set(["nameRequired", "conceptRequired"]);

/** Keys validated on the Attributes page. */
const ATTRIBUTE_KEYS = new Set(["attributePoints", "attributeCap"]);

/** Open wizards, one per actor. */
const instances = new Map();

/**
 * The optional Character Creation Wizard from Ch.2 of the Core Rules. It walks
 * a player through Concept, Attributes (6 points, d8 cap), the six starting
 * Skills, and a review before writing the result to the actor.
 */
export class CharacterWizard extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    classes: ["clash", "character-wizard", "clash-wizard-window"],
    tag: "form",
    window: {
      title: "CLASH.Creation.Title",
      icon: "fa-solid fa-hat-wizard",
      resizable: true
    },
    position: { width: 880, height: 720 },
    form: {
      handler: CharacterWizard.#onFormSubmit
    },
    actions: {
      next: CharacterWizard.#onNext,
      back: CharacterWizard.#onBack,
      finish: CharacterWizard.#onFinish,
      cancel: CharacterWizard.#onCancel,
      adjustAttribute: CharacterWizard.#onAdjustAttribute,
      setPath: CharacterWizard.#onSetPath
    }
  };

  static PARTS = {
    body: { template: `systems/${SYS}/templates/apps/character-wizard.hbs` }
  };

  /**
   * Open (or focus) the wizard for an actor.
   * @param {Actor} actor
   * @returns {Promise<CharacterWizard|null>}
   */
  static open(actor) {
    if (!actor || actor.type !== "character") return null;
    if (!actor.isOwner && !game.user.isGM) {
      ui.notifications.warn(game.i18n.localize("CLASH.Creation.NotOwner"));
      return null;
    }
    let app = instances.get(actor.id);
    if (!app) {
      app = new CharacterWizard(actor);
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

  /** Seed the draft from the actor, clamped to what the wizard edits. */
  #initialDraft() {
    const actor = this.actor;
    const attributes = Object.fromEntries(
      Object.keys(CLASH.attributes).map(key => [key, actor.system.attributes?.[key] ?? "d4"])
    );
    // Power skills are granted by Empower skills, so they do not fill the six
    // player-chosen rows when the wizard is reopened on a finished character.
    // The Empower gateway leads the list so it is always row one.
    const existing = actor.items
      .filter(item => item.type === "skill" && item.system.source !== "power")
      .sort((a, b) => a.name.localeCompare(b.name));
    const gateway = existing.find(item => item.system.source === "empower") ?? null;
    const ordered = gateway ? [gateway, ...existing.filter(item => item !== gateway)] : existing;
    const skills = Array.from({ length: CREATION_SKILL_COUNT }, (_, index) => {
      const item = ordered[index];
      return item
        ? {
            name: item.name,
            attribute: item.system.attribute,
            type: item.system.type,
            range: item.system.range,
            source: item.system.source,
            description: plainDescription(item.system.description)
          }
        : { name: "", attribute: "force", type: "other", range: "adjacent", source: "mundane", description: "" };
    });
    return {
      name: actor.name,
      concept: actor.system.concept ?? "",
      attributes,
      path: gateway ? "empowered" : "mundane",
      empower: {
        name: gateway?.name ?? "",
        attribute: gateway?.system.attribute ?? "reason",
        description: plainDescription(gateway?.system.description)
      },
      grants: {},
      skills
    };
  }

  /* -------------------------------------------- */
  /*  Validation                                  */
  /* -------------------------------------------- */

  /** Errors relevant to one page (all errors on the review page). */
  #stepErrors(step = this.step) {
    if (step === "path") {
      const missing = this.draft.path === "empowered" && !this.draft.empower.name.trim();
      return missing ? [{ key: "empowerNameRequired" }] : [];
    }
    const errors = validateCreation(this.draft, { requireDescriptions: true });
    if (step === "review") return errors;
    if (step === "concept") return errors.filter(error => CONCEPT_KEYS.has(error.key));
    if (step === "attributes") return errors.filter(error => ATTRIBUTE_KEYS.has(error.key));
    return errors.filter(error => !CONCEPT_KEYS.has(error.key) && !ATTRIBUTE_KEYS.has(error.key));
  }

  /** Turn `{ key, params }` errors into localized sentences. */
  #localizedErrors(errors) {
    return errors.map(({ key, params = {} }) => {
      const values = { ...params };
      if (values.attribute) values.attribute = game.i18n.localize(`CLASH.Attribute.${values.attribute}`);
      return game.i18n.format(`CLASH.Creation.Errors.${key}`, values);
    });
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
    const slots = slotsForAttributes(draft.attributes);
    const granted = this.#grantedSkills();
    const usage = skillUsage([...draft.skills, ...granted]);
    const empowered = draft.path === "empowered";
    const gatewaySkill = empowered ? draft.skills[0] : null;

    const attributeChoices = Object.entries(CLASH.attributes)
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    const typeChoices = Object.entries(CLASH.skillTypes)
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    const rangeChoices = Object.entries(CLASH.skillRanges)
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    // The Path step owns the first Empower gateway; extra Empower skills are
    // still legal in the remaining rows (the book sets no limit).
    const sourceChoices = Object.entries(CLASH.skillSources)
      .filter(([value]) => empowered || value === "mundane")
      .map(([value, label]) => ({ value, label: game.i18n.localize(label) }));
    const withSelected = (choices, selected) => choices.map(choice => ({ ...choice, selected: choice.value === selected }));

    const mappedSkills = draft.skills.map((skill, index) => ({
      ...skill,
      index,
      position: index + 1,
      attributeLabel: game.i18n.localize(CLASH.attributes[skill.attribute] ?? skill.attribute),
      typeLabel: game.i18n.localize(CLASH.skillTypes[skill.type] ?? skill.type),
      rangeLabel: game.i18n.localize(CLASH.skillRanges[skill.range] ?? skill.range),
      sourceLabel: game.i18n.localize(CLASH.skillSources[skill.source] ?? skill.source),
      attributeOptions: withSelected(attributeChoices, skill.attribute),
      typeOptions: withSelected(typeChoices, skill.type),
      rangeOptions: withSelected(rangeChoices, skill.range),
      sourceOptions: withSelected(sourceChoices, skill.source)
    }));

    return {
      ...context,
      actor: this.actor,
      draft,
      step: this.step,
      steps: STEPS.map((id, index) => ({
        id,
        index: index + 1,
        label: game.i18n.localize(`CLASH.Creation.Step.${id}`),
        active: id === this.step,
        done: index < stepIndex
      })),
      isFirst: stepIndex === 0,
      isLast: stepIndex === STEPS.length - 1,
      errors: this.#localizedErrors(this.attempted.has(this.step) ? errors : []),
      attributes: Object.entries(CLASH.attributes).map(([key, label]) => {
        const die = draft.attributes[key] ?? "d4";
        return {
          key,
          label: game.i18n.localize(label),
          die,
          rank: game.i18n.localize(CLASH.dieRanks[die] ?? die),
          slots: slots[key],
          canRaise: canRaiseAttribute(draft.attributes, key),
          canLower: canLowerAttribute(draft.attributes, key)
        };
      }),
      remaining: attributePointsRemaining(draft.attributes),
      pointTotal: CREATION_POINTS,
      maxDie: CREATION_MAX_DIE,
      skillCount: CREATION_SKILL_COUNT,
      pathMundane: draft.path === "mundane",
      pathEmpowered: empowered,
      empower: draft.empower,
      empowerAttributeOptions: withSelected(attributeChoices, draft.empower.attribute),
      gateway: gatewaySkill ? {
        name: gatewaySkill.name,
        attributeLabel: game.i18n.localize(CLASH.attributes[gatewaySkill.attribute] ?? gatewaySkill.attribute),
        pool: `${gatewaySkill.level ?? 2}${draft.attributes[gatewaySkill.attribute] ?? "d4"}`
      } : null,
      skills: mappedSkills,
      editableSkills: mappedSkills.filter(skill => !empowered || skill.index > 0),
      granted: granted.map(grant => ({
        ...grant,
        attributeLabel: game.i18n.localize(CLASH.attributes[grant.attribute] ?? grant.attribute),
        rangeLabel: game.i18n.localize(CLASH.skillRanges[grant.range] ?? grant.range)
      })),
      slotSummary: Object.entries(CLASH.attributes).map(([key, label]) => ({
        key,
        label: game.i18n.localize(label),
        used: usage[key],
        max: slots[key],
        over: usage[key] > slots[key]
      }))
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
    if (typeof data.concept === "string") this.draft.concept = data.concept;
    if (typeof data.empowerName === "string") this.draft.empower.name = data.empowerName;
    if (typeof data.empowerAttribute === "string") this.draft.empower.attribute = data.empowerAttribute;
    if (typeof data.empowerDescription === "string") this.draft.empower.description = data.empowerDescription;
    for (const [key, row] of Object.entries(data.skills ?? {})) {
      const skill = this.draft.skills[Number(key)];
      if (!skill || !row) continue;
      for (const field of ["name", "attribute", "type", "range", "source", "description"]) {
        if (typeof row[field] === "string") skill[field] = row[field];
      }
    }
    for (const [key, grant] of Object.entries(data.grants ?? {})) {
      if (!grant) continue;
      this.draft.grants[key] ??= {};
      if (typeof grant.name === "string") this.draft.grants[key].name = grant.name;
      if (typeof grant.description === "string") this.draft.grants[key].description = grant.description;
    }
    this.#syncGateway();
  }

  /**
   * Mirror the Path choice into the first skill row.
   */
  #syncGateway() {
    syncGatewaySkill(this.draft);
  }

  /** The granted Power Attacks with the player's names and descriptions. */
  #grantedSkills() {
    const empowerCount = this.draft.skills.filter(skill => skill.source === "empower").length;
    return grantedPowerAttacks(this.draft.skills).map(grant => {
      const override = this.draft.grants[grant.key] ?? {};
      return {
        ...grant,
        name: String(override.name ?? "").trim()
          || (empowerCount > 1 ? `${grant.grantedBy} - ${grant.name}` : grant.name),
        description: override.description ?? ""
      };
    });
  }

  /** The first page that owns a validation error. */
  #firstErrorStep() {
    if (this.draft.path === "empowered" && !this.draft.empower.name.trim()) return "path";
    const errors = validateCreation(this.draft, { requireDescriptions: true });
    if (!errors.length) return null;
    if (errors.some(error => CONCEPT_KEYS.has(error.key))) return "concept";
    if (errors.some(error => ATTRIBUTE_KEYS.has(error.key))) return "attributes";
    return "skills";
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

  static async #onSetPath(event, target) {
    this.#capture();
    this.draft.path = target.dataset.path === "empowered" ? "empowered" : "mundane";
    this.#syncGateway();
    await this.render();
  }

  static async #onAdjustAttribute(event, target) {
    this.#capture();
    const key = target.dataset.attribute;
    const delta = Number(target.dataset.delta) || 0;
    const current = this.draft.attributes[key] ?? "d4";
    const index = CLASH.dieSteps.indexOf(current);
    if (delta > 0 && canRaiseAttribute(this.draft.attributes, key)) {
      this.draft.attributes[key] = CLASH.dieSteps[index + 1];
    } else if (delta < 0 && canLowerAttribute(this.draft.attributes, key)) {
      this.draft.attributes[key] = CLASH.dieSteps[index - 1];
    }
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

    // Re-running the wizard on a character that already has skills is a
    // deliberate GM/player choice: existing skills are updated in place.
    if (this.actor.items.some(item => item.type === "skill")) {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize("CLASH.Creation.Title") },
        content: `<p>${game.i18n.localize("CLASH.Creation.OverwriteConfirm")}</p>`,
        rejectClose: false
      });
      if (!confirmed) return;
    }

    // Creation touches GM-gated attribute and skill fields, so hold creation
    // mode for the duration of the writes.
    const hadCreationMode = this.actor.getFlag(SYS, "creationMode") === true;
    if (!hadCreationMode) await this.actor.setFlag(SYS, "creationMode", true);
    try {
      await this.actor.update({
        name: this.draft.name.trim(),
        "system.concept": this.draft.concept.trim(),
        ...Object.fromEntries(
          Object.entries(this.draft.attributes).map(([key, die]) => [`system.attributes.${key}`, die])
        ),
        "system.creationComplete": true
      });

      const granted = this.#grantedSkills();
      const existing = new Map(
        this.actor.items.filter(item => item.type === "skill").map(item => [item.name.toLowerCase(), item])
      );
      const usedNames = new Set(existing.keys());
      const updates = [];
      const creates = [];

      for (const entry of [...this.draft.skills, ...granted]) {
        const name = entry.name.trim();
        if (!name) continue;
        const fields = {
          attribute: entry.attribute,
          type: entry.type,
          range: entry.range,
          source: entry.source
        };
        const description = String(entry.description ?? "").trim();
        const match = existing.get(name.toLowerCase());
        if (match) {
          const update = {
            _id: match.id,
            ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [`system.${key}`, value]))
          };
          if (description) update["system.description"] = description;
          updates.push(update);
        } else {
          let unique = name;
          let suffix = 2;
          while (usedNames.has(unique.toLowerCase())) unique = `${name} (${suffix++})`;
          usedNames.add(unique.toLowerCase());
          creates.push({
            name: unique,
            type: "skill",
            system: { level: 2, ...fields, description }
          });
        }
      }

      if (updates.length) await this.actor.updateEmbeddedDocuments("Item", updates);
      if (creates.length) await this.actor.createEmbeddedDocuments("Item", creates);
    } finally {
      if (!hadCreationMode) await this.actor.unsetFlag(SYS, "creationMode");
    }

    ui.notifications.info(game.i18n.localize("CLASH.Creation.Complete"));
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
