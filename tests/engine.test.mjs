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

test("backup friends are other characters, and Can't borrow re-picks the friend", () => {
  const d = E.compact(fixture());
  const o = { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100 };
  const r = E.build(d, o);
  assert.ok(r.friendBackups.length >= 2);
  const persons = r.friendBackups.map(q => q.friend.person);
  assert.equal(new Set([r.friend.person, ...persons]).size, persons.length + 1, "each backup is a different character");
  for (let i = 0; i < r.friendBackups.length; i++) {
    const q = r.friendBackups[i];
    assert.ok(q.total <= r.total + 1e-9 && Math.abs(q.drop - (r.total - q.total)) < 1e-9);
    if (i) assert.ok(q.total <= r.friendBackups[i - 1].total + 1e-9, "best backup first");
    // The squad around a backup never repeats a character.
    const all = [d.chars["1"].n, ...q.players.map(p => p.person), q.friend.person];
    assert.equal(new Set(all).size, all.length);
  }
  // Saying you can't borrow the pick gives the first backup, with the same total.
  const n = E.build(d, { ...o, noBorrow: [r.friend.person] });
  assert.equal(n.friend.person, r.friendBackups[0].friend.person);
  assert.ok(Math.abs(n.total - r.friendBackups[0].total) < 1e-9);
  assert.ok(!n.friendBackups.some(q => q.friend.person === r.friend.person));
  // A backup whose character was a support player swaps that player out.
  const freed = r.friendBackups.find(q => r.players.some(p => p.person === q.friend.person));
  if (freed) assert.ok(freed.changes.players.drop.some(p => p.person === freed.friend.person));
});

test("training cards are read from their descriptions", () => {
  const tc = (name, description, extra = {}) => ({ id: 1, name, description, grade: 4, unlockLevel: 0, groupId: 0, displayOrder: 0, ...extra });
  const [a, b, c, d, e, f] = E.trainingCards([
    tc("A", 'Increases Speed, Stamina, and Kick Power. Obtain "200%" of the Stats from regular Training Cards. Guaranteed to obtain a 1-turn Turn Extension when training.'),
    tc("B", "Kick Power, Technical, Physical, and Intelligence will increase. Obtain '175%' of the stats from regular Training Cards. You have a chance to obtain a 3-turn Turn Extension."),
    tc("C", "Increases Technique, Stamina, and Intelligence. Its appearance rate is lower than a Gold Training Card, but you can gain 20x the Stats compared to the Gold Training Cards held by that Player."),
    tc("D", 'Increases Technical, Speed, Physical, and Kick Power. Guaranteed to appear once in the early stages of training to obtain "1,000%" stats of EGOIST Cards. Upon training, you can earn "10,000" FLOW Points.'),
    tc("E", 'Increases Intelligence, Technical, and Stamina. Obtain "250%" of the Stats from regular Training Cards. This only occurs during a "Card Union," but it is guaranteed to trigger within a "Card Union."', { groupId: 7, displayOrder: 1 }),
    tc("A", "$29", { unlockLevel: 80 }),
  ]);
  assert.deepEqual([...a.st], [0, 1, 5]); assert.equal(a.m, 2); assert.equal(a.tn, 1);
  assert.deepEqual([...b.st], [2, 3, 4, 5]); assert.equal(b.m, 1.75); assert.equal(b.tn, 0, "a chance of extra turns isn't counted");
  assert.deepEqual([...c.st], [0, 3, 4]); assert.ok(Math.abs(c.m - 20 * E.GOLD_REG) < 1e-9);
  assert.equal(d.m, 10); assert.equal(d.once, 1); assert.equal(d.fl, 10000);
  assert.equal(e.cu, 1); assert.equal(e.g, 7);
  assert.deepEqual([...f.st], [0, 1, 5], "a missing description borrows the same-named card's"); assert.equal(f.u, 80);
  // The training it's on is its first-listed stat's.
  const tn = x => E.DRILLS[x.tr].name;
  assert.equal(tn(a), "Ultra Shuttle Run");
  assert.equal(tn(b), "Blue Lock Man Shot Practice");
  assert.equal(tn(c), "Dribbling Training", "Technique first, even though it also trains Intelligence");
  assert.equal(tn(e), "Mental Imagery Training");
  // Only unlocked cards count, and only the highest unlocked tier of a group.
  const tiers = [{ u: 0, g: 5, o: 1, st: [1], m: 2.5 }, { u: 70, g: 5, o: 2, st: [1], m: 3.5 }, { u: 90, g: 5, o: 3, st: [1], m: 4.5 }, { u: 100, g: 0, o: 0, st: [2], m: 2 }];
  assert.deepEqual([...E.activeTC(tiers, 80).map(t => t.m)], [3.5]);
  assert.deepEqual([...E.activeTC(tiers, 100).map(t => t.m)].sort(), [2, 4.5]);
});

test("training cards count by the stats they train, at the card's level", () => {
  const raw = fixture();
  const card = (st, unlockLevel = 0) => [{ id: 1, name: "S", description: `Increases ${st}, Stamina, and Speed. Obtain "200%" of the Stats from regular Training Cards.`, grade: 4, unlockLevel, groupId: 0, displayOrder: 0 }];
  raw.characters["2"].linkedTrainingCards = card("Intelligence");
  raw.characters["3"].linkedTrainingCards = card("Physical");
  raw.characters["4"].linkedTrainingCards = card("Intelligence", 120);
  const d = E.compact(raw);
  assert.ok(d.norm.TC > 0);
  const ctx = E.context(d, { mainId: "1" }); // the main grows Intelligence 3x
  const tcPts = (id, L) => E.score(d.chars[id], L, ctx, true).parts.filter(p => p.kind === "TC").reduce((a, p) => a + p.p, 0);
  assert.ok(tcPts("2", 100) > tcPts("3", 100), "a card training the stat you chase counts more");
  assert.equal(tcPts("4", 100), 0, "not unlocked yet");
  assert.ok(tcPts("4", 120) > 0);
  const off = E.context(d, { mainId: "1", k: { TC: 0 } });
  assert.equal(E.score(d.chars["2"], 100, off, true).parts.filter(p => p.kind === "TC").length, 0);
  assert.match(E.describe(E.score(d.chars["2"], 100, ctx, true).parts.find(p => p.kind === "TC")), /Training card: Stamina, Speed, Intelligence ×2/);
  // A squad is still built, and data saved before training cards were read still works.
  assert.equal(E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX" }).players.length, 4);
  assert.equal(E.build(E.compact(fixture()), { mainId: "1", scenario: "SAVE BLUELOCK EX" }).players.length, 4);
});

test("the training you do every turn counts only its own abilities and ranks the training cards", () => {
  // Each ability keeps the training it belongs to.
  const ab = E.abilities({ 1: [{ name: "Dribbling Training Technical boost", value: 100 }, { name: "BLUE LOCK Man Shot Practice Limit Break: Level 12", value: 0 }, { name: "Mental Imagery Training Extra Bonus Grade 10", value: 500 }, { name: "Extra Bonus", value: 300 }] }).ab;
  const dn = i => (i >= 0 ? E.DRILLS[i].name : "");
  assert.deepEqual([...ab.map(([k, , , dr]) => `${k}:${dn(dr)}`)], ["D:Dribbling Training", "LB:Blue Lock Man Shot Practice", "EB:Mental Imagery Training", "EB:"]);
  assert.match(E.describe({ kind: "D", s: 3, v: 1000, dr: 1 }), /^Dribbling Training boost Technical 10%/);

  const raw = fixture();
  raw.supportCards["12"].rawAbilities = { 1: [{ name: "Ultra Shuttle Run Speed boost", value: 300000 }], 100: [{ name: "Ultra Shuttle Run Speed boost", value: 600000 }] };
  raw.characters["3"].linkedTrainingCards = [{ id: 1, name: "S", description: 'Increases Intelligence, Technical, and Stamina. Obtain "250%" of the Stats from regular Training Cards. Guaranteed to obtain a 2-turn Turn Extension.', grade: 4, unlockLevel: 0, groupId: 0, displayOrder: 0 }];
  raw.supportCards["13"].trainingCards = [{ id: 2, name: "T", description: 'Increases Speed, Stamina, and Kick Power. Obtain "100%" of the Stats from regular Training Cards.', grade: 4, unlockLevel: 0, groupId: 0, displayOrder: 0 }];
  const d = E.compact(raw);
  const o = { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100 };
  const sup12 = drill => E.score(d.sups["12"], 100, E.context(d, { mainId: "1", drill }), false).parts.filter(p => p.kind === "D").length;
  assert.equal(sup12(""), 1, "mixing trainings counts every drill boost");
  assert.equal(sup12("Ultra Shuttle Run"), 1);
  assert.equal(sup12("Mental Imagery Training"), 0, "another training's drill boost doesn't count");
  // Pick it for me: the main grows Intelligence 3x, so Mental Imagery Training.
  const r = E.build(d, { ...o, drill: "auto" });
  assert.equal(E.DRILLS[r.drill].name, "Mental Imagery Training");
  assert.equal(r.drillAuto, true);
  assert.equal(E.build(d, { ...o, drill: "mix" }).drill, -1);
  // The squad's training cards, best first; one training only stats you don't chase isn't worth leaving your training for.
  const plan = E.build(d, { ...o, drill: "Mental Imagery Training", w: [0, 1, 0, 0, 1, 0] }).tcPlan;
  assert.ok(plan.length >= 1);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i].v <= plan[i - 1].v);
  const t3 = plan.find(t => t.id === "3"), t13 = plan.find(t => t.id === "13");
  assert.ok(t3 && t13, "both cards' holders are in the squad");
  assert.equal(t3.click, true, "trains Intelligence at 250% with extra turns");
  assert.equal(t13.click, false, "trains only stats this goal doesn't chase");
  assert.equal(plan[0].id, "3");
  // Card 3 lists Intelligence first, so it's on Mental Imagery Training: the one you do anyway.
  assert.equal(E.DRILLS[t3.tr].name, "Mental Imagery Training");
  assert.equal(t3.yours, true);
  assert.equal(t13.yours, false);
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
  // It isn't guaranteed, so it counts half; and a borrowed friend doesn't switch it on.
  assert.ok(Math.abs(flow.synergy[0].score - E.EVENT_K * 5 * 15000 / d.norm.FS) < 1e-9);
  const raw = fixture();
  raw.owned["blpwcdb-owned-cards"] = raw.owned["blpwcdb-owned-cards"].filter(id => id !== 6);
  const noE = E.compact(raw);
  const others = [...new Set(Object.values(noE.chars).map(c => c.n))].filter(n => n !== "Partner E");
  const f = E.build(noE, { mainId: "1", scenario: "PLAN: FLOW and Challenge W", friendLevel: 100, k: { FLOW: 5 }, noBorrow: others });
  assert.equal(f.friend.person, "Partner E");
  assert.ok(f.sups.some(s => s.id === "15"));
  assert.equal(f.synergy.length, 0, "the friend alone doesn't switch the event on");
});

test("stat weights change the picks", () => {
  const d = E.compact(fixture());
  const r = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, w: [0, 5, 0, 0, 0, 0] });
  assert.ok(r.sups.some(s => s.id === "12"));
});

// Team builder: add match data to the made-up fixture.
function teamFixture() {
  const f = fixture();
  const st = (sp, ph, te, kp, iq) => ({ stamina: 400e6, speed: sp, physical: ph, technical: te, kickPower: kp, intelligence: iq });
  const set = (id, stats, apt, skills = []) => { const c = f.characters[id]; c.card.stats = stats; c.positionAptitude = apt; c.matchSkills = skills; };
  const link = (id, useType, req, mag) => ({ id, useType, requireCount: req.length, requiredCards: req.map(r => ({ mCharaId: r })), skills: [{ name: `Link ${id}`, magnitudeScore: mag, invokeRate: 10000 }] });
  set("1", st(300e6, 300e6, 300e6, 300e6, 300e6), [{ position: "CB", rank: "A" }]);
  set("2", st(300e6, 600e6, 300e6, 300e6, 700e6), [{ position: "CB", rank: "S" }]);
  set("3", st(800e6, 300e6, 600e6, 300e6, 300e6), [{ position: "OMF", rank: "A" }], [link(901, 1, [3, 6], 0.9)]);
  set("4", st(300e6, 300e6, 300e6, 900e6, 300e6), [{ position: "CF", rank: "S" }]);
  set("5", st(500e6, 500e6, 500e6, 500e6, 500e6), [{ position: "DMF", rank: "A" }], [link(902, 2, [5, 8], 0.9)]);
  set("6", st(300e6, 300e6, 300e6, 300e6, 300e6), [{ position: "RSB", rank: "A" }]);
  set("7", st(300e6, 650e6, 300e6, 300e6, 650e6), [{ position: "LSB", rank: "A" }]);
  set("8", st(9e9, 9e9, 18e9, 9e9, 9e9), [{ position: "OMF", rank: "S" }]);
  f.owned["blpwcdb-owned-cards"] = [1, 2, 3, 4, 5, 6, 7, 8];
  f.owned["blpwcdb-5v5-saved-teams"] = [{ name: "Mine", data: [{ cardId: 1 }, { cardId: 6 }, null, { cardId: 7 }, { cardId: 5 }] }, null];
  return f;
}

test("it keeps stats, position ratings and link skills, and rescales stats on the wrong scale", () => {
  const d = E.compact(teamFixture());
  assert.equal(d.chars["4"].ap.CF, "S");
  assert.equal(d.ms["901"].u, 1);
  assert.equal(d.ms["902"].u, 2);
  assert.equal(d.chars["8"].stFix, 1);
  assert.ok(d.chars["8"].st.reduce((a, b) => a + b, 0) < 5e9);
  assert.equal(d.teams[5][0].name, "Mine");
});

test("5v5 uses 5 different characters, puts the best kicker up front and picks its own shape", () => {
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 5, kLink: 0, kSkill: 0 });
  const ids = r.rows.map(x => x.id);
  assert.equal(ids.filter(Boolean).length, 5);
  assert.equal(new Set(ids.map(id => d.chars[id].n)).size, 5);
  assert.equal(r.rows[0].role, "FW");
  assert.equal(r.rows.find(x => x.id === "4").role, "FW");
  assert.ok(E.SHAPES5.some(s => s.name === r.formation));
  assert.ok(r.rows.some(x => x.role === "DF"));
  assert.equal(r.saved[0].name, "Mine");
  assert.ok(r.total >= r.saved[0].total);
  // A fixed shape is kept.
  const f = E.team(d, { mode: 5, kLink: 0, kSkill: 0, formation: "1-1-3" });
  assert.equal(f.formation, "1-1-3");
  assert.equal(f.rows.filter(x => x.role === "FW").length, 3);
});

test("a strong enough link skill pulls its partner into the team", () => {
  const d = E.compact(teamFixture());
  const off = E.team(d, { mode: 5, kLink: 0, kSkill: 0 });
  const on = E.team(d, { mode: 5, kLink: 5, kSkill: 0 });
  assert.ok(!off.rows.some(x => x.id === "6") || off.links.length === 0);
  assert.ok(on.rows.some(x => x.id === "6") && on.rows.some(x => x.id === "3"));
  assert.equal(on.links[0].id, "901");
});

test("10v10 picks a formation, prefers rated positions and uses 10v10 links only", () => {
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 10, formation: "4-3-3", kLink: 5 });
  assert.equal(r.formation, "4-3-3");
  assert.equal(r.rows.length, 10);
  const cf = r.rows.find(x => x.pos === "CF");
  assert.equal(cf.id, "4");
  assert.ok(r.links.every(l => d.ms[l.id].u === 2));
  const best = E.team(d, { mode: 10, formation: "best" });
  assert.ok(E.FORMATIONS.some(f => f.name === best.formation));
});

test("a card's level adds its curve to every stat and can win it a place", () => {
  const f = teamFixture();
  const curve = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [i + 1, i * 10e6]));
  for (const c of Object.values(f.characters)) c.curve = curve;
  f.owned["blpwcdb-card-levels"] = { 6: [150, 0] };
  const d = E.compact(f);
  assert.ok(d.curves && Object.keys(d.curves).length >= 1);
  const lv = E.cardLevel(d, "6");
  assert.equal(lv.level, 150);
  assert.equal(E.statsAt(d, "6", 150)[5], d.chars["6"].st[5] + 1490e6);
  assert.equal(E.cardLevel(d, "3").level, 50);
  assert.ok(E.cardLevel(d, "3").guessed);
  const r = E.team(d, { mode: 5, kLink: 0, kSkill: 0 });
  assert.ok(r.rows.some(x => x.id === "6"), "the Lv 150 card plays");
  assert.equal(r.rows.find(x => x.id === "6").level, 150);
});

test("own skills count, scaled by Intelligence against the team", () => {
  const f = teamFixture();
  f.characters["6"].signatureSkills = [{ name: "Big Shot", magnitudeScore: 3, invokeRate: 10000 }];
  const d = E.compact(f);
  assert.equal(d.chars["6"].sk[0][0], "Big Shot");
  const off = E.team(d, { mode: 5, kLink: 0, kSkill: 0 });
  const on = E.team(d, { mode: 5, kLink: 0, kSkill: 1 });
  assert.ok(!off.rows.some(x => x.id === "6"));
  const row = on.rows.find(x => x.id === "6");
  assert.ok(row && row.skill > 0);
  assert.ok(row.mult >= 0.5 && row.mult <= 1.1);
  // Below-average Intelligence lowers the trigger chance.
  assert.ok(row.mult < 0.8);
});

test("locked cards always play, left-out cards never do, and each spot has a backup", () => {
  const d = E.compact(teamFixture());
  const base = E.team(d, { mode: 5, kLink: 0, kSkill: 0 });
  const benched = base.rows.find(x => x.id === "4").id;
  const r = E.team(d, { mode: 5, kLink: 0, kSkill: 0, lock: ["6"], out: [benched] });
  assert.ok(r.rows.some(x => x.id === "6"));
  assert.ok(!r.rows.some(x => x.id === benched));
  assert.ok(base.rows.every(x => x.backup && !base.rows.some(y => y.id === x.backup.id) && x.backup.loss >= 0));
  const t = E.team(d, { mode: 10, formation: "4-3-3", lock: ["6"] });
  assert.ok(t.rows.some(x => x.id === "6"));
});

test("each position's stat mix can be changed", () => {
  const d = E.compact(teamFixture());
  assert.deepEqual([...E.roleWeights().FW], [...E.ROLE_W.FW]);
  // Make FW all about Speed: the fastest card (3) becomes the forward.
  const r = E.team(d, { mode: 5, kLink: 0, kSkill: 0, kCap: 0, formation: "1-2-2", roleW: { FW: [0, 1, 0, 0, 0, 0] } });
  assert.ok(r.rows.some(x => x.id === "3" && x.role === "FW"));
  assert.match(E.roleLabel("FW"), /^FW: Kick Power/);
});

test("two 5v5 teams share no card, and no character unless allowed", () => {
  const f = teamFixture();
  const st = (sp, ph, te, kp, iq) => ({ stamina: 400e6, speed: sp, physical: ph, technical: te, kickPower: kp, intelligence: iq });
  const add = (id, name, stats, apt) => { f.characters[id] = { card: { id, name, cardTitle: `[${name} test]`, stats }, characterName: name, maxLevel: 150, trainingBrackets: [], rawAbilities: {}, scenarioAbilities: [], positionAptitude: apt, matchSkills: [] }; };
  add(9, "Kicker G", st(300e6, 300e6, 300e6, 800e6, 300e6), [{ position: "CF", rank: "A" }]);
  add(10, "Wall H", st(600e6, 600e6, 600e6, 200e6, 300e6), [{ position: "CB", rank: "A" }]);
  add(11, "Runner I", st(700e6, 300e6, 500e6, 300e6, 300e6), [{ position: "LMF", rank: "A" }]);
  add(12, "Partner E", st(400e6, 400e6, 400e6, 600e6, 300e6), [{ position: "RWG", rank: "A" }]);
  f.owned["blpwcdb-owned-cards"] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const d = E.compact(f);
  const persons = t => t.rows.map(x => d.chars[x.id].n);
  const r = E.team(d, { mode: 5, teams: 2, kLink: 0, kSkill: 0 });
  assert.equal(r.rows.length, 5);
  assert.equal(r.second.rows.length, 5);
  const a = r.rows.map(x => x.id), b = r.second.rows.map(x => x.id);
  assert.ok(!a.some(id => b.includes(id)), "no card in both");
  assert.ok(!persons(r).some(n => persons(r.second).includes(n)), "no character in both");
  assert.ok(r.total >= r.second.total);
  assert.ok(Math.abs(r.combined - r.total - r.second.total) < 1e-9);
  // Allowing the same character can only help, and a locked card plays in one of the teams.
  const same = E.team(d, { mode: 5, teams: 2, sameChar: true, kLink: 0, kSkill: 0 });
  assert.ok(same.combined >= r.combined - 1e-9);
  const lockedId = d.owned.chars.find(id => !a.includes(id) && !b.includes(id)) || "6";
  const l = E.team(d, { mode: 5, teams: 2, kLink: 0, kSkill: 0, lock: [lockedId] });
  assert.ok([...l.rows, ...l.second.rows].some(x => x.id === lockedId));
});

test("you can change what you own and your levels, and a newer file keeps those changes", () => {
  let d = E.compact(fixture());
  assert.ok(!d.owned.chars.includes("8"));
  d = E.edit(d, "chars", "8", { own: true, level: 120 });
  assert.ok(d.owned.chars.includes("8"));
  assert.equal(d.levels["8"], 120);
  assert.ok(d.edited);
  d = E.edit(d, "chars", "3", { own: false });
  assert.ok(!d.owned.chars.includes("3"));
  d = E.edit(d, "sups", "11", { level: 999 });
  assert.equal(d.levels["11"], 150, "levels stop at the card's max");
  assert.equal(E.edit(d, "chars", "nope", { own: true }), d);
  // The higher level changes what a card is worth.
  const ctx = E.context(d, { mainId: "1" });
  assert.ok(E.score(d.chars["8"], 120, ctx, true).total >= E.score(d.chars["8"], 1, ctx, true).total);
  assert.ok(E.abilitiesAt(d.sups["11"], 100).some(x => x.kind === "T"));
  // Loading the file again keeps your changes; a card the old file didn't have comes from the new one.
  const f = fixture();
  f.characters["30"] = f.characters["8"]; f.owned["blpwcdb-owned-cards"].push(30);
  const m = E.merge(d, f);
  assert.ok(m.owned.chars.includes("8") && !m.owned.chars.includes("3") && m.owned.chars.includes("30"));
  assert.equal(m.levels["8"], 120);
  // Without changes on the page, the file wins as before.
  const plain = E.merge(E.compact(fixture()), fixture());
  assert.ok(plain.owned.chars.includes("3"));
});

test("a file with only a few cards adds them, on the same scale, without dropping the rest", () => {
  const base = teamFixture();
  const curve = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [i + 1, i * 10e6]));
  for (const c of Object.values(base.characters)) c.curve = curve;
  let d = E.compact(base);
  d = E.edit(d, "chars", "6", { level: 99 });
  const extra = { source: "test", scraped: "2026-12-18T00:00:00Z", supportCards: {}, characters: {
    40: { card: { id: 40, name: "New Star", cardTitle: "[New]", stats: { stamina: 7.8e15, speed: 7.4e15, physical: 14.6e15, technical: 6.6e15, kickPower: 17.4e15, intelligence: 6.2e15 } },
      characterName: "New Star", maxLevel: 150, curve: Object.fromEntries(Array.from({ length: 150 }, (_, i) => [i + 1, i * 6.7e13])),
      trainingBrackets: [], rawAbilities: {}, scenarioAbilities: [], positionAptitude: [{ position: "CF", rank: "S" }], matchSkills: [], signatureSkills: [] } },
    owned: { "blpwcdb-owned-cards": [40], "blpwcdb-card-levels": { 40: [60, 0] } } };
  const m = E.merge(d, extra);
  assert.equal(Object.keys(m.chars).length, Object.keys(d.chars).length + 1);
  assert.ok(m.owned.chars.includes("40") && d.owned.chars.every(id => m.owned.chars.includes(id)));
  assert.equal(m.levels["40"], 60);
  assert.equal(m.levels["6"], 99);
  assert.equal(m.chars["40"].stFix, 1);
  const tot = id => m.chars[id].st.reduce((a, b) => a + b, 0);
  assert.ok(tot("40") < tot("1") * 2 && tot("40") > tot("1") / 2, "rescaled to the loaded cards");
  assert.notEqual(m.chars["40"].cv, m.chars["1"].cv);
  assert.ok(E.statsAt(m, "1", 150)[0] > E.statsAt(m, "1", 1)[0], "old curves still work");
  assert.ok(E.team(m, { mode: 5 }).rows.length === 5);
});

test("the captain is the best ball carrier who isn't a DF, goes first, and can be picked", () => {
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 5, kLink: 0, kSkill: 0 });
  const cap = r.rows.filter(x => x.captain);
  assert.equal(cap.length, 1);
  assert.equal(r.rows[0].captain, true, "captain is listed first (leftmost)");
  assert.notEqual(cap[0].role, "DF");
  assert.equal(r.captain, cap[0].id);
  assert.ok(r.capPts > 0);
  // It's the best carrier (half Speed/Physical/Technical, half Kick Power) among the non-DF players.
  const carry = id => { const S = E.statsAt(d, id, E.cardLevel(d, id).level); return E.CARRY_W.reduce((a, w, k) => a + w * S[k], 0); };
  for (const x of r.rows) if (x.role !== "DF") assert.ok(carry(cap[0].id) >= carry(x.id));
  // Picking a captain yourself.
  const other = r.rows.find(x => !x.captain).id;
  const p = E.team(d, { mode: 5, kLink: 0, kSkill: 0, captain: other, lock: [other] });
  assert.equal(p.captain, other);
  assert.equal(p.rows[0].id, other);
  // A picked captain who isn't in the best team is put in it, without locking.
  const bench = d.owned.chars.find(id => !r.ids.includes(id));
  assert.ok(bench, "fixture has a card left out of the best team");
  const q = E.team(d, { mode: 5, kLink: 0, kSkill: 0, captain: bench });
  assert.ok(q.ids.includes(bench));
  assert.equal(q.captain, bench);
  // Without captain points the captain still shows but adds nothing.
  assert.equal(E.team(d, { mode: 5, kCap: 0 }).capPts, 0);
  // 10v10 has a captain too, and a saved team's first card is its captain.
  const t = E.team(d, { mode: 10, formation: "4-3-3" });
  assert.equal(t.rows.filter(x => x.captain).length, 1);
  assert.equal(r.saved[0].captain, "1");
});

// Advisors: a separate made-up export.
function advisorFixture() {
  const vals = (start, end) => Array.from({ length: 150 }, (_, i) => Math.round(start + ((end - start) * i) / 149));
  const adv = (id, name, abil) => [String(id), { advisor: { id, name, nickname: `[${name} adv]` }, maxLevel: 150, elementName: "Intelligence",
    abilitiesByLevel: { levelRange: [1, 150], abilities: Object.fromEntries(abil.map(([n, a, b, first = 1]) => [n, { firstLevel: first, values: vals(a, b).slice(first - 1) }])) } }];
  return {
    source: "test", scraped: "2026-12-12T00:00:00Z",
    advisors: Object.fromEntries([
      adv(21, "Coach", [["Training Intelligence Boost Up", 10000, 30000], ["Special Lecture Bonus", 20000, 40000, 60]]),
      adv(22, "Brain A", [["Training Intelligence Boost Up", 100000, 300000]]),
      adv(23, "Speed Coach", [["Training Speed Boost Up", 50000, 90000]]),
      adv(24, "Not Owned", [["Constant Intelligence Boost Up", 1000000, 3000000]]),
    ]),
    owned: { "blpwcdb-owned-advisors": [21, 22, 23], "blpwcdb-card-levels": { 21: [100, 0], 22: [150, 0], 23: [150, 0] } },
  };
}

test("advisors load in either order and keep the cards", () => {
  const a = E.merge(E.merge(null, fixture()), advisorFixture());
  const b = E.merge(E.merge(null, advisorFixture()), fixture());
  for (const d of [a, b]) {
    assert.equal(Object.keys(d.chars).length, 8);
    assert.equal(Object.keys(d.adv).length, 4);
    assert.deepEqual([...d.owned.adv], ["21", "22", "23"]);
    assert.equal(d.levels["22"], 150);
    assert.equal(d.levels["11"], 100);
  }
  // Values follow the level, and abilities that start later aren't there before.
  const c = E.context(a, { mainId: "1" });
  assert.ok(E.score(a.adv["21"], 100, c).total > E.score(a.adv["21"], 1, c).total);
  assert.ok(!E.score(a.adv["21"], 59, c).parts.some(p => p.kind === "SLB"));
  assert.ok(E.score(a.adv["21"], 60, c).parts.some(p => p.kind === "SLB"));
  assert.throws(() => E.merge(null, { nothing: true }));
});

test("the best advisor joins, but never as the same person as a player", () => {
  const d = E.merge(E.merge(null, fixture()), advisorFixture());
  const r = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100 });
  assert.ok(r.advisor);
  const persons = [d.chars["1"].n, ...r.players.map(p => d.chars[p.id].n), d.chars[r.friend.id].n];
  assert.ok(!persons.includes(d.adv[r.advisor.id].n));
  // The strong "Brain A" advisor wins over the Brain A player, and the player slot goes to someone else.
  assert.equal(r.advisor.id, "22");
  assert.ok(!r.players.some(p => d.chars[p.id].n === "Brain A"));
  assert.ok(r.upgrades.advs.some(x => x.id === "24") || r.upgrades.advs.length === 0);
});

test("goals turn into stat weights: total, a role's mix (main stat doubled), or your own", () => {
  assert.deepEqual([...E.goalWeights("total")], [1, 1, 1, 1, 1, 1]);
  assert.deepEqual([...E.goalWeights("position", "FW")], [1, 1.25, 1.25, 1.25, 1, 2]);
  assert.deepEqual([...E.goalWeights("position", "MF")], [1, 2, 1.5, 2, 1, 1.5]);
  assert.deepEqual([...E.goalWeights("position", "DF")], [1, 2, 2, 2, 1, 1]);
  assert.deepEqual([...E.goalWeights("position", "FW", null, { FW: [0, 0, 0, 0, 2, 0] })], [1, 1, 1, 1, 2, 1]);
  assert.deepEqual([...E.goalWeights("custom", null, [0, 3, 1, 1, -2, 1])], [0, 3, 1, 1, 0, 1]);
});

test("it finds where the team plays a character, by card or by person", () => {
  const d = E.compact(teamFixture());
  const t = E.team(d, { mode: 5, kLink: 0 });
  const at = E.roleInTeam(d, t, "4");
  assert.equal(at.role, "FW");
  // Brain A's other card (id 2 vs 7) still counts as the same person.
  const brain = t.rows.find(r => r.id && d.chars[r.id].n === "Brain A");
  if (brain) assert.equal(E.roleInTeam(d, t, brain.id === "2" ? "7" : "2").role, brain.role);
  assert.equal(E.roleInTeam(d, { rows: [] }, "4"), null);
});

test("a position goal moves the picks toward that role's stats", () => {
  const d = E.compact(fixture());
  const total = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, w: E.goalWeights("total") });
  const fw = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, w: E.goalWeights("position", "FW") });
  assert.ok(fw.ctx.rel[5] > total.ctx.rel[5]);
});
