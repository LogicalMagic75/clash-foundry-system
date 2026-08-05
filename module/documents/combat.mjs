/**
 * CLASH Combat: initiative is recalibrated at the start of every round.
 */
export class ClashCombat extends Combat {

  /**
   * Re-roll initiative for all combatants. Runs only on the initiating client,
   * so multi-client duplication is impossible.
   */
  async recalibrateInitiative() {
    if (!this.combatants.size) return;
    await this.resetAll();
    await this.rollAll({ updateTurn: false });
    if (this.turns.length) await this.update({ turn: 0 });
  }

  /** @override */
  async startCombat() {
    await super.startCombat();
    await this.recalibrateInitiative();
    return this;
  }

  /** @override */
  async nextRound() {
    await super.nextRound();
    await this.recalibrateInitiative();
    return this;
  }

  /**
   * Sort by initiative (descending). On ties, player-owned combatants act first;
   * remaining ties fall back to name order.
   * @override
   */
  _sortCombatants(a, b) {
    const ia = Number.isNumeric(a.initiative) ? a.initiative : -Infinity;
    const ib = Number.isNumeric(b.initiative) ? b.initiative : -Infinity;
    if (ib !== ia) return ib - ia;
    const pa = a.hasPlayerOwner ? 1 : 0;
    const pb = b.hasPlayerOwner ? 1 : 0;
    if (pb !== pa) return pb - pa;
    return (a.name || "").localeCompare(b.name || "");
  }
}

/**
 * CLASH Combatant: initiative uses the actor's best Initiative skill pool,
 * or an untrained Deftness roll, minus the cumulative injury penalty.
 */
export class ClashCombatant extends Combatant {

  /** @override */
  _getInitiativeFormula() {
    const actor = this.actor;
    if (!actor?.system?.attributes) return "1d4";

    let formula;
    const skill = actor.initiativeSkill;
    if (skill) formula = `${skill.system.level}${actor.attributeDie(skill.system.attribute)}`;
    else formula = `1${actor.attributeDie("deftness")}`;

    const penalty = actor.injuryPenalty ?? 0;
    if (penalty > 0) formula += ` - ${penalty}`;
    return formula;
  }

  /** @override */
  getInitiativeRoll(formula) {
    formula = formula || this._getInitiativeFormula();
    const rollData = this.actor?.getRollData() ?? {};
    return Roll.create(formula, rollData);
  }
}
