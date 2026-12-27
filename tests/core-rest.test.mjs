import test from "node:test";
import assert from "node:assert/strict";

// ClashActor extends Foundry's Actor; stub the globals it touches at rest.
globalThis.Actor = class Actor {};
const messages = [];
globalThis.ChatMessage = {
  getSpeaker: () => ({}),
  create: async data => {
    messages.push(data);
    return data;
  }
};
globalThis.ui = { notifications: { warn: () => {} } };
globalThis.game = {
  i18n: {
    localize: key => key,
    format: (key, data) => `${key} ${JSON.stringify(data)}`
  }
};

const { ClashActor } = await import(new URL("../module/documents/actor.mjs", import.meta.url).href);

function makeActor(level, stabilized) {
  const actor = new ClashActor();
  actor.name = "Test";
  actor.system = {
    injury: { level, stabilized },
    burn: { value: 1, max: 6 }
  };
  actor.items = [];
  const calls = [];
  actor.update = async data => calls.push(data);
  actor.updateEmbeddedDocuments = async () => {};
  return { actor, calls };
}

async function rest(level, stabilized) {
  messages.length = 0;
  const { actor, calls } = makeActor(level, stabilized);
  await actor.coreRest();
  return { update: calls[0], content: messages[0]?.content ?? "" };
}

test("Core Rest heals a stabilized injury by one level", async () => {
  const { update, content } = await rest(3, true);
  assert.equal(update["system.injury.level"], 2);
  assert.equal(update["system.injury.stabilized"], true);
  assert.equal(update["system.burn.value"], 6);
  assert.match(content, /CLASH\.Chat\.InjuryImproved/);
});

test("Core Rest worsens an unstabilized injury by one level", async () => {
  const { update, content } = await rest(3, false);
  assert.equal(update["system.injury.level"], 4);
  assert.equal(update["system.injury.stabilized"], false);
  assert.match(content, /CLASH\.Chat\.InjuryWorsened/);
});

test("Core Rest removes a stabilized level-1 injury", async () => {
  const { update, content } = await rest(1, true);
  assert.equal(update["system.injury.level"], 0);
  assert.equal(update["system.injury.stabilized"], true);
  assert.match(content, /CLASH\.Chat\.InjuryHealed/);
});

test("Core Rest leaves an uninjured character at level zero", async () => {
  const { update, content } = await rest(0, true);
  assert.equal(update["system.injury.level"], 0);
  assert.equal(update["system.burn.value"], 6);
  assert.doesNotMatch(content, /CLASH\.Chat\.Injury/);
});

test("Core Rest warns when an unstabilized injury reaches the death threshold", async () => {
  const { update, content } = await rest(5, false);
  assert.equal(update["system.injury.level"], 6);
  assert.match(content, /CLASH\.Chat\.DeathBody/);
});

test("Core Rest escapes actor names and stamps clash-system card flags", async () => {
  messages.length = 0;
  const { actor } = makeActor(0, true);
  actor.name = "<img src=x onerror=alert(1)> & 'Bob'";
  await actor.coreRest();
  const msg = messages[0];
  assert.equal(msg?.flags?.["clash-system"]?.card, "rest");
  assert.doesNotMatch(msg?.content ?? "", /<img src=x/);
  assert.match(msg?.content ?? "", /&lt;img src=x onerror=alert\(1\)&gt; &amp; &#x27;Bob&#x27;/);
});
