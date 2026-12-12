// Checks for the calculation code in index.html (<script id="engine">).
// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];

test("the engine loads on its own", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + ";this.E=ENGINE;", ctx);
  assert.equal(typeof ctx.E, "object");
  assert.equal(typeof ctx.E.recommend, "function");
});

test("the engine doesn't touch the page, storage or network", () => {
  const code = src.replace(/\/\/.*$/gm, "");
  for (const name of ["document", "window", "localStorage", "sessionStorage", "fetch", "XMLHttpRequest"]) {
    assert.ok(!new RegExp(`\\b${name}\\b`).test(code), `engine uses ${name}`);
  }
});

const ctx = {};
vm.createContext(ctx);
vm.runInContext(src + ";this.E=ENGINE;", ctx);
const E = ctx.E;
const blank = () => E.DRILLS.map(() => ({ gains: ["", "", "", "", "", ""] }));
const base = { condition: 2, condPct: [-20, -10, 0, 10, 20], lasts: 8, breakSteps: 1, turn: 5, totalTurns: 30, typical: 0, lecture: false };

test("it adds up each drill and picks the biggest", () => {
  const drills = blank();
  drills[0].gains = ["5", "4", "20", "", "", ""];
  drills[3].gains = ["", "", "8", "6", "4", "22"];
  const r = E.recommend({ ...base, drills });
  assert.equal(r.totals[0], 29);
  assert.equal(r.totals[3], 40);
  assert.equal(r.action, "drill");
  assert.equal(r.best, 3);
});

test("a Special Lecture always wins", () => {
  const drills = blank();
  drills[1].gains = ["10", "30", "", "", "", "10"];
  assert.equal(E.recommend({ ...base, drills, lecture: true }).action, "lecture");
});

test("with nothing typed in it asks for the gains", () => {
  assert.equal(E.recommend({ ...base, drills: blank() }).action, "none");
});

test("low condition with many turns left suggests a Break", () => {
  const drills = blank();
  drills[2].gains = ["", "5", "5", "20", "", "5"];
  // 8 turns × 40 typical × (0.9/0.8 − 1) = 40 > 35 now
  const r = E.recommend({ ...base, drills, condition: 0, typical: 40 });
  assert.equal(r.action, "break");
  assert.equal(r.breakValue, 40);
});

test("no Break on the last turn or at the top condition", () => {
  const drills = blank();
  drills[2].gains = ["", "5", "5", "20", "", "5"];
  assert.equal(E.recommend({ ...base, drills, condition: 0, typical: 40, turn: 30 }).action, "drill");
  assert.equal(E.recommend({ ...base, drills, condition: 4, typical: 400 }).action, "drill");
});

test("the run average counts only drills", () => {
  const log = [{ kind: "drill", total: 30 }, { kind: "break" }, { kind: "drill", total: 50 }];
  assert.equal(E.typical(log), 40);
});
