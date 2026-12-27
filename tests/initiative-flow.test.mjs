import test from "node:test";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { initiativeFormula, initiativePool } from "../module/initiative.mjs";

/**
 * A multi-client simulation of a round of initiative.
 *
 * The suite never loads Foundry. This file stands in for the handful of globals
 * the initiative flow touches (Combat, Roll, Hooks, game, ui, ChatMessage) and
 * loads the real `module/initiative-flow.mjs` once per simulated client, so a GM's
 * client and a player's client each keep their own state exactly as they would
 * at the table. A document update is applied to every client's copy of the
 * combat, then the matching hooks are dispatched on every client without
 * awaiting them, as `Hooks.callAll` does. An async context pins each client's
 * globals to that client across its awaited work.
 */

/* -------------------------------------------- */
/*  Stand-ins for the Foundry globals           */
/* -------------------------------------------- */

const storage = new AsyncLocalStorage();
const current = () => storage.getStore();
const CLIENT_GLOBALS = { game: world => world.game, ui: world => world.ui, Hooks: world => world.hooks };
for (const [name, pick] of Object.entries(CLIENT_GLOBALS)) {
  Object.defineProperty(globalThis, name, { get: () => pick(current()), configurable: true });
}

// Banner expiry timers must not keep the test process alive.
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => {
  const timer = realSetTimeout(fn, ms, ...args);
  timer.unref?.();
  return timer;
};

let serial = 0;
let tableSerial = 0;

/** A deterministic dice roll: the pool's average, nudged so repeated rolls differ. */
class MockRoll {
  constructor(formula) {
    this.formula = formula;
    this.total = undefined;
  }

  static create(formula) {
    return new MockRoll(formula);
  }

  async evaluate() {
    const [, count, size, penalty] = /^(\d+)d(\d+)(?: - (\d+))?$/.exec(this.formula);
    this.total = Math.round((Number(count) * (Number(size) + 1)) / 2) - Number(penalty ?? 0) + (serial++ % 5);
    if (this.record) this.record.total = this.total;
    return this;
  }

  async toMessage(data) {
    return { ...data, rolls: [this] };
  }
}

class MockCollection {
  constructor() {
    this.contents = [];
  }

  get size() {
    return this.contents.length;
  }

  get(id) {
    return this.contents.find(entry => entry.id === id) ?? null;
  }

  [Symbol.iterator]() {
    return this.contents[Symbol.iterator]();
  }
}

/** A combatant with the shape a prepared Foundry Combatant has. */
class MockCombatant {
  constructor(data) {
    Object.assign(this, { name: "Unnamed", img: null, isDefeated: false, hidden: false, players: [], actor: null }, data);
    this._initiative = data.initiative ?? null;
    this._group = data.group ?? null;
    this.initiative = this._initiative;
    this.group = null;
  }

  get isOwner() {
    return game.user.isGM || this.players.includes(game.user);
  }

  get hasPlayerOwner() {
    return this.players.length > 0;
  }

  get combat() {
    return this._combat;
  }

  getRollData() {
    return {};
  }

  _getInitiativeFormula() {
    return initiativeFormula(initiativePool(this.actor));
  }

  getInitiativeRoll(formula) {
    const roll = foundry.dice.Roll.create(formula || this._getInitiativeFormula(), {});
    const record = { user: game.user.id, combatant: this.id, formula: roll.formula, total: null };
    current().rolls.push(record);
    roll.record = record;
    return roll;
  }

  apply(change) {
    if ("initiative" in change) this._initiative = change.initiative;
    if ("group" in change) this._group = change.group;
    if ("defeated" in change) this.isDefeated = change.defeated;
  }
}

class MockGroup {
  constructor(data) {
    Object.assign(this, { name: "", initiative: null, flags: {} }, data);
    this.members = new Set();
  }
}

/** The Combat base class with the core behaviour the system builds on. */
class MockCombat {
  constructor(world) {
    this.world = world;
    this.id = "combat";
    this.name = "";
    this.round = 0;
    this.turn = null;
    this.combatants = new MockCollection();
    this.groups = new MockCollection();
    this.turns = [];
    this.previous = { round: 0, turn: null, combatantId: null };
  }

  get started() {
    return this.round > 0;
  }

  get combatant() {
    return this.turn === null ? null : this.turns[this.turn] ?? null;
  }

  get isView() {
    return true;
  }

  get state() {
    return { round: this.round, turn: this.turn, combatantId: this.combatant?.id ?? null };
  }

  /** Derived data: group members share the group's score. */
  prepare() {
    for (const group of this.groups) group.members = new Set();
    for (const combatant of this.combatants) {
      const group = this.groups.get(combatant._group);
      combatant.group = group;
      if (group) group.members.add(combatant);
      combatant.initiative = group && Number.isFinite(group.initiative) ? group.initiative : combatant._initiative;
    }
  }

  /** Core's `_onUpdate`: re-sort when combatants changed and remember the prior state. */
  receive(changed, prior) {
    this.prepare();
    if ("combatants" in changed) this.setupTurns();
    this.previous = prior;
  }

  setupTurns() {
    this.turns = [...this.combatants].sort(this._sortCombatants);
    return this.turns;
  }

  async update(changes) {
    await this.world.table.commit(this.world,
      combat => applyChanges(combat, changes), changes);
    return this;
  }

  async updateEmbeddedDocuments(type, updates, options = {}) {
    await this.world.table.commit(this.world,
      combat => applyChanges(combat, { combatants: updates }), { combatants: updates },
      world => updates.map(update => ["updateCombatant", [world.combat.combatants.get(update._id), { ...update, _id: undefined }, options, world.table.initiator.user.id]]));
    return this;
  }

  /** Core: roll for the combatants this user owns, then write the scores. */
  async rollInitiative(ids, { formula = null } = {}) {
    const updates = [];
    for (const id of ids) {
      const combatant = this.combatants.get(id);
      if (!combatant?.isOwner) continue;
      const roll = await combatant.getInitiativeRoll(formula).evaluate();
      updates.push({ _id: id, initiative: roll.total });
    }
    if (updates.length) await this.updateEmbeddedDocuments("Combatant", updates);
    return this;
  }

  async createEmbeddedDocuments(type, data) {
    const ids = data.map(() => `group${serial++}`);
    await this.world.table.commit(this.world,
      combat => data.forEach((entry, i) => combat.groups.contents.push(new MockGroup({ ...entry, id: ids[i] }))),
      { groups: ids.map(id => ({ _id: id })) }, () => []);
    return ids.map(id => this.groups.get(id));
  }

  async deleteEmbeddedDocuments(type, ids) {
    await this.world.table.commit(this.world,
      combat => { combat.groups.contents = combat.groups.contents.filter(group => !ids.includes(group.id)); },
      {}, () => []);
    return this;
  }

  async startCombat() {
    const updateData = { round: 1, turn: 0 };
    this.world.hooks.callAll("combatStart", this, updateData);
    await this.update(updateData);
    return this;
  }

  async nextRound() {
    const updateData = { round: this.round + 1, turn: 0 };
    const updateOptions = { direction: 1 };
    this.world.hooks.callAll("combatRound", this, updateData, updateOptions);
    await this.update(updateData);
    return this;
  }

  async nextTurn() {
    if (this.round === 0) return this.nextRound();
    const nextTurn = (this.turn ?? -1) + 1;
    if (nextTurn >= this.turns.length) return this.nextRound();
    await this.update({ round: this.round, turn: nextTurn });
    return this;
  }

  /** Core: clear every initiative score, keeping the turn on the same combatant. */
  async resetAll({ updateTurn = true } = {}) {
    const currentId = this.combatant?.id;
    for (const combatant of this.combatants) combatant.apply({ initiative: null });
    this.prepare();
    this.setupTurns();
    const changes = { combatants: this.combatants.contents.map(combatant => ({ _id: combatant.id, initiative: null })) };
    if (updateTurn && currentId) changes.turn = this.turns.findIndex(combatant => combatant.id === currentId);
    await this.update(changes);
    return this;
  }
}

function applyChanges(combat, changes) {
  if ("round" in changes) combat.round = changes.round;
  if ("turn" in changes) combat.turn = changes.turn;
  for (const entry of changes.combatants ?? []) {
    const existing = combat.combatants.get(entry._id);
    if (existing) existing.apply(entry);
    else combat.combatants.contents.push(new MockCombatant({ ...entry, id: entry._id, _combat: combat }));
  }
  for (const entry of changes.groups ?? []) {
    const existing = combat.groups.get(entry._id);
    if (existing) Object.assign(existing, entry, { id: existing.id, members: existing.members });
    else combat.groups.contents.push(new MockGroup({ ...entry, id: entry._id }));
  }
}

/** Registers hook listeners; dispatches them without awaiting, like `Hooks.callAll`. */
class MockHooks {
  #handlers = new Map();

  on(name, fn) {
    if (!this.#handlers.has(name)) this.#handlers.set(name, []);
    this.#handlers.get(name).push(fn);
  }

  once(name, fn) {
    this.on(name, fn);
  }

  callAll(name, ...args) {
    for (const fn of this.#handlers.get(name) ?? []) {
      const pending = fn(...args);
      if (pending?.then) current().table.inflight.add(pending);
    }
  }
}

globalThis.Roll = MockRoll;
globalThis.Combat = MockCombat;
globalThis.Combatant = class MockCombatantBase {};
globalThis.ChatMessage = {
  getSpeaker: data => ({ ...data }),
  create: async data => {
    current().messages.push(data);
    return data;
  }
};
globalThis.foundry = {
  dice: { Roll: MockRoll },
  utils: { escapeHTML: text => String(text), randomID: () => `id${serial++}` },
  applications: {
    handlebars: {
      renderTemplate: async (template, data) => {
        current().templates.push({ template, data });
        return "<card></card>";
      }
    }
  }
};
globalThis.canvas = { ready: false, tokens: { controlled: [] } };

/* -------------------------------------------- */
/*  The table: simulated clients and their server */
/* -------------------------------------------- */

class Table {
  constructor() {
    this.worlds = [];
    this.inflight = new Set();
    this.initiator = null;
  }

  add(name, user, api) {
    const world = { name, user, api, table: this, settings: new Map(), rolls: [], notes: [], messages: [], templates: [] };
    world.hooks = new MockHooks();
    world.game = {
      user,
      users: { activeGM: null },
      combats: { has: id => world.combat?.id === id },
      settings: {
        register: (scope, key, definition) => world.settings.set(key, definition.default),
        get: (scope, key) => world.settings.get(key)
      },
      i18n: { localize: key => key, format: (key, data) => `${key} ${JSON.stringify(data)}` }
    };
    world.ui = {
      notifications: {
        info: text => world.notes.push(text),
        warn: text => world.notes.push(`warn: ${text}`)
      },
      combat: { get viewed() { return world.combat; } }
    };
    this.worlds.push(world);
    return world;
  }

  /** Run `fn` as `world`'s client, tracking any promise it returns. */
  run(world, fn) {
    storage.run(world, () => {
      const pending = fn();
      if (pending?.then) this.inflight.add(pending);
    });
  }

  /** Run `fn` on `world`'s client and wait for everything it triggers, on every client. */
  async act(world, fn) {
    this.initiator = world;
    this.run(world, fn);
    await this.drain();
  }

  /** Apply a change to every client's copy of the combat, then dispatch hooks everywhere. */
  async commit(initiator, apply, changed, hooks = world => [["updateCombat", [world.combat, changed, {}, initiator.user.id]]]) {
    this.initiator = initiator;
    for (const world of this.worlds) {
      this.run(world, () => {
        const prior = world.combat.state;
        apply(world.combat);
        world.combat.receive(changed, prior);
      });
    }
    for (const world of this.worlds) {
      this.run(world, () => {
        for (const [name, args] of hooks(world)) world.hooks.callAll(name, ...args);
      });
    }
    await this.drain();
  }

  async drain() {
    while (this.inflight.size) {
      const pending = [...this.inflight];
      this.inflight.clear();
      await Promise.all(pending);
    }
  }

  /** Add a combatant to every client's combat before it starts. */
  addCombatant(data) {
    for (const world of this.worlds) {
      world.combat.combatants.contents.push(new MockCombatant({ ...data, _combat: world.combat }));
      world.combat.prepare();
      world.combat.setupTurns();
    }
  }

  /** A token joins mid-round: add it everywhere, then tell every client. */
  async joinCombatant(data) {
    this.addCombatant(data);
    for (const world of this.worlds) {
      this.run(world, () => world.hooks.callAll("createCombatant", world.combat.combatants.get(data.id), {}, "gm"));
    }
    await this.drain();
  }
}

const GM = { id: "gm", isGM: true, isActiveGM: true, active: true };
const PC = { id: "pc", isGM: false, isActiveGM: false, active: true };

/** An actor with an Initiative skill of `level` dice on `attribute`. */
function hero(level, attribute, die) {
  return {
    initiativeSkill: level ? { system: { level, attribute } } : null,
    attributeDie: key => (key === attribute ? die : "d4"),
    injuryPenalty: 0,
    getRollData: () => ({})
  };
}

/**
 * Open a table with two player characters and two NPCs, already in combat.
 * @param {object} [options]
 * @param {boolean} [options.playerRolls=true]  World setting: players roll for their own characters.
 * @param {boolean} [options.playerAnswers=true]  The player's client is present and rolls without a dialog.
 */
async function openTable({ playerRolls = true, playerAnswers = true } = {}) {
  const { ClashCombat } = await import("../module/documents/combat.mjs");
  const table = new Table();
  // A unique module instance per table: `ClashInitiative` keeps per-client state.
  const instance = tableSerial++;
  const gm = table.add("gm", GM, await import(`../module/initiative-flow.mjs?client=gm&table=${instance}`));
  const pc = table.add("pc", PC, await import(`../module/initiative-flow.mjs?client=pc&table=${instance}`));
  for (const world of table.worlds) world.game.users.activeGM = GM;
  for (const world of table.worlds) {
    world.combat = new ClashCombat(world);
    world.connected = !(world === pc && !playerAnswers); // an absent player runs no hooks
    if (world.connected) table.run(world, () => world.api.registerCombatHooks());
    // Overrides come after registration, which installs the settings defaults.
    world.settings.set("initiativePlayerRolls", playerRolls);
    world.settings.set("initiativeAutoRoll", false);
  }
  pc.settings.set("initiativeAutoRoll", true);

  table.addCombatant({ id: "kael", name: "Kael", players: [PC], actor: hero(3, "deftness", "d8") });
  table.addCombatant({ id: "borin", name: "Borin", players: [PC], actor: hero(2, "acuity", "d10") });
  table.addCombatant({ id: "goblin-a", name: "Goblin A", actor: hero(null) });
  table.addCombatant({ id: "goblin-b", name: "Goblin B", actor: hero(null) });
  return { table, gm, pc };
}

const summaryCards = world => world.messages.filter(message => message.flags?.["clash-system"]?.card === "initiative");
const announcements = world => world.notes.filter(note => note.startsWith("CLASH.Initiative.Complete"));
const everyWorld = (table, assertion) => {
  for (const world of table.worlds) table.run(world, () => assertion(world, world.combat));
};
const everyClient = (table, assertion) => {
  for (const world of table.worlds.filter(world => world.connected)) {
    table.run(world, () => assertion(world, world.combat));
  }
};

/* -------------------------------------------- */
/*  Scenarios                                   */
/* -------------------------------------------- */

test("a round opens with NPC rolls and player prompts, then starts once the last roll lands", async () => {
  const { table, gm, pc } = await openTable();

  await table.act(gm, () => gm.combat.startCombat());

  // The GM's client rolled the NPCs; the player's own client rolled both characters.
  assert.deepEqual(gm.rolls.map(roll => roll.combatant).sort(), ["goblin-a", "goblin-b"]);
  assert.deepEqual(pc.rolls.map(roll => [roll.user, roll.combatant]).sort(), [["pc", "borin"], ["pc", "kael"]]);

  everyWorld(table, (world, combat) => {
    assert.equal(combat.round, 1);
    assert.equal(combat.turn, 0, `${world.name}: the first combatant has the turn`);
    assert.equal(combat.initiativePending.length, 0, `${world.name}: nobody is left waiting`);
    assert.equal(combat.turns.length, 4);
    for (let i = 1; i < combat.turns.length; i++) {
      assert.ok(combat.turns[i - 1].initiative >= combat.turns[i].initiative, `${world.name}: sorted high to low`);
    }
    assert.equal(announcements(world).length, 1, `${world.name}: one completion notice`);
  });

  // The GM's client posts exactly one public summary carrying the dice it rolled.
  assert.equal(summaryCards(gm).length, 1);
  const [card] = summaryCards(gm);
  assert.equal(card.flags["clash-system"].round, 1);
  assert.equal(card.rolls.length, 2);
  assert.equal(summaryCards(pc).length, 0, "players do not post the summary");
});

test("while a player has not rolled, nobody has a turn and the GM can roll for them", async () => {
  const { table, gm, pc } = await openTable({ playerAnswers: false });

  await table.act(gm, () => gm.combat.startCombat());

  everyWorld(table, (world, combat) => {
    assert.equal(combat.turn, null, `${world.name}: the round waits with nobody's turn`);
    assert.deepEqual(combat.initiativeAwaited.map(c => c.name).sort(), ["Borin", "Kael"]);
    assert.ok(Number.isFinite(combat.combatants.get("goblin-a").initiative), `${world.name}: NPCs are already rolled`);
  });
  assert.equal(summaryCards(gm).length, 0);
  assert.equal(announcements(gm).length, 0);

  await table.act(gm, () => gm.combat.rollAll());

  assert.deepEqual(gm.rolls.map(roll => roll.combatant).sort(), ["borin", "goblin-a", "goblin-b", "kael"]);
  everyWorld(table, (world, combat) => {
    assert.equal(combat.round, 1, "forcing the roll does not skip the round");
    assert.equal(combat.turn, 0);
  });
  assert.equal(summaryCards(gm).length, 1);
});

test("pressing next while the round waits stops waiting instead of skipping combatants", async () => {
  const { table, gm } = await openTable({ playerAnswers: false });

  await table.act(gm, () => gm.combat.startCombat());
  await table.act(gm, () => gm.combat.nextTurn());

  everyWorld(table, (world, combat) => {
    assert.equal(combat.round, 1);
    assert.equal(combat.turn, 0);
    assert.equal(combat.initiativePending.length, 0);
  });
});

test("starting a combat with next turn opens round 1 instead of ending the wait", async () => {
  const { table, gm } = await openTable();

  await table.act(gm, () => gm.combat.nextTurn());

  everyWorld(table, (world, combat) => {
    assert.equal(combat.round, 1);
    assert.equal(combat.turn, 0);
    assert.equal(combat.initiativePending.length, 0);
  });
});

test("resetting initiative while the round waits re-opens it", async () => {
  const { table, gm } = await openTable({ playerAnswers: false });

  await table.act(gm, () => gm.combat.startCombat());
  await table.act(gm, () => gm.combat.resetAll());

  everyWorld(table, (world, combat) => {
    assert.equal(combat.round, 1, "resetting scores does not change the round");
    assert.equal(combat.turn, null, "the round waits with nobody's turn again");
    assert.deepEqual(combat.initiativeAwaited.map(c => c.name).sort(), ["Borin", "Kael"]);
    assert.ok(Number.isFinite(combat.combatants.get("goblin-a").initiative), `${world.name}: NPCs re-rolled`);
  });
});

test("with players' own rolls switched off the GM's client rolls everyone at once", async () => {
  const { table, gm, pc } = await openTable({ playerRolls: false, playerAnswers: false });

  await table.act(gm, () => gm.combat.startCombat());

  assert.deepEqual(gm.rolls.map(roll => roll.combatant).sort(), ["borin", "goblin-a", "goblin-b", "kael"]);
  assert.deepEqual(pc.rolls, []);
  everyClient(table, (world, combat) => {
    assert.equal(combat.turn, 0);
    assert.equal(combat.initiativePending.length, 0);
    assert.equal(announcements(world).length, 1);
  });
  assert.equal(summaryCards(gm).length, 1);
});

test("every round rolls initiative again", async () => {
  const { table, gm, pc } = await openTable();

  await table.act(gm, () => gm.combat.startCombat());
  await table.act(gm, () => gm.combat.nextRound());

  assert.equal(gm.rolls.length, 4, "two NPCs in each of two rounds");
  assert.equal(pc.rolls.length, 4, "two characters in each of two rounds");
  everyWorld(table, (world, combat) => {
    assert.equal(combat.round, 2);
    assert.equal(combat.turn, 0);
    assert.equal(announcements(world).length, 2);
  });
  assert.deepEqual(summaryCards(gm).map(card => card.flags["clash-system"].round), [1, 2]);
});

test("a combatant that joins mid-round is given a place in the order", async () => {
  const { table, gm } = await openTable();

  await table.act(gm, () => gm.combat.startCombat());
  await table.joinCombatant({ id: "orc", name: "Orc", actor: hero(2, "will", "d8") });

  assert.deepEqual(gm.rolls.map(roll => roll.combatant), ["goblin-a", "goblin-b", "orc"]);
  everyWorld(table, (world, combat) => {
    assert.ok(Number.isFinite(combat.combatants.get("orc").initiative), `${world.name}: the orc rolled`);
    assert.equal(combat.turns.length, 5);
  });
  assert.equal(summaryCards(gm).length, 1, "a late arrival does not announce the round again");
});

test("an initiative group shares one roll, keeps its members together, and dissolves cleanly", async () => {
  const { table, gm } = await openTable();

  await table.act(gm, () => gm.combat.startCombat());
  const before = gm.rolls.length;
  await table.act(gm, () => gm.combat.setInitiativeGroup(["goblin-a", "goblin-b"], { name: "Gang", rollerId: "goblin-b" }));

  assert.equal(gm.rolls.length, before + 1, "one roll for the whole group");
  assert.equal(gm.rolls.at(-1).combatant, "goblin-b", "made with the member the GM chose");
  everyWorld(table, (world, combat) => {
    const [group] = combat.groups.contents;
    assert.equal(group.name, "Gang");
    assert.equal(combat.combatants.get("goblin-a").initiative, group.initiative);
    assert.equal(combat.combatants.get("goblin-b").initiative, group.initiative);
    const first = combat.turns.findIndex(combatant => combatant.id === "goblin-a");
    const second = combat.turns.findIndex(combatant => combatant.id === "goblin-b");
    assert.equal(Math.abs(first - second), 1, `${world.name}: members act one after the other`);
  });

  await table.act(gm, () => gm.combat.nextRound());
  assert.equal(gm.rolls.length, before + 2, "next round: the group rolls once (players roll their own)");

  await table.act(gm, () => gm.combat.disbandInitiativeGroup(gm.combat.groups.contents[0].id));
  assert.equal(gm.rolls.length, before + 4, "ungrouped members each roll again");
  everyWorld(table, (world, combat) => {
    assert.equal(combat.groups.size, 0);
    assert.notEqual(combat.combatants.get("goblin-a").initiative, null);
    assert.notEqual(combat.combatants.get("goblin-b").initiative, null);
  });
});

test("hidden combatants and fully hidden groups do not leak rolls onto the public summary card", async () => {
  const { table, gm } = await openTable();
  table.addCombatant({ id: "assassin", name: "Assassin", hidden: true, actor: hero(3, "deftness", "d12") });
  table.addCombatant({ id: "stalker-1", name: "Stalker 1", hidden: true, actor: hero(2, "deftness", "d8") });
  table.addCombatant({ id: "stalker-2", name: "Stalker 2", hidden: true, actor: hero(2, "deftness", "d8") });
  await table.act(gm, () => gm.combat.setInitiativeGroup(["stalker-1", "stalker-2"], { name: "Ambushers" }));

  await table.act(gm, () => gm.combat.startCombat());

  // Hidden combatants still receive initiative scores on the GM's tracker.
  assert.ok(Number.isFinite(gm.combat.combatants.get("assassin").initiative));
  assert.ok(Number.isFinite(gm.combat.combatants.get("stalker-1").initiative));
  assert.ok(Number.isFinite(gm.combat.combatants.get("stalker-2").initiative));

  // Only the two visible goblins' rolls appear on the public summary message.
  const [card] = summaryCards(gm);
  assert.deepEqual(card.rolls.map(roll => roll.record.combatant).sort(), ["goblin-a", "goblin-b"]);
  const summaryTemplate = gm.templates.at(-1);
  assert.deepEqual(
    summaryTemplate.data.rows.map(row => row.id).sort(),
    ["borin", "goblin-a", "goblin-b", "kael"]
  );
});
