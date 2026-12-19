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
  // The Special Event names no scenario (so it counts in either PLAN: FLOW) and may not occur, so it counts half.
  assert.equal(d.sups["15"].ev.length, 1);
  assert.equal(d.sups["15"].ev[0].pts, 15000 * E.EVENT_K);
  assert.deepEqual(JSON.parse(JSON.stringify(d.sups["15"].ev[0].req)), [["Partner E", "Nobody"]]);
  assert.equal(d.rev, E.REV);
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
  // (FLOW points in the W version have their own weight.)
  const flow = E.build(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge W", friendLevel: 100, k: { FLOWW: 5 } });
  assert.ok(flow.sups.some(s => s.id === "15"));
  assert.equal(flow.synergy.length, 1);
  assert.ok(flow.players.some(p => d.chars[p.id].n === "Partner E"));
  const other = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, k: { FLOW: 5 } });
  assert.equal(other.synergy.length, 0);
  // It isn't guaranteed, so it counts half; and a borrowed friend doesn't switch it on.
  const fnorm = E.context(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge W" }).flowNorm;
  assert.ok(Math.abs(flow.synergy[0].score - 5 * E.EVENT_K * 15000 / fnorm) < 1e-9);
  const raw = fixture();
  raw.owned["blpwcdb-owned-cards"] = raw.owned["blpwcdb-owned-cards"].filter(id => id !== 6);
  const noE = E.compact(raw);
  const others = [...new Set(Object.values(noE.chars).map(c => c.n))].filter(n => n !== "Partner E");
  const f = E.build(noE, { mainId: "1", scenario: "PLAN: FLOW and Challenge W", friendLevel: 100, k: { FLOWW: 5 }, noBorrow: others });
  assert.equal(f.friend.person, "Partner E");
  assert.ok(f.sups.some(s => s.id === "15"));
  assert.equal(f.synergy.length, 0, "the friend alone doesn't switch the event on");
});

test("stat weights change the picks", () => {
  const d = E.compact(fixture());
  const r = E.build(d, { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, w: [0, 5, 0, 0, 0, 0] });
  assert.ok(r.sups.some(s => s.id === "12"));
});

// Team builder: add match data to the made-up fixture. Skill descriptions are written for the tests, in the
// game's style; each card lists two recommended positions, as the export does.
const sk = (desc, mag, name = desc.slice(0, 12)) => ({ name, description: desc, magnitudeScore: mag, invokeRate: 10000 });
const SHOT = "Boosts this player's Shot success rate for the whole match.";
const PASS = "During matches, raises the Pass success rate of all allies.";
const BLOCK = "Raises your Shot Block success rate for a short time.";
const CUT = "Greatly raises this player's Interception success rate during a match.";
const RUN = "Raises your own Attack success rate for a while.";
const LOOSE = "Raises your chance of winning possession during a Second Ball fight.";
const BUFF = "Greatly boosts this player's Physical during a match.";
function teamFixture() {
  const f = fixture();
  const st = (sp, ph, te, kp, iq) => ({ stamina: 400e6, speed: sp, physical: ph, technical: te, kickPower: kp, intelligence: iq });
  const set = (id, stats, apt, own, links = []) => { const c = f.characters[id]; c.card.stats = stats; c.positionAptitude = apt.map(([position, rank]) => ({ position, rank })); c.signatureSkills = own; c.matchSkills = links; };
  const link = (id, useType, req, mag, desc = PASS) => ({ id, useType, requireCount: req.length, requiredCards: req.map((r, i) => ({ mCharaId: r, isTarget: i === 0 ? 1 : 0 })), skills: [{ name: `Link ${id}`, description: desc, magnitudeScore: mag, invokeRate: 10000 }] });
  set("1", st(300e6, 300e6, 300e6, 300e6, 300e6), [["CB", "A"], ["LSB", "B"]], [sk(BLOCK, 0.6)]);
  set("2", st(300e6, 600e6, 300e6, 300e6, 700e6), [["CB", "S"], ["DMF", "A"]], [sk(CUT, 0.8)]);
  set("3", st(800e6, 300e6, 600e6, 300e6, 300e6), [["OMF", "A"], ["LWG", "A"]], [sk(RUN, 0.7)], [link(901, 1, [3, 6], 0.9)]);
  set("4", st(300e6, 300e6, 300e6, 900e6, 300e6), [["CF", "S"], ["RWG", "A"]], [sk(SHOT, 0.9), sk("Lowers the Opposing Team's Shot Block success rate for a while.", 0.5)]);
  set("5", st(500e6, 500e6, 500e6, 500e6, 500e6), [["DMF", "A"], ["OMF", "B"]], [sk(PASS, 0.7)], [link(902, 2, [5, 8], 0.9)]);
  set("6", st(300e6, 300e6, 300e6, 300e6, 300e6), [["RSB", "A"], ["CB", "B"]], [sk(BUFF, 0.3)]);
  set("7", st(300e6, 650e6, 300e6, 300e6, 650e6), [["LSB", "A"], ["LMF", "B"]], [sk(LOOSE, 0.6)]);
  set("8", st(9e9, 9e9, 18e9, 9e9, 9e9), [["OMF", "S"], ["CF", "A"]], [sk(RUN, 0.5), sk(BUFF, 0.4)]);
  f.owned["blpwcdb-owned-cards"] = [1, 2, 3, 4, 5, 6, 7, 8];
  f.owned["blpwcdb-5v5-saved-teams"] = [{ name: "Mine", data: [{ cardId: 1 }, { cardId: 6 }, null, { cardId: 7 }, { cardId: 5 }] }, null];
  return f;
}
// A card's own skill points in a role: each skill's value × its group's weight for that role.
const ownPts = (d, id, role, gw = E.GROUP_W) => d.chars[id].sk.reduce((a, s) => a + s[1] * gw[role][E.GROUPS.indexOf(s[2])], 0);
// The team scores them against the most any owned card scores in any role (= 1).
const skMax = (d, gw = E.GROUP_W) => Math.max(...d.owned.chars.flatMap(id => E.ROLES.map(r => ownPts(d, id, r, gw))));
const relPts = (d, id, role, gw = E.GROUP_W) => ownPts(d, id, role, gw) / skMax(d, gw);

test("skills are sorted by what they do, the opponent's side included", () => {
  const cases = [
    [SHOT, "SH"], ["Lowers the Opposing Team's Shot Block success rate for a while.", "SH"],
    [BLOCK, "DE"], ["After stopping an attack, greatly lowers the Speed, Attack success rate, and Shot success rate of the match-up opponent.", "DE"],
    [CUT, "DE"], ["For a while, lowers the Interception success rate of the Opposing Team player with the highest Intelligence.", "PA"],
    [RUN, "AT"], ["Greatly raises your Dribbling Speed during matches.", "AT"],
    ["Teases the opponent to boost Speed and Attack success rate of this player for a short time.", "AT"],
    [PASS, "PA"], ["Raises the Cross execution rate of teammates other than self.", "PA"], ["For a short time, you are more likely to be the pass target.", "PA"],
    [LOOSE, "SB"], [BUFF, "GE"], ["", "GE"],
    // The first effect named decides.
    ["Raises your Pass success rate. Additionally, raises your Shot success rate.", "PA"],
  ];
  for (const [desc, g] of cases) assert.equal(E.skillGroup(desc), g, desc);
});

test("it keeps stats, position ratings, skill groups and link skills, and rescales stats on the wrong scale", () => {
  const d = E.compact(teamFixture());
  assert.equal(d.chars["4"].ap.CF, "S");
  assert.deepEqual(d.chars["4"].sk.map(s => s[2]), ["SH", "SH"]);
  assert.equal(d.ms["901"].u, 1);
  assert.equal(d.ms["902"].u, 2);
  assert.deepEqual([...d.ms["901"].tg], ["3"]);
  assert.equal(d.ms["901"].sks[0][2], "PA");
  assert.equal(d.chars["8"].stFix, 1);
  assert.ok(d.chars["8"].st.reduce((a, b) => a + b, 0) < 5e9);
  assert.equal(d.teams[5][0].name, "Mine");
  assert.equal(d.rev, E.REV);
});

// Skill tests leave the tier and trained stats out and count skills in full (kSkill 1).
const SK_ONLY = { kTier: 0, kStat: 0, kSkill: 1, kLink: 0 };
test("5v5 uses 5 different characters, puts the shooter up front and picks its own shape", () => {
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 5, ...SK_ONLY });
  const ids = r.rows.map(x => x.id);
  assert.equal(ids.filter(Boolean).length, 5);
  assert.equal(new Set(ids.map(id => d.chars[id].n)).size, 5);
  assert.equal(r.rows[0].role, "FW");
  assert.equal(r.rows.find(x => x.id === "4").role, "FW");
  assert.equal(r.rows.find(x => x.id === "2").role, "DF", "the interceptor defends");
  assert.ok(E.SHAPES5.some(s => s.name === r.formation));
  assert.ok(r.rows.some(x => x.role === "DF"));
  // Each player: own skills by group for their role, against the best any card scores.
  for (const x of r.rows) {
    assert.ok(Math.abs(x.skill - relPts(d, x.id, x.role)) < 1e-9);
    assert.equal(x.tierPts, 0);
    assert.ok(Math.abs(x.score - x.tierPts - x.stat - x.skill) < 1e-12);
  }
  assert.ok(Math.abs(r.total - r.tierPts - r.statPts - r.skillPts - r.linkPts - r.capPts) < 1e-9);
  assert.equal(r.saved[0].name, "Mine");
  assert.ok(r.total >= r.saved[0].total);
  // A fixed shape is kept.
  const f = E.team(d, { mode: 5, ...SK_ONLY, formation: "1-1-3" });
  assert.equal(f.formation, "1-1-3");
  assert.equal(f.rows.filter(x => x.role === "FW").length, 3);
});

test("a card's own stats don't change the Online team (you train them)", () => {
  const f = teamFixture();
  const before = E.team(E.compact(f), { mode: 5 });
  f.characters["6"].card.stats = { stamina: 9e8, speed: 9e8, physical: 9e8, technical: 9e8, kickPower: 9e8, intelligence: 9e8 };
  const curve = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [i + 1, i * 10e6]));
  for (const c of Object.values(f.characters)) c.curve = curve;
  const d = E.compact(f);
  // My cards still shows stats at a level.
  assert.equal(E.statsAt(d, "6", 150)[5], d.chars["6"].st[5] + 1490e6);
  assert.ok(E.cardLevel(d, "3").guessed);
  const after = E.team(d, { mode: 5 });
  assert.deepEqual(after.ids, before.ids);
  assert.ok(Math.abs(after.total - before.total) < 1e-12);
});

test("trained stats follow how a character grows and the support cards you own for those stats", () => {
  const f = teamFixture();
  // 4 grows Technical fastest, but nothing you own boosts it; 3 grows Speed a bit slower.
  f.characters["4"].trainingBrackets = growth(10000, 10000, 10000, 40000, 10000, 10000);
  f.characters["3"].trainingBrackets = growth(10000, 25000, 10000, 10000, 10000, 10000);
  const train = { scenario: "SAVE BLUELOCK EX", friendLevel: 100 };
  const mf = d => E.trainedStats(d, "3", "MF", train).v > E.trainedStats(d, "4", "MF", train).v;
  assert.ok(!mf(E.compact(f)), "without Speed support, the faster grower wins");
  // A top Speed support card: now the Speed character ends up with the better MF stats.
  f.supportCards["18"] = support(18, "Fast Card", [ab("Training Speed Boost Up", 400000), ab("Constant Speed Boost Up", 6000000), ab("Ultra Shuttle Run Speed boost", 600000)])[1];
  f.owned["blpwcdb-owned-support-cards"].push(18);
  f.owned["blpwcdb-card-levels"][18] = [100, 0];
  const d = E.compact(f);
  assert.ok(mf(d), "with it, the Speed character trains higher");
  const t = E.trainedStats(d, "3", "MF", train);
  assert.ok(t.sups.includes("18"));
  assert.ok(t.P[1] > t.g[1] && t.sv[1] > t.sv[3], "the squad raises Speed most");
  // The team uses it: 3 plays, as your best character by stats for its role (= 1).
  const r = E.team(d, { mode: 5, train, kTier: 0, kStat: 1, kSkill: 0, kLink: 0, kCap: 0 });
  const row = r.rows.find(x => x.id === "3");
  assert.ok(row && Math.abs(row.fit - 1) < 1e-9 && Math.abs(row.stat - 1) < 1e-9);
});

test("a strong enough link skill pulls its partner into the team, valued at its card's role", () => {
  const d = E.compact(teamFixture());
  const off = E.team(d, { mode: 5, ...SK_ONLY });
  const on = E.team(d, { mode: 5, ...SK_ONLY, kLink: 5 });
  assert.ok(!off.rows.some(x => x.id === "6"));
  assert.ok(on.rows.some(x => x.id === "6") && on.rows.some(x => x.id === "3"));
  assert.equal(on.links[0].id, "901");
  // A Passing link counts its group's weight for the role its card (3) plays.
  const role = on.rows.find(x => x.id === "3").role;
  assert.ok(Math.abs(on.links[0].score - 5 * 0.9 * E.GROUP_W[role][E.GROUPS.indexOf("PA")] / skMax(d)) < 1e-9);
});

test("10v10 picks a formation, prefers rated positions and uses 10v10 links only", () => {
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 10, formation: "4-3-3", kLink: 5 });
  assert.equal(r.formation, "4-3-3");
  assert.equal(r.rows.length, 10);
  assert.ok(r.rows.filter(x => x.id).every(x => x.rank !== "-"), "everyone plays a recommended position");
  assert.ok(r.links.length && r.links.every(l => d.ms[l.id].u === 2));
  for (const x of r.rows) if (x.id) {
    assert.ok(Math.abs(x.tier - E.tier10(x.rank)) < 1e-12, "the tier is the position rating");
    assert.equal(x.stat, 0, "trained stats are off by default");
    assert.ok(Math.abs(x.score - E.TIER_K * x.tier - E.SKILL_K * relPts(d, x.id, x.role)) < 1e-9);
  }
  assert.deepEqual(["S", "A", "B", "C", "-"].map(E.tier10).map(v => +v.toFixed(3)), [1, 0.857, 0.714, 0.429, 0]);
  const best = E.team(d, { mode: 10, formation: "best" });
  assert.ok(E.FORMATIONS.some(f => f.name === best.formation));
});

test("own skills count by what they do and where the player plays", () => {
  const f = teamFixture();
  const base = E.team(E.compact(f), { mode: 5, ...SK_ONLY });
  assert.ok(!base.rows.some(x => x.id === "6"));
  f.characters["6"].signatureSkills = [sk(SHOT, 3, "Big Shot")];
  const d = E.compact(f);
  assert.equal(d.chars["6"].sk[0][0], "Big Shot");
  const r = E.team(d, { mode: 5, ...SK_ONLY });
  const row = r.rows.find(x => x.id === "6");
  assert.ok(row && row.role === "FW", "a big shooter plays up front, whatever its recommended positions");
  assert.ok(Math.abs(row.skill - 1) < 1e-9, "the biggest skills of any card score 1");
  // Skills off: no skill points.
  const none = E.team(d, { mode: 5, kLink: 0, kSkill: 0 });
  assert.equal(none.skillPts, 0);
});

test("locked cards always play, left-out cards never do, and each spot has a backup", () => {
  const d = E.compact(teamFixture());
  const base = E.team(d, { mode: 5, kLink: 0 });
  const benched = base.rows.find(x => x.id === "4").id;
  const r = E.team(d, { mode: 5, kLink: 0, lock: ["6"], out: [benched] });
  assert.ok(r.rows.some(x => x.id === "6"));
  assert.ok(!r.rows.some(x => x.id === benched));
  assert.ok(base.rows.every(x => x.backup && !base.rows.some(y => y.id === x.backup.id) && x.backup.loss >= 0));
  const t = E.team(d, { mode: 10, formation: "4-3-3", lock: ["6"] });
  assert.ok(t.rows.some(x => x.id === "6"));
});

test("each skill group's weight per position can be changed", () => {
  const d = E.compact(teamFixture());
  assert.deepEqual([...E.groupWeights().FW], [...E.GROUP_W.FW]);
  assert.deepEqual([...E.groupWeights({ DF: [1, 2] }).DF], [...E.GROUP_W.DF], "a bad list means the defaults");
  // Make Shooting count most at DF: the shooter (4) defends.
  const r = E.team(d, { mode: 5, ...SK_ONLY, groupW: { DF: [5, 0, 0, 0, 0, 0] } });
  assert.equal(r.rows.find(x => x.id === "4").role, "DF");
  // The training goal keeps its own stat mix per role.
  assert.deepEqual([...E.roleWeights().FW], [...E.ROLE_W.FW]);
  assert.match(E.roleLabel("FW"), /^FW: Kick Power/);
});

test("two 5v5 teams share no card, and no character unless allowed", () => {
  const f = teamFixture();
  const st = (sp, ph, te, kp, iq) => ({ stamina: 400e6, speed: sp, physical: ph, technical: te, kickPower: kp, intelligence: iq });
  const add = (id, name, stats, apt, own) => { f.characters[id] = { card: { id, name, cardTitle: `[${name} test]`, stats }, characterName: name, maxLevel: 150, trainingBrackets: [], rawAbilities: {}, scenarioAbilities: [], positionAptitude: apt, matchSkills: [], signatureSkills: own }; };
  add(9, "Kicker G", st(300e6, 300e6, 300e6, 800e6, 300e6), [{ position: "CF", rank: "A" }], [sk(SHOT, 0.8)]);
  add(10, "Wall H", st(600e6, 600e6, 600e6, 200e6, 300e6), [{ position: "CB", rank: "A" }], [sk(BLOCK, 0.7)]);
  add(11, "Runner I", st(700e6, 300e6, 500e6, 300e6, 300e6), [{ position: "LMF", rank: "A" }], [sk(PASS, 0.6)]);
  add(12, "Partner E", st(400e6, 400e6, 400e6, 600e6, 300e6), [{ position: "RWG", rank: "A" }], [sk(SHOT, 0.7)]);
  f.owned["blpwcdb-owned-cards"] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const d = E.compact(f);
  const persons = t => t.rows.map(x => d.chars[x.id].n);
  const r = E.team(d, { mode: 5, teams: 2, kLink: 0 });
  assert.equal(r.rows.length, 5);
  assert.equal(r.second.rows.length, 5);
  const a = r.rows.map(x => x.id), b = r.second.rows.map(x => x.id);
  assert.ok(!a.some(id => b.includes(id)), "no card in both");
  assert.ok(!persons(r).some(n => persons(r.second).includes(n)), "no character in both");
  assert.ok(r.total >= r.second.total);
  assert.ok(Math.abs(r.combined - r.total - r.second.total) < 1e-9);
  // Allowing the same character can only help, and a locked card plays in one of the teams.
  const same = E.team(d, { mode: 5, teams: 2, sameChar: true, kLink: 0 });
  assert.ok(same.combined >= r.combined - 1e-9);
  const lockedId = d.owned.chars.find(id => !a.includes(id) && !b.includes(id)) || "6";
  const l = E.team(d, { mode: 5, teams: 2, kLink: 0, lock: [lockedId] });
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

test("the captain is the best ball carrier with attacking skills who isn't a DF, goes first, and can be picked", () => {
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 5, kLink: 0 });
  const cap = r.rows.filter(x => x.captain);
  assert.equal(cap.length, 1);
  assert.equal(r.rows[0].captain, true, "captain is listed first (leftmost)");
  assert.notEqual(cap[0].role, "DF");
  assert.equal(r.captain, cap[0].id);
  // Attacking skills decide (against your best attacker = 1); trained stats are off, so ball carrying adds nothing.
  for (const x of r.rows) if (x.role !== "DF") assert.ok(cap[0].att >= x.att - 1e-12);
  assert.ok(Math.abs(r.capPts - E.CAP_K * cap[0].att) < 1e-9);
  assert.equal(cap[0].carry, 0);
  assert.equal(E.team(d, { mode: 5, ...SK_ONLY }).captain, "4");
  // With trained stats on, ball carrying (half Speed/Physical/Technical, half Kick Power) adds × the stat weight.
  const ws = E.team(d, { mode: 5, kLink: 0, kStat: 1 });
  const wc = ws.rows.find(x => x.captain);
  assert.ok(wc.carry > 0 && wc.carry <= 1);
  for (const x of ws.rows) if (x.role !== "DF") assert.ok(wc.att + wc.carry >= x.att + x.carry - 1e-12);
  assert.ok(Math.abs(ws.capPts - E.CAP_K * (wc.att + wc.carry)) < 1e-9);
  // Picking a captain yourself.
  const other = r.rows.find(x => !x.captain).id;
  const p = E.team(d, { mode: 5, kLink: 0, captain: other, lock: [other] });
  assert.equal(p.captain, other);
  assert.equal(p.rows[0].id, other);
  // A picked captain who isn't in the best team is put in it, without locking.
  const bench = d.owned.chars.find(id => !r.ids.includes(id));
  assert.ok(bench, "fixture has a card left out of the best team");
  const q = E.team(d, { mode: 5, kLink: 0, captain: bench });
  assert.ok(q.ids.includes(bench));
  assert.equal(q.captain, bench);
  // Without captain points the captain still shows but adds nothing.
  assert.equal(E.team(d, { mode: 5, kCap: 0 }).capPts, 0);
  // 10v10 has a captain too, and a saved team's first card is its captain.
  const t = E.team(d, { mode: 10, formation: "4-3-3" });
  assert.equal(t.rows.filter(x => x.captain).length, 1);
  assert.notEqual(t.rows.find(x => x.captain).role, "DF");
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

test("Top growth first chases the fastest-growing stat, then the next, and the rest a little", () => {
  // Growth 3.6 / 2.4 / 1.2: weights on growth so that what it chases is 1, 0.5 and 0.1.
  const g = [1.2, 3.6, 1.2, 1.2, 1.2, 2.4];
  const rel = E.focusWeights(g).map((w, i) => w * g[i]);
  assert.deepEqual(rel.map(v => +v.toFixed(9)), [E.FOCUS_REST, 1, E.FOCUS_REST, E.FOCUS_REST, E.FOCUS_REST, E.FOCUS_2ND]);
  // Even growth: everything counts the same.
  assert.deepEqual([...E.focusWeights([1, 1, 1, 1, 1, 1])], [1, 1, 1, 1, 1, 1]);
  // In a build: the character's top growth stat is chased at 100, and a card for it beats an equal card for another stat.
  const d = E.compact(fixture());
  const id = d.owned.chars[0];
  const gr = E.growth(d.chars[id], E.cardLevel(d, id).level);
  const r = E.build(d, { mainId: id, goal: "growth" });
  const top = gr.indexOf(Math.max(...gr));
  assert.equal(r.ctx.rel[top], 1);
  const second = [...new Set(gr)].sort((a, b) => b - a)[1];
  if (second !== undefined) r.ctx.rel.forEach((v, i) => { if (gr[i] < gr[top]) assert.ok(Math.abs(v - (gr[i] === second ? E.FOCUS_2ND : E.FOCUS_REST)) < 1e-9); });
});

test("goals turn into stat weights: total, a role's mix (main stat doubled), or your own", () => {
  assert.deepEqual([...E.goalWeights("total")], [1, 1, 1, 1, 1, 1]);
  // (Stamina and Intelligence count a little in every role.)
  assert.deepEqual([...E.goalWeights("position", "FW")], [1.1, 1.25, 1.25, 1.25, 1.1, 2]);
  assert.deepEqual([...E.goalWeights("position", "MF")], [1.2, 2, 1.5, 2, 1.5, 1.5]);
  assert.deepEqual([...E.goalWeights("position", "DF")], [1.2, 2, 2, 2, 1.5, 1]);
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

test("a card's unique ability counts through its breakdown", () => {
  const unique = { name: "made up title", value: 0, isComposite: true, breakdown: [
    { name: "Training Bonus", value: 2000 }, { name: "Dribbling Training Limit Break: Level 3", value: 10000 }, { name: "Practice Match Bonus", value: 2000 }] };
  const a = E.abilities({ 1: [ab("Training Bonus", 1000)], 80: [ab("Training Bonus", 1000), unique] });
  const tb = a.ab.find(x => x[0] === "TB");
  assert.deepEqual([...tb[2]], [1000, 3000], "the unique ability's Training Bonus adds to the card's own");
  const lb = a.ab.find(x => x[0] === "LB");
  assert.deepEqual([...lb[2]], [0, 3]);
  assert.equal(lb[3], 1, "a drill's Limit Break stays tied to its drill");
  assert.equal(a.ab.length, 2, "parts it doesn't use are left out");
});

test("Special Events: scenario, players, odds and rewards come from the description", () => {
  const br = l => l.join("<br>");
  const [any, w] = E.eventsOf(br(["(5) Special Event \"PLAIN ONE\"", "\"PLAN: FLOW and Challenge W\"", "Occurs up to 1 time", "Obtain \"10,000\" FLOW Points",
    "", "(6) Special Event \"SURE ONE\"", "\"PLAN: FLOW and Challenge W\"", "\"PLAN: FLOW and Challenge\"", "Guaranteed to occur late in Training", "Occurs up to 1 time", "Obtain \"20,000\" FLOW Points"]));
  assert.deepEqual([...any.md], ["PLAN: FLOW and Challenge W"]);
  assert.equal(any.pts, 10000 * E.EVENT_K); assert.equal(any.g, 0);
  assert.equal(w.pts, 20000); assert.equal(w.g, 1); assert.equal(w.md.length, 2);
  // Conditions: a card title, "either", "any of the following", and a later condition that only adds a skill.
  const [t] = E.eventsOf(br(["(2) Special Event \"PAIR\"", "[Added to formation simultaneously: [Some Title] Partner E]", "[Added to formation simultaneously: Brain A]",
    "\"PLAN: FLOW and Challenge\"", "Occurs up to 1 time", "Obtain \"1,500\" FLOW Points", "[Include either as Training Player: Speedy B]", "Obtain \"9,999\" FLOW Points"]));
  assert.deepEqual(JSON.parse(JSON.stringify(t.req)), [["[Some Title] Partner E"], ["Brain A"]]);
  assert.equal(t.pts, 1500 * E.EVENT_K, "rewards after a second condition aren't counted");
  const [g] = E.eventsOf(br(["(2) Special Event \"GROUP\"", "[In Team at the same time: Any of the following Players]", "[Brain A, Speedy B, or Partner E]", "\"PLAN: FLOW and Challenge W\"", "Occurs up to 1 time", "Obtain \"5,000,\" \"10,000,\" or \"15,000\" FLOW Points"]));
  assert.deepEqual(JSON.parse(JSON.stringify(g.req)), [["Brain A", "Speedy B", "Partner E"]]);
  assert.equal(g.pts, 10000 * E.EVENT_K, "one of several amounts counts their average");
  // Several times, in parts, stats, and FLOW points by level.
  const [k] = E.eventsOf(br(["(2) Special Event \"THRICE\"", "\"PLAN: FLOW and Challenge W\"", "Occurs up to 3 times", "[1st Time]", "Guaranteed to occur early in Training", "Obtain \"3,000\" FLOW Points",
    "[2nd Time]", "Kick Power increases by \"10.00G\"", "[3rd Time]", "Obtain \"7,000\" FLOW Points"]));
  assert.equal(k.pts, 3000 + 7000 * E.EVENT_K);
  assert.equal(k.st[5], 10e9 * E.EVENT_K);
  const [r] = E.eventsOf(br(["(2) Special Event \"REPEAT\"", "\"PLAN: FLOW and Challenge W\"", "Occurs up to 5 times", "Obtain \"10,000\" FLOW Points"]));
  assert.equal(r.pts, 5 * 10000 * E.EVENT_K);
  const [lv] = E.eventsOf(br(["2) Special Event \"BY LEVEL\"", "\"PLAN: FLOW and Challenge W\"", "Guaranteed to occur early in Training", "Occurs up to 1 time", "Obtain FLOW Points based on Training Level", "Obtain \"2,000\" FLOW Points for every Lv.10, up to \"30,000\""]));
  assert.deepEqual([...lv.pl], [2000, 30000]);
  const [ch] = E.eventsOf(br(["2) Special Event \"CHAIN [Made Up]\"", "\"PLAN: FLOW and Challenge W\"", "Occurs up to 1 time", "The following effects are applied based on the number of players/cards in the formation with a Special Event of the same name:",
    "[Formation Count: 1]", "Intelligence increases by \"10 billion\"", "Obtain \"3,000\" FLOW Points", "[Formation Count: 2]", "Obtain \"9,000\" FLOW Points"]));
  assert.equal(ch.pts, 3000 * E.EVENT_K); assert.equal(ch.st[4], 10e9 * E.EVENT_K);
  // An Ex card's guaranteed event with an Inspiration for one training that grows with the card's level.
  const [x] = E.eventsOf(br(["1) Support Event \"EX #1-3\"", "- All stats increases by \"1 billion\"", "", "4) Special Event \"EX [Made Up]\"", "\"PLAN: FLOW and Challenge\"", "- Guaranteed to occur in the early stages of training",
    "- Obtain \"5,000\" FLOW Points", "- Inspiration obtained", "　\"Dribbling Training Stats boost 100%\"", "[Training Level: Lv.65]", "- Inspiration changes", "　\"Dribbling Training Stats boost 200%\""]));
  assert.equal(x.pts, 5000); assert.equal(x.dr, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(x.ins)), [[0, 100], [65, 200]]);
  assert.equal(x.st, undefined, "a Support Event's stats aren't read as the Special Event's");
});

// Cards with Special Events, for the squad tests below.
function eventFixture() {
  const raw = fixture();
  const ev = (name, mode, extra) => ["(2) Special Event \"" + name + "\"", ...(mode ? ["\"" + mode + "\""] : []), "Occurs up to 1 time", ...extra].join("<br>");
  Object.assign(raw.supportCards, Object.fromEntries([
    support(31, "Event One", [ab("Training Intelligence Boost Up", 80000)], { description: ev("SHARED", "PLAN: FLOW and Challenge W", ["Obtain \"50,000\" FLOW Points"]) }),
    support(32, "Event Two", [ab("Training Intelligence Boost Up", 80000)], { description: ev("SHARED", "PLAN: FLOW and Challenge W", ["Obtain \"50,000\" FLOW Points"]) }),
    support(33, "Ex Event", [ab("Lecture Rate Up", 4000)], { x: true, description: ["4) Special Event \"EX [Made Up]\"", "\"PLAN: FLOW and Challenge\"", "Guaranteed to occur early in Training", "Obtain \"5,000\" FLOW Points",
      "Inspiration obtained \"Mental Imagery Training Stats boost 600%\""].join("<br>") }),
  ]));
  raw.owned["blpwcdb-owned-support-cards"].push(31, 32, 33);
  return raw;
}

test("Special Events count only in their scenario, once per name, and the Ex card is picked with them", () => {
  const d = E.compact(eventFixture());
  const w = E.build(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge W", friendLevel: 100, drill: "Mental Imagery Training" });
  const shared = w.synergy.filter(s => s.nm === "SHARED");
  assert.equal(shared.length, 1, "two cards with the same event count it once");
  assert.ok(!w.synergy.some(s => s.nm === "EX [Made Up]"), "the Ex event names the other scenario");
  assert.equal(w.extra.id, "17", "without its event, the other Ex card is better on its own");
  // In PLAN: FLOW and Challenge the Ex card's guaranteed event (FLOW points and a 600% Mental Imagery Training boost) counts in full.
  const p = E.build(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge", friendLevel: 100, drill: "Mental Imagery Training" });
  assert.equal(p.extra.id, "33");
  const xe = p.synergy.find(s => s.nm === "EX [Made Up]");
  assert.ok(xe && xe.g === 1 && xe.pct === 600 && xe.pts === 5000);
  assert.equal(p.extraElsewhere.length, 0);
  assert.ok(!p.synergy.some(s => s.nm === "SHARED"), "the shared event happens only in W");
  // Its Inspiration only helps on its own training.
  const ctxI = E.context(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge", drill: "Mental Imagery Training" });
  const ctxS = E.context(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge", drill: "Ultra Shuttle Run" });
  const ins = d.sups["33"].ev[0];
  assert.ok(E.build(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge", friendLevel: 100, drill: "Ultra Shuttle Run" }).synergy.find(s => s.nm === "EX [Made Up]").score
    < xe.score, "the boost doesn't count on another training");
  assert.ok(ins && ctxI && ctxS);
  // When the Ex card is picked in W, the page can say why its event isn't counted.
  const d2 = E.edit(d, "sups", "17", { own: false });
  const w2 = E.build(d2, { mainId: "1", scenario: "PLAN: FLOW and Challenge W", friendLevel: 100 });
  assert.equal(w2.extra.id, "33");
  assert.deepEqual(JSON.parse(JSON.stringify(w2.extraElsewhere)), [{ nm: "EX [Made Up]", md: ["PLAN: FLOW and Challenge"] }]);
});

test("advisor events count by the advisor's level, with the best choice, at half", () => {
  const raw = advisorFixture();
  const tier = (minLevel, rewards) => ({ minLevel, rewards: rewards.map(([stats, flowPoints = 0]) => ({ stats, flowPoints })) });
  raw.advisors["23"].chapters = [
    { chapterLabel: "1-1", tiers: [tier(0, [[{ Intelligence: 1e9 }]]), tier(100, [[{ Intelligence: 2e9 }, 1000]])] },
    { chapterLabel: null, tiers: [tier(0, [[{ Speed: 80 }], [{ Intelligence: 80 }]])] },
  ];
  const d = E.merge(E.merge(null, fixture()), raw);
  assert.ok(Object.values(d.adv).every(a => Array.isArray(a.ch)), "every advisor carries its events");
  const c = E.context(d, { mainId: "1", scenario: "PLAN: FLOW and Challenge W" });
  const at = L => E.score(d.adv["23"], L, c, false).parts.find(p => p.kind === "EV");
  assert.equal(at(50).stv[4], (1e9 + 80) * E.EVENT_K, "the base tier, and the Intelligence choice for an Intelligence character");
  assert.equal(at(100).stv[4], (2e9 + 80) * E.EVENT_K);
  assert.equal(at(100).fl, 1000 * E.EVENT_K);
  const save = E.context(d, { mainId: "1", scenario: "SAVE BLUELOCK EX" });
  assert.equal(E.score(d.adv["23"], 100, save, false).parts.find(p => p.kind === "EV").fl, 0, "FLOW points count only in PLAN: FLOW");
  assert.match(E.describe(at(100)), /Intelligence \+1 billion/);
});

test("what you own exports and loads back, changes included", () => {
  let d = E.merge(E.merge(null, fixture()), advisorFixture());
  d = E.edit(d, "sups", "16", { own: false });
  d = E.edit(d, "chars", "3", { level: 77 });
  const out = JSON.parse(JSON.stringify(E.ownedExport(d, "2026-12-18T00:00:00Z")));
  assert.equal(out.kind, "owned");
  assert.ok(!out.owned["blpwcdb-owned-support-cards"].includes(16));
  assert.deepEqual(out.owned["blpwcdb-card-levels"]["3"], [77, 0]);
  assert.deepEqual(out.owned["blpwcdb-owned-advisors"], [21, 22, 23]);
  assert.equal(out.cards.characters.find(c => c.id === 3).level, 77);
  // Load it into a fresh copy of the cards: what you own and your levels come back.
  const fresh = E.merge(E.merge(null, fixture()), advisorFixture());
  const back = E.merge(fresh, out);
  assert.deepEqual([...back.owned.sups], [...d.owned.sups]);
  assert.deepEqual([...back.owned.chars], [...d.owned.chars]);
  assert.equal(back.levels["3"], 77);
  assert.ok(back.edited, "a later cards file keeps these");
  assert.throws(() => E.merge(null, out), /cards file first/);
});

test("a Scenario Boost counts only in the scenario it names: PLAN: FLOW and Challenge W has none", () => {
  const raw = fixture();
  raw.characters["2"].scenarioAbilities = [{ mode: "PLAN: FLOW and Challenge", abilities: [ab("Special Training Rate Up", 50000)] }];
  const d = E.compact(raw);
  const str = mode => E.score(d.chars["2"], 100, E.context(d, { mainId: "1", scenario: mode }), true).parts.filter(p => p.kind === "STR").length;
  assert.equal(str("PLAN: FLOW and Challenge"), 1);
  assert.equal(str("PLAN: FLOW and Challenge W"), 0);
  assert.equal(str("SAVE BLUELOCK EX"), 0);
});

test("FLOW points in PLAN: FLOW and Challenge W have their own weight", () => {
  const d = E.compact(fixture());
  const flow = (mode, k) => E.score(d.sups["15"], 100, E.context(d, { mainId: "1", scenario: mode, k }), false).parts.filter(p => p.kind === "FF").reduce((a, p) => a + p.p, 0);
  assert.ok(E.DEFAULT_K.FLOWW > E.DEFAULT_K.FLOW);
  const w = flow("PLAN: FLOW and Challenge W", {});
  assert.ok(w > 0);
  assert.ok(Math.abs(w / flow("PLAN: FLOW and Challenge", {}) - E.DEFAULT_K.FLOWW / E.DEFAULT_K.FLOW) < 1e-9);
  assert.equal(flow("PLAN: FLOW and Challenge W", { FLOW: 3 }), w, "the regular FLOW weight doesn't change W");
  assert.equal(flow("PLAN: FLOW and Challenge W", { FLOWW: 0 }), 0);
  assert.equal(flow("PLAN: FLOW and Challenge", { FLOWW: 0 }), flow("PLAN: FLOW and Challenge", {}));
});

test("Card Union cards count once per Card Union: none outside PLAN: FLOW, twice in W", () => {
  const raw = fixture();
  raw.characters["2"].linkedTrainingCards = [{ id: 1, name: "U", description: 'Increases Intelligence, Technical, and Stamina. Obtain "250%" of the Stats from regular Training Cards. This only occurs during a "Card Union," but it is guaranteed to trigger within a "Card Union."', grade: 4, unlockLevel: 0, groupId: 0, displayOrder: 0 }];
  const d = E.compact(raw);
  assert.equal(E.unionsIn("PLAN: FLOW and Challenge W"), 2);
  assert.equal(E.unionsIn("PLAN: FLOW and Challenge"), 1);
  assert.equal(E.unionsIn("SAVE BLUELOCK EX"), 0);
  const tc = mode => E.score(d.chars["2"], 100, E.context(d, { mainId: "1", scenario: mode }), true).parts.filter(p => p.kind === "TC").reduce((a, p) => a + p.p, 0);
  assert.equal(tc("SAVE BLUELOCK EX"), 0);
  assert.ok(tc("PLAN: FLOW and Challenge") > 0);
  assert.ok(Math.abs(tc("PLAN: FLOW and Challenge W") - 2 * tc("PLAN: FLOW and Challenge")) < 1e-9);
  // It isn't on the list of cards to click where it never shows up.
  const o = { mainId: "1", friendLevel: 100, noFriend: true };
  assert.ok(!E.build(d, { ...o, scenario: "SAVE BLUELOCK EX" }).tcPlan.some(t => t.id === "2"));
});

test("extra turns stop counting past the game's cap of 10", () => {
  const raw = fixture();
  const ext = (n, st = "Stamina") => [{ id: 1, name: "X", description: `Increases ${st}, Speed, and Physical. Obtain "100%" of the Stats from regular Training Cards. Guaranteed to obtain a ${n}-turn Turn Extension.`, grade: 4, unlockLevel: 0, groupId: 0, displayOrder: 0 }];
  for (const id of ["2", "3", "4", "5"]) raw.characters[id].linkedTrainingCards = ext(5);
  raw.characters["6"].linkedTrainingCards = ext(7);
  raw.supportCards["16"].trainingCards = ext(7);
  const d = E.compact(raw);
  const o = { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100, noFriend: true };
  const r = E.build(d, o);
  assert.equal(E.TURN_CAP, 10);
  assert.equal(r.turnRoom, 10);
  assert.ok(r.ext > 10);
  const c = E.context(d, o);
  const perTurn = c.k.TC * E.TURN_K * c.turn / d.norm.TC;
  const cut = (e, room = 10) => perTurn * Math.max(0, e - room);
  const sum = [...r.players, ...r.sups, r.extra, r.advisor].filter(Boolean).reduce((a, x) => a + x.score, 0);
  assert.ok(Math.abs(r.total - (sum - cut(r.ext))) < 1e-9, "the total drops by the extra turns past 10");
  // No other set of support players does better with the cap.
  const others = r.players.reduce((a, p) => a + p.score, 0), otherExt = r.ext - r.players.reduce((a, p) => a + p.ext, 0);
  const pool = d.owned.chars.filter(id => id !== "1").map(id => ({ id, s: E.score(d.chars[id], d.levels[id] || 50, c, true) }))
    .map(x => ({ ...x, n: d.chars[x.id].n, e: x.s.parts.reduce((a, p) => a + (p.ext || 0), 0) }));
  let bestAlt = -Infinity;
  const rec = (i, pick) => {
    if (pick.length === 4) { const v = pick.reduce((a, x) => a + x.s.total, 0) - cut(otherExt + pick.reduce((a, x) => a + x.e, 0)); if (v > bestAlt) bestAlt = v; return; }
    for (let j = i; j < pool.length; j++) if (!pick.some(x => x.n === pool[j].n)) rec(j + 1, [...pick, pool[j]]);
  };
  rec(0, []);
  assert.ok(others - cut(r.ext) >= bestAlt - 1e-9);
  // An extra turn is worth part of a normal turn: one regular card on every stat the training raises (the game's Help).
  const mi = E.context(d, { ...o, drill: "Mental Imagery Training" });
  assert.deepEqual([...E.DRILLS[3].menu].sort(), [0, 3, 4]);
  assert.ok(Math.abs(mi.turn - (mi.rel[4] + mi.rel[3] + mi.rel[0])) < 1e-12);
  assert.ok(Math.abs(c.turn - Math.max(...E.DRILLS.map(x => x.menu.reduce((a, i) => a + c.rel[i], 0)))) < 1e-12, "mixing: the best training's turn");
  // A Lv 100 character you train brings its own cards' extra turns, leaving less room.
  raw.characters["1"].linkedTrainingCards = ext(3);
  const d2 = E.compact(raw);
  assert.equal(E.build(d2, o).turnRoom, 7);
  assert.equal(E.build(d2, { ...o, mainLevel: 99 }).turnRoom, 10);
  // Past the cap, a card's extra turns count less on the list of cards to click.
  const t = r.tcPlan.find(x => x.tn === 7);
  if (t) assert.ok(t.v < 1 * t.st.reduce((a, s) => a + c.rel[s], 0) + E.TURN_K * 7 * c.turn - 1e-9);
});

test("fewer support card slots pick fewer support cards", () => {
  const d = E.compact(fixture());
  const o = { mainId: "1", scenario: "SAVE BLUELOCK EX", friendLevel: 100 };
  assert.equal(E.build(d, o).sups.length, 4);
  const two = E.build(d, { ...o, supSlots: 2 });
  assert.equal(two.sups.length, 2);
  assert.equal(two.supSlots, 2);
  assert.ok(two.total < E.build(d, o).total);
  assert.equal(E.build(d, { ...o, supSlots: 9 }).sups.length, 4);
});

test("5v5 needs an MF and uses no position ratings, only a recommended role; 10v10 uses ratings", () => {
  assert.equal(E.SHAPES5.length, 6);
  assert.ok(E.SHAPES5.every(s => s.n[0] >= 1 && s.n[1] >= 1 && s.n[2] >= 1));
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 5, kLink: 0 });
  assert.ok(r.rows.some(x => x.role === "MF"));
  for (const x of r.rows) { assert.equal(x.rank, ""); assert.equal(x.stat, 0); }
  // A shape saved before every team needed an MF counts as "best".
  const old = E.team(d, { mode: 5, kLink: 0, formation: "2-0-3" });
  assert.ok(E.SHAPES5.some(s => s.name === old.formation));
  // With ratings left out of 5v5, every rating C scores the same.
  const raw = teamFixture();
  for (const c of Object.values(raw.characters)) c.positionAptitude = (c.positionAptitude || []).map(a => ({ ...a, rank: "C" }));
  const c5 = E.compact(raw);
  const r0 = E.team(d, { mode: 5, kLink: 0, rate5: false });
  assert.ok(Math.abs(E.team(c5, { mode: 5, kLink: 0, rate5: false }).total - r0.total) < 1e-9);
  // By default the 5v5 tier is × each card's best rating (on the 10v10 scale), so all-C cards score less.
  for (const x of r.rows) { assert.equal(x.best, E.bestRank(d.chars[x.id])); }
  assert.ok(E.team(c5, { mode: 5, kLink: 0 }).total < r.total);
  assert.equal(E.bestRank({ ap: { CF: "A", OMF: "S" } }), "S");
  assert.equal(E.bestRank({ ap: {} }), "");
  assert.deepEqual([...E.tier5({ ap: { OMF: "S", CF: "A" } }, "77", { 77: "FW" }, true)], [1, E.TIER5_OTHER, 0]);
  const a = E.tier5({ ap: { CF: "A" } }, "77", { 77: "FW" }, true);
  assert.ok(Math.abs(a[0] - E.tier10("A")) < 1e-12 && a[1] === 0);
  assert.ok(E.team(c5, { mode: 10, kLink: 0 }).total < E.team(d, { mode: 10, kLink: 0 }).total, "but they do in 10v10");
  // A card with no positions listed counts as rated everywhere; with the tier weight at 0 positions don't count.
  assert.deepEqual([...E.naturalRoles({ ap: {} })], [true, true, true]);
  assert.deepEqual([...E.naturalRoles({ ap: { OMF: "A", RMF: "A" } })], [false, true, false]);
  const flat = E.team(d, { mode: 5, kLink: 0, kTier: 0 });
  assert.ok(flat.rows.every(x => x.tierPts === 0));
});

test("the 5v5 tier is the position Game8's chart lists the card in, and you can change it", () => {
  // The chart's picks are always one of the card's rated positions; cards not on it are "-".
  assert.ok(Object.values(E.G8_5V5).every(v => ["FW", "MF", "DF", "-"].includes(v)));
  const c = { ap: { OMF: "S", CF: "A" } };
  // A card the chart doesn't cover counts every rated position in full.
  assert.deepEqual([...E.tier5(c, "77", {})], [1, 1, 0]);
  // Your own pick: that position is the top tier, another rated one counts less, an unrated one nothing.
  assert.deepEqual([...E.tier5(c, "77", { 77: "FW" })], [1, E.TIER5_OTHER, 0]);
  assert.deepEqual([...E.tier5(c, "77", { 77: "-" })], [E.TIER5_OTHER, E.TIER5_OTHER, 0]);
  assert.equal(E.pick5("77", { 77: "bad" }), "", "a bad value means the chart's");
  const [id, pos] = Object.entries(E.G8_5V5).find(([, v]) => v === "FW");
  assert.equal(E.pick5(id, {}), "FW");
  assert.equal(E.pick5(id, { [id]: "DF" }), "DF");
  // In the team: picking card 4 (a shooter rated CF/RWG) as DF on the chart moves it back, and the tier shows why.
  const d = E.compact(teamFixture());
  const base = E.team(d, { mode: 5, kLink: 0, rate5: false });
  assert.ok(base.rows.every(x => x.tier === 1), "with nothing set, everyone plays a rated position");
  const mine = { 1: "DF", 2: "DF", 3: "MF", 4: "FW", 5: "MF", 6: "DF", 7: "MF", 8: "FW" };
  const r = E.team(d, { mode: 5, kLink: 0, pick5: mine, rate5: false });
  for (const x of r.rows) { assert.equal(x.pick, mine[x.id]); assert.equal(x.role, x.pick, "everyone plays their Game8 position"); assert.equal(x.tierPts, E.TIER_K); }
  // Your setting wins, even for a position the card isn't rated for: the shooter set to MF plays MF at the top tier,
  // and at FW (rated, but not its Game8 position) it would count less.
  const moved = E.team(d, { mode: 5, kLink: 0, pick5: { ...mine, 4: "MF" }, rate5: false });
  const row = moved.rows.find(x => x.id === "4");
  assert.ok(row && row.role === "MF" && row.tier === 1);
  assert.deepEqual([...E.tier5(d.chars["4"], "4", { 4: "MF" })], [E.TIER5_OTHER, 1, 0]);
});
