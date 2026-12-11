import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { skillCost, costLine } from "../mods/dg-skills/usage.js";

const LEDGER = {
  skills: {
    "sample-plan": { provider: "claude", loads: 14, tokensEst: 21400, costEst: 0.312 },
    "sample-one": { loads: 1, tokensEst: 800, costEst: 0.004 },
    "no-price": { loads: 3, tokensEst: 2000, costEst: null },
    "no-tokens": { loads: 2 },
  },
};

test("skillCost matches by name and normalizes", () => {
  assert.deepEqual(skillCost(LEDGER, "sample-plan"), { loads: 14, tokensEst: 21400, costEst: 0.312 });
  assert.deepEqual(skillCost(LEDGER, "no-tokens"), { loads: 2, tokensEst: null, costEst: null });
});

test("skillCost is null for an unknown skill, a missing ledger or odd input", () => {
  assert.equal(skillCost(LEDGER, "nope"), null);
  assert.equal(skillCost(LEDGER, "toString"), null);
  assert.equal(skillCost(null, "sample-plan"), null);
  assert.equal(skillCost({}, "sample-plan"), null);
  assert.equal(skillCost(LEDGER, undefined), null);
  assert.equal(skillCost({ skills: { x: { loads: "a" } } }, "x"), null);
});

test("costLine formats loads, tokens and cost", () => {
  assert.equal(costLine(skillCost(LEDGER, "sample-plan")), "14 loads (30d) · ~21K tok · ~$0.31");
  assert.equal(costLine(skillCost(LEDGER, "sample-one")), "1 load (30d) · ~800 tok · ~<$0.01");
  assert.equal(costLine({ loads: 2, tokensEst: 2_500_000, costEst: 12 }), "2 loads (30d) · ~2.5M tok · ~$12.00");
});

test("costLine drops tokens and cost when unavailable, and is empty without an entry", () => {
  assert.equal(costLine(skillCost(LEDGER, "no-price")), "3 loads (30d) · ~2K tok");
  assert.equal(costLine(skillCost(LEDGER, "no-tokens")), "2 loads (30d)");
  assert.equal(costLine(null), "");
});

test("the scanner copy is byte-identical to dg-usage's", () => {
  const a = readFileSync(new URL("../mods/dg-skills/usage-scan.py", import.meta.url));
  const b = readFileSync(new URL("../../dg-usage/mods/dg-usage/usage-scan.py", import.meta.url));
  assert.ok(a.equals(b));
});
