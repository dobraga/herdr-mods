import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { hiddenBy } from "../mods/dg-changes/ignore.js";

for (const file of ["ignore.js", "icon-for.js", "icon-map.js"]) {
  test(`dg-changes keeps an identical copy of dg-files ${file}`, () => {
    const a = readFileSync(new URL(`../mods/dg-changes/${file}`, import.meta.url), "utf8");
    const b = readFileSync(new URL(`../../dg-files/mods/dg-files/${file}`, import.meta.url), "utf8");
    expect(a).toBe(b);
  });
}

test("hiddenBy(undefined) hides node_modules", () => {
  expect(hiddenBy(undefined)("node_modules")).toBe(true);
});
