// look.js is a byte copy of dg-changes/mods/dg-changes/look.js (the source); never edit it here.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/look.js`, import.meta.url), "utf8");

test("dg-spaces keeps an identical copy of dg-changes look.js", () => {
  expect(read("dg-spaces")).toBe(read("dg-changes"));
});
