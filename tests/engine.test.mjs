// Checks for the calculation code in index.html (<script id="engine">).
// Run with: node --test
// The fixture below is made up; it only has the shape of a bluelockdb export.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src + ";this.E=ENGINE;", ctx);
const E = ctx.E;

test("the engine doesn't touch the page, storage or network", () => {
  const code = src.replace(/\/\/.*$/gm, "");
  for (const name of ["document", "window", "localStorage", "sessionStorage", "fetch", "XMLHttpRequest", "indexedDB"]) {
    assert.ok(!new RegExp(`\\b${name}\\b`).test(code), `engine uses ${name}`);
  }
});

const ab = (name, value) => ({ name, value });
const growth = (st, sp, ph, te, kp, iq) => [{ minLevel: 1, stamina: st, speed: sp, physical: ph, technical: te, kickPower: kp, intelligence: iq }];
const chara = (id, name, abil, gr = growth(10000, 10000, 10000, 10000, 10000, 10000), extra = {}) => [String(id), {
  card: { id, name, cardTitle: `[${name} test]` }, characterName: name, maxLevel: 150,
  trainingBrackets: gr, rawAbilities: { 1: abil, 100: abil.map(a => ({ ...a, value: a.value * 2 })) }, scenarioAbilities: [], ...extra,
}];
const support = (id, name, abil, extra = {}) => [String(id), {
  card: { id, name, description: extra.description || "", rarity: "UR", isExtraSupport: !!extra.x }, maxLevel: 150,
  rawAbilities: { 1: abil, 100: abil.map(a => ({ ...a, value: a.value * 2 })) },
}];

function fixture() {
  return {
    source: "test", scraped: "2026-12-12T00:00:00Z",
    characters: Object.fromEntries([
      chara(1, "Main Guy", [], growth(10000, 10000, 10000, 10000, 10000, 30000)),
      chara(2, "Brain A", [ab("Training Intelligence Boost Up", 100000)]),
      chara(3, "Speedy B", [ab("Training Speed Boost Up", 100000)]),
      chara(4, "Lecturer C", [ab("Special Lecture Bonus", 100000)]),
      chara(5, "Brain D", [ab("Constant Intelligence Boost Up", 2000000)]),
      chara(6, "Partner E", [ab("Training Kick Power Boost Up", 30000)]),
      chara(7, "Brain A", [ab("Training Intelligence Boost Up", 60000)]),
      chara(8, "Star F", [ab("Training Intelligence Boost Up", 200000), ab("Special Lecture Bonus", 150000)]),
    ]),
    supportCards: Object.fromEntries([
      support(11, "Int Card", [ab("Training Intelligence Boost Up", 80000), ab("Mental Imagery Training Intelligence boost", 300000)]),
      support(12, "Speed Card", [ab("Training Speed Boost Up", 80000)]),
      support(13, "Bonus Card", [ab("Training Bonus", 3000)]),
      support(14, "Kick Card", [ab("Training Kick Power Boost Up", 60000)]),
      support(15, "Flow Card", [ab("Constant FLOW Points Earned Fixed Value Up", 480), ab("Constant Intelligence Boost Up", 500000)],
        { description: "(2) Special Event<br>[Include either of these as Training Players: Partner E, Nobody] <br>・Obtain \"15,000\" FLOW Points" }),
      support(16, "Weak Card", [ab("Training Stamina Boost Up", 10000)]),
      support(17, "Ex Card", [ab("Lecture Rate Up", 5000)], { x: true }),
    ]),
    owned: {
      "blpwcdb-owned-cards": [1, 2, 3, 4, 5, 6, 7, 99],
      "blpwcdb-owned-support-cards": [11, 12, 13, 14, 15, 16, 17],
      "blpwcdb-card-levels": { 1: [100, 0], 2: [1, 0], 7: [100, 0], 11: [100, 0] },
    },
  };
}

test("it reads ability names into kinds and stats", () => {
  assert.deepEqual([...E.classify("Training Kick Power Boost Up")], ["T", 5]);
  assert.deepEqual([...E.classify("Blue Lock Man Shot Practice Kick Power boost")], ["D", 5]);
  assert.deepEqual([...E.classify("Constant Intelligence Boost Up")], ["C", 4]);
  assert.deepEqual([...E.classify("Intelligence growth rate up")], ["G", 4]);
  assert.deepEqual([...E.classify("Dribbling Training Special Training occurrence rate up")], ["STR", -1]);
  assert.equal(E.classify("some event name"), null);
});

test("it turns the export into compact data with owned cards and levels", () => {
  const d = E.compact(fixture());
  assert.equal(Object.keys(d.chars).length, 8);
  assert.deepEqual([...d.owned.sups], ["11", "12", "13", "14", "15", "16", "17"]);
  assert.equal(d.owned.unknownChars, 1);
  assert.equal(d.levels["11"], 100);
  assert.equal(d.sups["15"].need.pts, 15000);
  assert.deepEqual([...d.sups["15"].need.names], ["Partner E", "Nobody"]);
  assert.equal(d.norm.T, 400000);
  assert.throws(() => E.compact({ hello: 1 }));
});

test("it fills every slot, favours the stat the character grows best and never repeats a character", () => {
  const d = E.compact(fixture());
  const r = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100 });
  assert.equal(r.players.length, 4);
  assert.equal(r.sups.length, 4);
  assert.equal(r.extra.id, "17");
  const persons = [d.chars["1"].n, ...r.players.map(p => d.chars[p.id].n), d.chars[r.friend.id].n];
  assert.equal(new Set(persons).size, persons.length);
  // The Intelligence card beats the Speed card for a character that grows Intelligence 3x.
  const ids = r.sups.map(s => s.id);
  assert.ok(ids.includes("11"));
  assert.ok(!ids.includes("16"));
  // The higher-level copy of Brain A is used, and the strongest card overall is borrowed.
  assert.ok(r.players.some(p => p.id === "7"));
  assert.equal(r.friend.id, "8");
});

test("a card's level changes its value", () => {
  const d = E.compact(fixture());
  const c = E.context(d, { mainId: "1" });
  assert.ok(E.score(d.sups["11"], 100, c).total > E.score(d.sups["11"], 1, c).total);
});

test("FLOW counts only in PLAN: FLOW, and a Special Event pulls in the player it needs", () => {
  const d = E.compact(fixture());
  const flow = E.build(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge W", friendLevel: 100, k: { FLOW: 5 } });
  assert.ok(flow.sups.some(s => s.id === "15"));
  assert.equal(flow.synergy.length, 1);
  assert.ok(flow.players.some(p => d.chars[p.id].n === "Partner E"));
  const other = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, k: { FLOW: 5 } });
  assert.equal(other.synergy.length, 0);
});

test("stat weights change the picks", () => {
  const d = E.compact(fixture());
  const r = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, w: [0, 5, 0, 0, 0, 0] });
  assert.ok(r.sups.some(s => s.id === "12"));
});
