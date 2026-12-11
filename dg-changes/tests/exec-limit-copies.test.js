import { test, expect } from "bun:test";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const source = readFileSync(join(root, "dg-changes", "mods", "dg-changes", "exec-limit.js"), "utf8");

test("the source exports the limiter API", () => {
  for (const re of [/export function limited/, /export const isBusy/, /export const isLimitError/, /export const LIMIT/, /export const NO_SLOT/]) {
    expect(source).toMatch(re);
  }
});

test("every copy is byte-identical to the source", () => {
  const dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "dg-changes");
  for (const d of dirs) {
    const f = join(root, d.name, "mods", d.name, "exec-limit.js");
    if (existsSync(f)) expect(readFileSync(f, "utf8")).toBe(source);
  }
});
