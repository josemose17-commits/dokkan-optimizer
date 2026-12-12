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
  assert.equal(ctx.E.VERSION, 1);
});

test("the engine doesn't touch the page, storage or network", () => {
  const code = src.replace(/\/\/.*$/gm, "");
  for (const name of ["document", "window", "localStorage", "sessionStorage", "fetch", "XMLHttpRequest"]) {
    assert.ok(!new RegExp(`\\b${name}\\b`).test(code), `engine uses ${name}`);
  }
});

