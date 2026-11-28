// Smoke checks for the calculation code in index.html (<script id="engine">).
// Run with: node --test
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

test("the engine loads and reads boards and orbs", () => {
  const b = E.parseBoard("5 crit\n3 additional | crit | dodge\nnot a node");
  assert.equal(b.nodes.length, 2);
  assert.deepEqual([...b.bad], [3]);
  const o = E.parseOrbs("gold crit + additional 5\nsilver dodge 5");
  assert.equal(o.orbs.length, 2);
  assert.equal(o.orbs[0].label, "Additional +5, Critical +5");
});

test("more Crit and more Additional raise damage", () => {
  const c = { lr: true, kiLv: "24", mMain: 5.7, rMain: 50, mAdd: 4.25, rAdd: 30, natS: 0, natC: 1, natQ: 50,
    ncS: 0, ncN: 0, nd: 0, counters: 0, cMult: 200, eat: false, adv: false, statOrbs: false, baseAtk: 22000 };
  const base = E.evalBuild(c, E.Z());
  const crit = E.Z(); crit[1] = 20;
  const add = E.Z(); add[0] = 20;
  assert.ok(E.evalBuild(c, crit).dmg > base.dmg);
  assert.ok(E.evalBuild(c, add).dmg > base.dmg);
});

test("the search finds a build for a standard board", async () => {
  const c = { lr: true, kiLv: "24", mMain: 5.7, rMain: 50, mAdd: 4.25, rAdd: 30, natS: 0, natC: 1, natQ: 50,
    ncS: 0, ncN: 0, nd: 0, counters: 0, cMult: 200, eat: false, adv: false, statOrbs: false, baseAtk: 22000,
    effects: [], forms: [], formStats: [], board: "5 crit\n3 additional | crit | dodge", choiceCap: 15, maxLv: 0,
    orbMode: "std", u0: true, u1: true, u2: true, s0: 2, d0: 2, s1: 5, d1: 5, s2: 5, d2: 5,
    o0: true, o1: true, o2: true, o3: true, o4: true, o5: true, o6: true, own: false };
  const r = await E.search(c);
  assert.ok(r.top.length > 0);
  assert.ok([1, 2, 3].includes(r.slot.pick));
});

// Kits as DokkanStats and the game show them (from the Dokkan wiki's card pages).
const plain = (x) => JSON.parse(JSON.stringify(x));

test("quick fill: basic effects go to section 3, conditional ones stay rows", () => {
  const r = E.readKit({
    sa12: "Greatly raises ATK, raises DEF and causes immense damage to enemy",
    passive: `Basic effect(s)
- ATK & DEF 260%↑
- Damage reduction rate & chance of performing a critical hit 26%↑
- Launches an additional attack that has a high chance of becoming a Super Attack
When there is a "Pure Saiyans" Category enemy
- Launches an additional attack that has a great chance of becoming a Super Attack`,
  }, false, true);
  // Immense damage at SA level 15 (Extreme Z-Awakened UR) = 6.3; "greatly raises ATK" = 50.
  assert.deepEqual(plain(r.atk), { mMain: 6.3, rMain: 50 });
  // Section 3 adds up the rows that count for the build: the basic block, not the Saiyan condition.
  assert.deepEqual(plain(E.deriveAtk(r.rows, null)), { natS: 0, natC: 1, natQ: 50, ncS: 26, ncN: 26, nd: 0, counters: 0, cMult: 200, eat: false });
  const what = r.rows.map((e) => e.what + ":" + e.when + ":" + (e.amt ?? ""));
  assert.ok(what.includes("def:start:260"));
  assert.ok(what.includes("dr:start:26"));
  assert.ok(what.includes("atk:attack:"), "the Super's ATK raise");
  const adds = r.rows.filter((e) => e.what === "add");
  assert.deepEqual(plain(adds.map((e) => [e.count, e.sup, e.build])), [[1, 50, true], [1, 70, false]], "the conditional one doesn't count for the build");
  assert.equal(r.rows.find((e) => e.what === "atk").lasts, "perm", "a raise with no turn count stacks all battle");
  assert.ok(r.check.some((x) => /counts for the slot advice.*depends on the fight/.test(x)));
});

test("quick fill: LR Supers, guard, counters and conditions", () => {
  const r = E.readKit({
    sa12: "Raises ATK for 4 turns and causes colossal damage to enemy",
    sa18: "Raises ATK & DEF by 58% for 1 turn and causes mega-colossal damage to enemy",
    passive: `Basic effect(s)
- Damage reduction rate 58%↑
- ATK & DEF 58%↑ and damage reduction rate 10%↑ for allies whose names include "Piccolo"
When attacking
- Guards all attacks
As the 1st attacker in a turn
- Great chance of evading enemy's attack
When receiving a Super Attack
- High chance of nullifying it and countering with tremendous power`,
  }, true, false);
  // Colossal 4.25 and mega-colossal 5.7 at LR SA level 20.
  assert.equal(r.atk.mAdd, 4.25);
  assert.equal(r.atk.mMain, 5.7);
  assert.equal(r.atk.rMain, 58);
  const d = E.deriveAtk(r.rows, null);
  assert.equal(d.cMult, 300);
  assert.equal(d.counters, 0.5, "50% chance to counter a Super");
  assert.equal(d.nd, 0, "evasion as the 1st attacker isn't always on");
  const get = (w) => r.rows.find((e) => e.what === w);
  assert.equal(get("guard").when, "attack");
  assert.equal(get("eva").pos, "1");
  assert.equal(get("eva").amt, 70);
  assert.equal(get("nullify").amt, 50);
  assert.equal(get("dr").amt, 58);
  assert.ok(get("ally"), "the allies' boost is an ally row, not its own damage reduction");
  assert.equal(r.rows.filter((e) => e.what === "dr").length, 1);
});

test("section 3 adds up the rows: enter each effect once", () => {
  const rows = [
    { what: "crit", src: "passive", when: "start", amt: 20 },
    { what: "crit", src: "super", when: "attack", amt: 50 },
    { what: "eva", src: "passive", when: "start", amt: 30 },
    { what: "eva", src: "passive", when: "start", amt: 20, build: false },
    { what: "add", src: "passive", when: "start", count: 2, sup: 70 },
    { what: "add", src: "passive", when: "start", count: 1, sup: 30 },
    { what: "add", src: "passive", when: "start", count: 1, sup: 100 },
    { what: "counter", src: "passive", when: "recv", str: 300, per: 1 },
    { what: "eat", src: "passive", when: "start" },
    { what: "crit", src: "passive", when: "start", amt: 40, form: "1" },
  ].map(E.norm);
  const d = plain(E.deriveAtk(rows, 0));
  // Crit: 20 on everything, 50 more on Supers from the Super; the form-2 row is left out.
  assert.equal(d.ncS, 70);
  assert.equal(d.ncN, 20);
  assert.equal(d.nd, 30, "a row not counted for the build is left out");
  // Three attacks that may become a Super average (2 x 70 + 30) / 3 = 57; the sure one is a guaranteed Super.
  assert.deepEqual([d.natC, d.natQ, d.natS], [3, 57, 1]);
  assert.deepEqual([d.counters, d.cMult, d.eat], [1, 300, true]);
  assert.equal(plain(E.deriveAtk(rows, 1)).ncS, 100, "form 2 adds its own 40%, capped at 100");
});

test("quick fill: position and team conditions count, fight conditions wait for a tick", () => {
  const r = E.readKit({ passive: `Basic effect(s)
- ATK & DEF 200%↑
As the 2nd or 3rd attacker in a turn
- High chance of evading enemy's attack
When attacking as the 2nd or 3rd attacker in a turn
- Launches 2 additional attacks, each of which has a high chance of becoming a Super Attack
When there is another "Bond of Master and Disciple" or "Future Saga" Category ally on the team
- Launches an additional Super Attack
When HP is 50% or less
- Great chance of performing a critical hit
- Survives K.O. attacks (up to once within a turn)` }, false, false);
  const by = (w) => r.rows.find((e) => e.what === w);
  assert.equal(by("eva").pos, "23");
  assert.equal(by("eva").build, true, "position effects count when the build is for that slot");
  assert.equal(by("crit").build, false, "an HP condition waits for a tick");
  assert.ok(r.skipped.some((x) => /Survives K\.O\./.test(x)));
  assert.ok(!r.check.some((x) => /Not understood/.test(x)));
  // Slot 2: evasion 50%, 2 attacks that may become a Super, and the team's additional Super.
  assert.deepEqual(plain(E.deriveAtk(r.rows, null, 2)), { natS: 1, natC: 2, natQ: 50, ncS: 0, ncN: 0, nd: 50, counters: 0, cMult: 200, eat: false });
  // Slot 1: the position effects are off.
  assert.deepEqual(plain(E.deriveAtk(r.rows, null, 1)), { natS: 1, natC: 0, natQ: 50, ncS: 0, ncN: 0, nd: 0, counters: 0, cMult: 200, eat: false });
});

// A character page as the Dokkan wiki stores it: one {{Characters}} block per form.
const CARD = `{{Characters
|name1 = Raging Counterattack
|name2 = Bardock
|rarity = UR
|type = SAGL
|SA description = Raises DEF<ref>Raises DEF by 30% for 99 turns</ref> and causes immense damage to enemy
|PS description = <b>Basic effect(s)</b><br>- ATK & DEF 120%{{Passive|UpArrow}}<hr>
|PS description Z = <b>Basic effect(s)</b><br>- Ki +2 and ATK & DEF 150%{{Passive|UpArrow}}<br>- Damage reduction rate 10%{{Passive|UpArrow}}<hr>
|Category = [[Pure Saiyans]] - [[Kamehameha (Category)|Kamehameha]] - [[Goku's Family]]
|12 ki = 150%
}}
<tabber>
{{Characters
|name1 = Raging Counterattack
|name2 = Super Saiyan Bardock
|rarity = UR
|type = SAGL
|SA description = Greatly raises ATK & DEF for 1 turn<ref>Raises [[Super Attack Multipliers|SA Multiplier]] and DEF by 50% for 1 turn</ref> and causes immense damage to enemy
|PS description Z = <b>Basic effect(s)</b><br>- Medium chance<ref>30% chance of performing a critical hit</ref> of performing a critical hit<hr>
|acquired = After using Active Skill
|12 ki =  150%|24 ki = 200%
}}
</tabber>`;

test("reading a character card from the Dokkan wiki", () => {
  const forms = E.cardForms(CARD);
  assert.equal(forms.length, 2, "base and transformed form");
  const [base, ssj] = forms;
  assert.deepEqual(plain([base.title, base.subtitle, base.rarity, base.cls, base.type, base.ki12]), ["Bardock", "Raging Counterattack", "UR", "Super", "AGL", 150]);
  assert.deepEqual(plain(base.categories), ["Pure Saiyans", "Kamehameha (Category)", "Goku's Family"], "a link's label doesn't split the list");
  assert.ok(base.kitZ, "it has an Extreme Z-Awakened passive");
  assert.match(base.kitZ.sa12, /Raises DEF/, "no Z version of the Super, so the base one is used");
  assert.equal(E.kitText(base.kitZ.passive), "Basic effect(s)\n- Ki +2 and ATK & DEF 150%↑\n- Damage reduction rate 10%↑");
  assert.equal(ssj.acquired, "After using Active Skill");
  assert.equal(ssj.ki12, 150, "a second field on the same line doesn't leak in");
  assert.match(ssj.kit.sa12, /Greatly raises ATK & DEF for 1 turn.*immense damage/, "a link inside a footnote doesn't cut the Super short");
  // The text reads like Quick fill's: immense damage at Extreme Z-Awakened UR level 15 = 6.3, 50% for 1 turn, crit 30%.
  const k = ssj.kitZ, r = E.readKit({ sa12: E.kitText(k.sa12), passive: E.kitText(k.passive) }, false, true);
  assert.deepEqual(plain(r.atk), { mMain: 6.3, rMain: 50 });
  assert.equal(E.deriveAtk(r.rows, null).ncS, 30);
  assert.equal(E.cardForms("No card here").length, 0);
});

test("the character list matches any words of a card's name, with shorthand", () => {
  const list = [
    { title: "Fighter of Ultimate Radiance Super Saiyan 4 Gogeta", rarity: "LR" },
    { title: "Peerless Gleam Super Saiyan 4 Gogeta", rarity: "UR" },
    { title: "Outshining Darkness Super Gogeta", rarity: "UR" },
    { title: "Blinding Radiance of the Decisive Strike Gohan (Beast)", rarity: "LR" },
    { title: "Strength Beyond Gods Super Saiyan God SS Vegito", rarity: "UR" },
    { title: "True Ultra Instinct Goku (Ultra Instinct)", rarity: "LR" },
  ];
  const names = (q, r) => plain(E.matchCards(list, q, r).map((c) => c.title.split(" ").slice(-2).join(" ")));
  assert.equal(E.matchCards(list, "", "").length, 6, "an empty box shows everything");
  assert.deepEqual(names("ssj4 gogeta"), ["4 Gogeta", "4 Gogeta"]);
  assert.deepEqual(names("gogeta", "UR"), ["4 Gogeta", "Super Gogeta"]);
  assert.deepEqual(names("lr gogeta"), ["4 Gogeta"], "lr in the box picks the rarity");
  assert.deepEqual(names("beast gohan"), ["Gohan (Beast)"], "words in any order");
  assert.deepEqual(names("ssgss vegito"), ["SS Vegito"]);
  assert.deepEqual(names("ui goku"), ["(Ultra Instinct)"]);
  assert.equal(E.matchCards(list, "broly", "").length, 0);
});
