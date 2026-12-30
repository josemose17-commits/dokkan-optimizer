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

const chara = (id, name) => [String(id), { card: { id, name, cardTitle: `[${name} test]` }, characterName: name, maxLevel: 150 }];
const support = (id, name, x) => [String(id), { card: { id, name, rarity: "UR", isExtraSupport: !!x }, maxLevel: 150 }];

function fixture() {
  return {
    source: "test", scraped: "2026-12-12T00:00:00Z",
    characters: Object.fromEntries([
      chara(1, "Main Guy"), chara(2, "Brain A"), chara(3, "Speedy B"), chara(4, "Lecturer C"),
      chara(5, "Brain D"), chara(6, "Partner E"), chara(7, "Brain A"), chara(8, "Star F"),
    ]),
    supportCards: Object.fromEntries([
      support(11, "Int Card"), support(12, "Speed Card"), support(13, "Bonus Card"), support(14, "Kick Card"),
      support(15, "Flow Card"), support(16, "Weak Card"), support(17, "Ex Card", true),
    ]),
    owned: {
      "blpwcdb-owned-cards": [1, 2, 3, 4, 5, 6, 7, 99],
      "blpwcdb-owned-support-cards": [11, 12, 13, 14, 15, 16, 17],
      "blpwcdb-card-levels": { 1: [100, 0], 2: [1, 0], 7: [100, 0], 11: [100, 0] },
    },
  };
}

test("it turns the export into compact data with owned cards and levels", () => {
  const d = E.compact(fixture());
  assert.equal(Object.keys(d.chars).length, 8);
  assert.deepEqual([...d.owned.sups], ["11", "12", "13", "14", "15", "16", "17"]);
  assert.equal(d.owned.unknownChars, 1);
  assert.equal(d.levels["11"], 100);
  assert.equal(d.rev, E.REV);
  assert.equal(d.chars["8"].n, "Star F");
  assert.equal(d.sups["17"].x, true, "support cards keep their names for the export of what you own");
  assert.throws(() => E.compact({ hello: 1 }));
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
  ["Stamina", "Physical", "Speed", "Kick Power", "Technical", "Physical", "Intelligence", "Technical"].forEach((t, i) => { f.characters[i + 1].elementName = t; });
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

// Skill tests give every card the same rating everywhere, so only the points decide: skills in full (kSkill 1), nothing else.
const SK_ONLY = { kPos: 0, kSkill: 1, kLink: 0 };
// (5v5 tiers: none of the made-up cards is on the list, so they're all equal unless a test sets them.)
const even = f => { for (const c of Object.values(f.characters)) c.positionAptitude = Object.keys(E.POS_ROLE).map(position => ({ position, rank: "A" })); return f; };
test("5v5 uses 5 different characters, puts the shooter up front and picks its own shape", () => {
  const d = E.compact(even(teamFixture()));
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
    assert.equal(x.posPts, 0);
    assert.ok(Math.abs(x.score - x.posPts - x.skill) < 1e-12);
  }
  assert.ok(Math.abs(r.total - r.posPts - r.skillPts - r.linkPts - r.capPts) < 1e-9);
  assert.equal(r.saved[0].name, "Mine");
  assert.ok(r.key >= r.saved[0].key);
  // A fixed shape is kept.
  const f = E.team(d, { mode: 5, ...SK_ONLY, formation: "1-1-3" });
  assert.equal(f.formation, "1-1-3");
  assert.equal(f.rows.filter(x => x.role === "FW").length, 3);
});

test("a card's own stats don't change the teams (you train them)", () => {
  const f = teamFixture();
  const before = E.team(E.compact(f), { mode: 5 });
  f.characters["6"].card.stats = { stamina: 9e8, speed: 9e8, physical: 9e8, technical: 9e8, kickPower: 9e8, intelligence: 9e8 };
  const curve = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [i + 1, i * 10e6]));
  for (const c of Object.values(f.characters)) c.curve = curve;
  const d = E.compact(f);
  // My cards still shows stats at a level.
  assert.equal(E.statsAt(d, "6", 150)[5], d.chars["6"].st[5] + 1490e6);
  const after = E.team(d, { mode: 5 });
  assert.deepEqual(after.ids, before.ids);
  assert.ok(Math.abs(after.total - before.total) < 1e-12);
});

test("a strong enough link skill pulls its partner into the team, valued at its card's role", () => {
  const d = E.compact(even(teamFixture()));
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
    assert.equal(x.rank, d.chars[x.id].ap[x.pos]);
    assert.equal(x.rating, E.rating(x.rank));
    assert.equal(x.posPts, 0, "Game8's 5v5 position doesn't count in 10v10");
    assert.ok(Math.abs(x.score - E.SKILL_K * relPts(d, x.id, x.role)) < 1e-9);
  }
  assert.deepEqual(["S", "A", "B", "C", "-", undefined].map(E.rating), [7, 6, 5, 3, 0, 0]);
  const best = E.team(d, { mode: 10, formation: "best" });
  assert.ok(E.FORMATIONS.some(f => f.name === best.formation));
});

test("own skills count by what they do and where the player plays", () => {
  const f = teamFixture();
  const base = E.team(E.compact(even(f)), { mode: 5, ...SK_ONLY });
  assert.ok(!base.rows.some(x => x.id === "6"));
  f.characters["6"].signatureSkills = [sk(SHOT, 3, "Big Shot")];
  const d = E.compact(even(f));
  assert.equal(d.chars["6"].sk[0][0], "Big Shot");
  const r = E.team(d, { mode: 5, ...SK_ONLY });
  const row = r.rows.find(x => x.id === "6");
  assert.ok(row && row.role === "FW", "a big shooter plays up front");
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
  assert.ok(base.rows.every(x => x.backup && !base.rows.some(y => y.id === x.backup.id) && (x.backup.rating > 0 || (x.backup.rating === 0 && x.backup.loss >= -1e-9))));
  const t = E.team(d, { mode: 10, formation: "4-3-3", lock: ["6"] });
  assert.ok(t.rows.some(x => x.id === "6"));
});

test("each skill group's weight per position can be changed", () => {
  const d = E.compact(even(teamFixture()));
  assert.deepEqual([...E.groupWeights().FW], [...E.GROUP_W.FW]);
  assert.deepEqual([...E.groupWeights({ DF: [1, 2] }).DF], [...E.GROUP_W.DF], "a bad list means the defaults");
  // Make Shooting count most at DF: the shooter (4) defends.
  const r = E.team(d, { mode: 5, ...SK_ONLY, groupW: { DF: [5, 0, 0, 0, 0, 0] } });
  assert.equal(r.rows.find(x => x.id === "4").role, "DF");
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
  assert.ok(r.key >= r.second.key);
  assert.equal(r.combinedRating, r.rating + r.second.rating);
  assert.ok(Math.abs(r.combined - r.total - r.second.total) < 1e-9);
  // Allowing the same character can only help, and a locked card plays in one of the teams.
  const same = E.team(d, { mode: 5, teams: 2, sameChar: true, kLink: 0 });
  assert.ok(same.combinedRating >= r.combinedRating);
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

test("the captain is a Physical, Technical or Speed type with the best attacking skills who isn't a DF, goes first, and can be picked", () => {
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 5, kLink: 0 });
  const cap = r.rows.filter(x => x.captain);
  assert.equal(cap.length, 1);
  assert.equal(r.rows[0].captain, true, "captain is listed first (leftmost)");
  assert.notEqual(cap[0].role, "DF");
  assert.equal(r.captain, cap[0].id);
  assert.ok(E.CAP_TYPES.includes(cap[0].type));
  // Attacking skills decide (against your best attacker who can be captain = 1).
  for (const x of r.rows) if (x.role !== "DF") assert.ok(cap[0].att >= x.att - 1e-12);
  assert.ok(Math.abs(r.capPts - E.CAP_K * cap[0].att) < 1e-9);
  // Card 4 has the best attacking skills, but a Kick Power type can't be captain. As a Speed type it is.
  assert.equal(r.rows.some(x => x.id === "4" && x.role !== "DF"), true);
  assert.notEqual(r.captain, "4");
  assert.notEqual(E.team(d, { mode: 5, ...SK_ONLY }).captain, "4");
  const f4 = teamFixture(); f4.characters[4].elementName = "Speed";
  assert.equal(E.team(E.compact(f4), { mode: 5, ...SK_ONLY }).captain, "4");
  // Your own pick wins over the rule, but gives no points for a wrong type.
  const own4 = E.team(d, { mode: 5, captain: "4" });
  assert.equal(own4.captain, "4");
  assert.equal(own4.capPts, 0);
  // Nobody has the right type: there's still a captain who isn't a DF, for no points.
  const fk = teamFixture(); for (const c of Object.values(fk.characters)) c.elementName = "Kick Power";
  const k = E.team(E.compact(fk), { mode: 5 });
  assert.equal(k.rows[0].captain, true);
  assert.notEqual(k.rows[0].role, "DF");
  assert.equal(k.capPts, 0);
  // A card saved without its type goes by its highest stat.
  assert.equal(E.typeOf({ el: "", st: [1, 2, 3, 9, 4, 5] }), "Technical");
  assert.equal(E.typeOf({ st: [5, 5, 5, 5, 5, 5] }), "");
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

// Advisors: a separate made-up export. The teams don't use them, but what you own is kept for the export.
const advisorFixture = () => ({
  source: "test", scraped: "2026-12-12T00:00:00Z",
  advisors: Object.fromEntries([[21, "Coach"], [22, "Brain A"], [23, "Speed Coach"], [24, "Not Owned"]].map(([id, name]) => [String(id), { advisor: { id, name, nickname: `[${name} adv]` }, maxLevel: 150, elementName: "Intelligence" }])),
  owned: { "blpwcdb-owned-advisors": [21, 22, 23], "blpwcdb-card-levels": { 21: [100, 0], 22: [150, 0], 23: [150, 0] } },
});

test("estimated link skills give way once a file has the card itself", () => {
  const d = E.compact(fixture()), id = Object.keys(d.chars)[0];
  const est = t => ({ u: 1, rc: 2, req: [t], tgt: t, tg: [t], ev: 0.5, sk: ["Est"], sks: [] });
  d.ms = { ...d.ms, "est-1": est(id), "est-2": est("99999999") };
  const m = E.merge(d, fixture());
  assert.ok(!m.ms["est-1"], "the file's own skills replace the estimate");
  assert.ok(m.ms["est-2"], "an estimate for a card the file lacks stays");
});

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
  assert.throws(() => E.merge(null, { nothing: true }));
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

test("ratings come first: no amount of skills, links, position or captain points beats a better rating", () => {
  const f = teamFixture();
  // Card 6 has far bigger skills than anyone, but the lowest rating.
  f.characters["6"].positionAptitude = [{ position: "RSB", rank: "C" }, { position: "CB", rank: "C" }];
  f.characters["6"].signatureSkills = [sk(BLOCK, 50), sk(SHOT, 50)];
  const d = E.compact(f);
  const heavy = { kPos: 999, kSkill: 999, kLink: 999, kCap: 999 };
  const tier5 = { 1: "S", 2: "SS", 3: "SSS", 4: "SS", 5: "S+", 6: "-", 7: "SSS", 8: "S" };
  for (const o of [{ tier5 }, { tier5, ...heavy }]) {
    const r = E.team(d, { mode: 5, ...o });
    assert.ok(!r.rows.some(x => x.id === "6"), "the card not on the list stays out");
    // The highest team rating of any 5 different characters in any shape, worked out the long way.
    let most = 0;
    const own = d.owned.chars, at = (id, i) => (E.naturalRoles(d.chars[id])[i] ? E.tierRating(tier5[id]) : 0);
    const go = (k, ids, n, sum) => {
      if (ids.length === 5) { if (n.every(v => v >= 1 && v <= 3)) most = Math.max(most, sum); return; }
      if (k === own.length) return;
      go(k + 1, ids, n, sum);
      if (!ids.some(x => d.chars[x].n === d.chars[own[k]].n)) for (let i = 0; i < 3; i++) go(k + 1, [...ids, own[k]], n.map((v, j) => v + (i === j ? 1 : 0)), sum + at(own[k], i));
    };
    go(0, [], [0, 0, 0], 0);
    assert.equal(r.rating, most);
    assert.equal(r.rating, r.rows.reduce((a, x) => a + E.tierRating(x.rank), 0));
    assert.ok(Math.abs(r.key - E.RATE_FIRST * r.rating - r.total) < 1e-6 && r.total < E.RATE_FIRST);
  }
  // 10v10: the weights change who plays among equal ratings, never the team rating; 5v5 tiers don't count there.
  for (const formation of ["best", ...E.FORMATIONS.map(x => x.name)]) assert.equal(E.team(d, { mode: 10, formation, tier5, ...heavy }).rating, E.team(d, { mode: 10, formation }).rating);
  // At the same tier, the points decide: the bigger skills play.
  assert.ok(E.team(d, { mode: 5 }).rows.some(x => x.id === "6"));
});

test("the 5v5 rating is the card's tier on the list, which you can change", () => {
  assert.deepEqual(["SSS", "SS", "S+", "S", "-", undefined].map(E.tierRating), [4, 3, 2, 1, 0, 0]);
  const listed = Object.entries(E.TIER_5V5);
  assert.equal(listed.length, 37, "every card on the list once");
  const count = t => listed.filter(([, v]) => v === t).length;
  assert.deepEqual(["SSS", "SS", "S+", "S"].map(count), [15, 8, 6, 8]);
  const [id] = listed.find(([, v]) => v === "SSS");
  assert.equal(E.tier5(id, {}), "SSS");
  assert.equal(E.tier5(id, { [id]: "S" }), "S");
  assert.equal(E.tier5(id, { [id]: "bad" }), "SSS", "a bad value means the list's");
  assert.equal(E.tier5("77", {}), "-");
  // Position ratings don't count in 5v5, and a tier counts only in a role the card is rated for or set to.
  const d = E.compact(teamFixture());
  const r = E.team(d, { mode: 5, tier5: { 4: "SSS" } });
  assert.equal(r.rating, 4);
  assert.equal(r.rows.find(x => x.id === "4").role, "FW");
  const m = E.team(d, { mode: 5, tier5: { 4: "SSS" }, pick5: { 4: "DF" } });
  assert.equal(m.rows.find(x => x.id === "4").rating, 4);
});

test("5v5 needs an MF and picks its shape from the ones the game allows", () => {
  assert.equal(E.SHAPES5.length, 6);
  assert.ok(E.SHAPES5.every(s => s.n[0] >= 1 && s.n[1] >= 1 && s.n[2] >= 1));
  const d = E.compact(teamFixture());
  assert.ok(E.team(d, { mode: 5 }).rows.some(x => x.role === "MF"));
  // A shape saved before every team needed an MF counts as "best".
  assert.ok(E.SHAPES5.some(s => s.name === E.team(d, { mode: 5, formation: "2-0-3" }).formation));
  assert.deepEqual([...E.naturalRoles({ ap: {} })], [true, true, true]);
  assert.deepEqual([...E.naturalRoles({ ap: { OMF: "A", RMF: "A" } })], [false, true, false]);
});

test("after ratings, Game8's 5v5 position counts, and you can change it", () => {
  assert.ok(Object.values(E.G8_5V5).every(v => ["FW", "MF", "DF", "-"].includes(v)));
  const c = { ap: { OMF: "S", CF: "A" } };
  // A card the chart doesn't cover counts every rated position in full.
  assert.deepEqual([...E.pos5(c, "77", {})], [1, 1, 0]);
  // Your own pick is the only position; a card that isn't on the chart counts every rated one, for less.
  assert.deepEqual([...E.pos5(c, "77", { 77: "FW" })], [1, 0, 0]);
  assert.deepEqual([...E.pos5(c, "77", { 77: "-" })], [E.POS5_OTHER, E.POS5_OTHER, 0]);
  assert.equal(E.pick5("77", { 77: "bad" }), "", "a bad value means the chart's");
  const [id] = Object.entries(E.G8_5V5).find(([, v]) => v === "FW");
  assert.equal(E.pick5(id, {}), "FW");
  assert.equal(E.pick5(id, { [id]: "DF" }), "DF");
  // With every rating the same, everyone plays their Game8 position.
  const d = E.compact(even(teamFixture()));
  const mine = { 1: "DF", 2: "DF", 3: "MF", 4: "FW", 5: "MF", 6: "DF", 7: "MF", 8: "FW" };
  const r = E.team(d, { mode: 5, kLink: 0, pick5: mine });
  for (const x of r.rows) { assert.equal(x.pick, mine[x.id]); assert.equal(x.role, x.pick); assert.equal(x.posPts, E.POS_K); }
  assert.ok(E.team(d, { mode: 5, kPos: 0, pick5: mine }).rows.every(x => x.posPts === 0));
});

test("every team gets the strategy that suits its stats and skills, without changing who plays", () => {
  assert.deepEqual([...E.STRATEGIES.map(x => x.name)], ["Shoot Aggressively From Range", "Dribble Breakthrough", "Pass Priority"]);
  // Everyone has the same skill and leans to the same stats: the strategy follows.
  const make = (desc, stats) => { const f = even(teamFixture()); for (const c of Object.values(f.characters)) { c.signatureSkills = [sk(desc, 1)]; c.matchSkills = []; } for (const id of [1, 2, 3, 4, 5]) if (stats) Object.assign(f.characters[id].card.stats, stats); return E.compact(f); };
  const top = (desc, stats, mode = 5) => E.team(make(desc, stats), { mode, lock: ["1", "2", "3", "4", "5"] }).strategy[0].id;
  assert.equal(top(SHOT), "shoot");
  assert.equal(top(RUN), "dribble");
  assert.equal(top(PASS), "pass");
  // No skills of those kinds: the stats decide.
  assert.equal(top(BLOCK, { kickPower: 3e9 }), "shoot");
  assert.equal(top(BLOCK, { speed: 2e9, physical: 2e9 }), "dribble");
  assert.equal(top(BLOCK, { technical: 2e9, intelligence: 2e9 }), "pass");
  // Shares add up to 1, best first, for one team, two teams and saved teams.
  const f = teamFixture();
  const d = E.compact(f);
  const r = E.team(d, { mode: 5 });
  assert.equal(r.strategy.length, 3);
  assert.ok(Math.abs(r.strategy.reduce((a, x) => a + x.fit, 0) - 1) < 1e-9);
  assert.ok(r.strategy[0].fit >= r.strategy[1].fit && r.strategy[1].fit >= r.strategy[2].fit);
  assert.ok(r.strategy.every(x => x.led.every(id => r.ids.includes(id))));
  assert.equal(r.saved[0].strategy.length, 3);
  assert.ok("strategy" in E.team(d, { mode: 5, teams: 2 }).second);
  // Different stats change the strategy, not the line-up.
  for (const id of [2, 3, 4]) f.characters[id].card.stats.kickPower = 3e9;
  assert.deepEqual([...E.team(E.compact(f), { mode: 5 }).ids], [...r.ids]);
});

test("10v10 has its own five strategies, picked by stats, skills and positions", () => {
  assert.deepEqual([...E.STRATEGIES10.map(x => x.id)], ["shoot", "pass", "long", "central", "side"]);
  // Ten different characters who can play anywhere, all alike except for what each case changes at their position.
  const make = change => {
    const f = { source: "test", scraped: "2026-12-12T00:00:00Z", characters: {}, supportCards: {}, owned: { "blpwcdb-owned-cards": [] } };
    E.FORMATIONS[0].slots.forEach((pos, i) => {
      const id = 50 + i, stats = { stamina: 4e8, speed: 4e8, physical: 4e8, technical: 4e8, kickPower: 4e8, intelligence: 4e8 };
      const c = { card: { id, name: `Player ${id}`, cardTitle: "[test]", stats }, characterName: `Player ${id}`, maxLevel: 150, positionAptitude: [{ position: pos, rank: "S" }], matchSkills: [], signatureSkills: [sk(SHOT, 0.5), sk(RUN, 0.5), sk(PASS, 0.5)] };
      change(c, pos); f.characters[id] = c; f.owned["blpwcdb-owned-cards"].push(id);
    });
    return E.team(E.compact(f), { mode: 10, formation: "4-3-3" });
  };
  const role = p => E.POS_ROLE[p];
  const stat = (test, list) => (c, p) => { if (test(p)) for (const k of list) c.card.stats[k] = 12e8; };
  const cases = {
    shoot: stat(p => role(p) !== "DF", ["kickPower"]),
    pass: stat(p => p !== "CB", ["intelligence"]),
    long: (c, p) => { stat(x => role(x) === "FW", ["speed", "kickPower"])(c, p); stat(x => role(x) !== "FW", ["technical"])(c, p); },
    central: stat(p => ["CF", "OMF", "DMF"].includes(p), ["physical", "technical", "kickPower"]),
    side: stat(p => ["LWG", "RWG", "LSB", "RSB"].includes(p), ["speed", "technical"]),
  };
  for (const [id, change] of Object.entries(cases)) {
    const t = make(change), by = Object.fromEntries(t.strategy.map(x => [x.id, x]));
    assert.equal(t.strategy.length, 5);
    assert.ok(t.strategy.every((x, i) => !i || t.strategy[i - 1].fit >= x.fit), "best first");
    assert.equal(Object.values(by).reduce((a, x) => (x.stat > a.stat ? x : a)).id, id, `${id} has the best stats for it`);
    for (const x of t.strategy) assert.ok(Math.abs(x.fit - (x.stat + x.skill + x.spots) / 3) < 1e-9);
  }
  // Everyone alike: stats and skills are average, so the formation's positions decide.
  const flat = make(() => {});
  for (const x of flat.strategy) { assert.ok(Math.abs(x.stat - 1) < 1e-9); assert.ok(Math.abs(x.skill - 1) < 1e-9); }
  // Better skills on the wings make Side Attacks fit better; Central Attacks stay the same against the average.
  const wing = make((c, p) => { if (["LWG", "RWG", "LSB", "RSB"].includes(p)) c.signatureSkills.push(sk(RUN, 3)); });
  assert.equal(wing.strategy[0].id, "side");
  assert.ok(wing.strategy[0].led.every(id => ["LWG", "RWG"].includes(wing.rows.find(r => r.id === id).pos)));
  // 5v5 keeps its three.
  assert.equal(E.team(E.compact(teamFixture()), { mode: 5 }).strategy.length, 3);
});

test("every card on the 5v5 tier list has a position from Game8's chart", () => {
  const missing = Object.keys(E.TIER_5V5).filter(id => !["FW", "MF", "DF"].includes(E.G8_5V5[id]));
  assert.deepEqual(missing, []);
  // Matched by the tier list's art and names on 2026-12-26 (they were left out before).
  assert.deepEqual([10034003, 10036003, 10001011, 10017005, 10026008].map(id => E.G8_5V5[id]), ["MF", "MF", "MF", "DF", "FW"]);
});

test("one of each type: 5v5 mixes the types before ratings, only when asked and never in 10v10", () => {
  const f = teamFixture();
  // Eight cards rated everywhere in 5v5, the best tiers all one type; the other types only have lower tiers.
  const types = ["Technical", "Technical", "Technical", "Technical", "Speed", "Physical", "Kick Power", "Intelligence"];
  for (let i = 1; i <= 8; i++) { const c = f.characters[i]; c.elementName = types[i - 1]; c.positionAptitude = ["CF", "OMF", "CB"].map(position => ({ position, rank: "A" })); }
  const tier = { 1: "SSS", 2: "SSS", 3: "SSS", 4: "SSS", 5: "S", 6: "S", 7: "S", 8: "S" };
  const d = E.compact(f), opts = { mode: 5, tier5: tier };
  const free = E.team(d, opts), mixed = E.team(d, { ...opts, types: true });
  assert.equal(free.rating, 17);
  assert.equal(free.types, 2);
  assert.equal(mixed.types, 5);
  assert.equal(new Set(mixed.rows.map(x => x.type)).size, 5);
  assert.equal(mixed.rating, 8);
  // Locks still win: with two of one type locked, four types is the most.
  const locked = E.team(d, { ...opts, types: true, lock: ["1", "2"] });
  assert.ok(locked.ids.includes("1") && locked.ids.includes("2"));
  assert.equal(locked.types, 4);
  // Stamina isn't one of the five, so it can't stand in for one.
  const fs = structuredClone(f); fs.characters[5].elementName = "Stamina";
  const st = E.team(E.compact(fs), { ...opts, types: true });
  assert.equal(st.types, 4);
  assert.equal(st.ids.includes("5"), false);
  // 10v10 ignores it.
  const ten = x => [...E.team(d, { mode: 10, types: x }).ids];
  assert.deepEqual(ten(true), ten(false));
});

test("two 5v5 teams both get one of each type when the cards allow it", () => {
  const f = { source: "test", scraped: "2026-12-12T00:00:00Z", characters: {}, supportCards: {}, owned: { "blpwcdb-owned-cards": [] } };
  const types = ["Speed", "Technical", "Physical", "Kick Power", "Intelligence"], tier = {};
  for (let i = 0; i < 14; i++) {
    const id = 60 + i;
    f.characters[id] = { card: { id, name: `Player ${id}`, cardTitle: "[test]", stats: { stamina: 4e8, speed: 4e8, physical: 4e8, technical: 4e8, kickPower: 4e8, intelligence: 4e8 } }, characterName: `Player ${id}`, elementName: i < 10 ? types[i % 5] : "Technical", maxLevel: 150, positionAptitude: ["CF", "OMF", "CB"].map(position => ({ position, rank: "A" })), matchSkills: [], signatureSkills: [sk(RUN, 0.5)] };
    tier[id] = i < 10 ? "S" : "SSS";
    f.owned["blpwcdb-owned-cards"].push(id);
  }
  const r = E.team(E.compact(f), { mode: 5, teams: 2, types: true, tier5: tier });
  for (const t of [r, r.second]) assert.equal(new Set(t.rows.map(x => x.type)).size, 5);
  assert.equal(r.ids.some(id => r.second.ids.includes(id)), false);
  // Both Technical spots go to the best Technical cards.
  assert.equal(r.combinedRating, 16);
});

test("the Japan National Team Kunigami plays FW only (the owner's choice), unless My cards says otherwise", () => {
  const c = { ap: { CF: "S", CB: "A" } };
  assert.equal(E.pick5(10007008), "FW");
  assert.deepEqual([...E.pos5(c, 10007008)], [1, 0, 0]);
  assert.deepEqual([...E.pos5(c, 10007008, { 10007008: "DF" })], [0, 0, 1]);
  assert.equal(E.G8_5V5[10007008], "DF", "the chart itself is kept as read");
});

test("5v5 plays every card in its listed position, whatever the types and ratings say", () => {
  // The chart's 47 pictures with 4 or 5 stars: 13 FW, 18 MF, 16 DF.
  assert.deepEqual(["FW", "MF", "DF"].map(r => Object.values(E.G8_5V5).filter(v => v === r).length), [13, 18, 16]);
  assert.equal(E.typeOf({ el: "Stamina" }, "10027001"), "Technical", "the export has this card's type wrong");
  // The Santa Kurona is an MF, though rated at right back too.
  assert.deepEqual([...E.pos5({ ap: { RMF: "S", RSB: "A" } }, 10041002)], [0, 1, 0]);
  for (const [id, at] of Object.entries(E.G8_5V5)) if (at !== "-") assert.deepEqual([...E.pos5({ ap: { CF: "S", OMF: "S", CB: "S" } }, id)], [...E.ROLES].map(r => +(r === (E.OWNER_5V5[id] || at))));
  // Everyone is rated everywhere; the DFs are the worst cards and share a type, and still nobody else plays there.
  const f = teamFixture(), pick5 = { 1: "FW", 2: "FW", 3: "MF", 4: "MF", 5: "MF", 6: "DF", 7: "DF", 8: "FW" }, tier5 = { 6: "-", 7: "-" };
  for (let i = 1; i <= 8; i++) { const c = f.characters[i]; c.positionAptitude = ["CF", "OMF", "CB"].map(position => ({ position, rank: "S" })); if (i < 6 || i === 8) tier5[i] = "SSS"; }
  f.characters[6].elementName = f.characters[7].elementName = f.characters[1].elementName;
  const d = E.compact(f);
  for (const types of [true, false]) {
    const r = E.team(d, { mode: 5, types, pick5, tier5 });
    for (const x of r.rows) { assert.equal(x.role, pick5[x.id]); assert.equal(x.off, false); }
  }
  // No DF at all: a full team is still made, and it's marked.
  const none = E.team(d, { mode: 5, pick5: { ...pick5, 6: "MF", 7: "MF" }, tier5 });
  assert.equal(none.ids.length, 5);
  assert.equal(none.rows.filter(x => x.off).length, 1);
});
