// look.js is a byte copy of dg-changes/mods/dg-changes/look.js (the source); never edit it here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/look.js`, import.meta.url), "utf8");

test("dg-settings keeps an identical copy of dg-changes look.js", () => {
  assert.equal(read("dg-settings"), read("dg-changes"));
});
