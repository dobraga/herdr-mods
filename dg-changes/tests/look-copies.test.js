// look.js is copied byte for byte into dg-skills, dg-inbox, dg-prs, dg-settings, dg-spaces, dg-nav, dg-workspace-chrome, dg-tasks, dg-agents, dg-dashboard and dg-herd (dg-settings and dg-spaces have their own tests); the dg-changes copy is the source.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/look.js`, import.meta.url), "utf8");
const src = read("dg-changes");

for (const mod of ["dg-skills", "dg-inbox", "dg-notes", "dg-prs", "dg-nav", "dg-workspace-chrome", "dg-tasks", "dg-agents", "dg-dashboard", "dg-herd"]) {
  test(`${mod} keeps an identical copy of dg-changes look.js`, () => {
    expect(read(mod)).toBe(src);
  });
}

test("look.js exports every shared helper", () => {
  const names = ["WC", "tint", "tile", "header", "iconButton", "segmented", "pill", "meta", "tag", "statusLetter", "caption", "emptyState", "button", "cardRow", "field", "styleOf", "style", "panel", "surface"];
  for (const name of names) expect(src).toMatch(new RegExp(`export (function|const) ${name}\\b`));
});
