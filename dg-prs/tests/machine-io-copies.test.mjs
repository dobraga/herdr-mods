// machine-io.js is copied byte for byte into every mod that reaches another machine; the dg-prs copy is the source (and is tested).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/machine-io.js`, import.meta.url), "utf8");
const src = read("dg-prs");

for (const mod of ["dg-agents", "dg-inbox", "dg-settings", "dg-skills", "dg-status-bar", "dg-tasks", "dg-usage"]) {
  test(`${mod} keeps an identical copy of dg-prs machine-io.js`, () => {
    expect(read(mod)).toBe(src);
  });
}
