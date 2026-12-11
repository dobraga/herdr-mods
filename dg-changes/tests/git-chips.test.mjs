import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { gitChipOptions } from "../mods/dg-changes/git-chips.js";

const read = (mod) => readFileSync(new URL(`../../${mod}/mods/${mod}/git-chips.js`, import.meta.url), "utf8");

test("three chips in order, with stable ids", () => {
  const o = gitChipOptions({ changes: 4, prs: 2 });
  expect(o.map((x) => x.value)).toEqual(["changes", "history", "prs"]);
  expect(o.map((x) => x.label)).toEqual(["Changes", "History", "PRs"]);
  expect(o.map((x) => x.id)).toEqual(["git-chip-changes", "git-chip-history", "git-chip-prs"]);
});

test("the file count rides on Changes and the pin only on PRs", () => {
  const [changes, history, prs] = gitChipOptions({ changes: 4, prs: 2 });
  expect(changes.count).toBe(4);
  expect(changes.badge).toBeUndefined();
  expect(history.count).toBeUndefined();
  expect(history.badge).toBeUndefined();
  expect(prs.badge).toBe(2);
  expect(prs.count).toBeUndefined();
});

test("zero or missing counts draw nothing", () => {
  for (const o of [gitChipOptions({ changes: 0, prs: 0 }), gitChipOptions({}), gitChipOptions()]) {
    expect(o[0].count > 0).toBe(false);
    expect(o[2].badge > 0).toBe(false);
  }
});

test("dg-prs keeps a byte copy of git-chips.js", () => {
  expect(read("dg-prs")).toBe(read("dg-changes"));
});
