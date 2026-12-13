import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NAV_GROUPS, sectionOf, profilesTabFor } from "../mods/dg-settings/sections.js";

const flat = NAV_GROUPS.flatMap((g) => g.ids);

test("NAV_GROUPS labels and ids", () => {
  assert.deepEqual(NAV_GROUPS.map((g) => g.label), ["ACCOUNT", "APPEARANCE & ORGANIZATION", "DAILY WORK", "STATUS BAR"]);
  assert.deepEqual(NAV_GROUPS.map((g) => g.ids), [["git"], ["style", "spaces", "chat"], ["files", "tasks", "inbox", "notes", "sessions"], ["usage"]]);
  assert.equal(flat.length, 10);
  assert.equal(new Set(flat).size, 10);
  assert.ok(!flat.includes("ports"));
});

test("sectionOf happy", () => {
  assert.equal(sectionOf("git"), "git");
  assert.equal(sectionOf("style"), "style");
  assert.equal(sectionOf("ports"), "usage");
  assert.equal(profilesTabFor("git"), "accounts");
});

test("sectionOf and profilesTabFor edge", () => {
  for (const v of [undefined, "nope", "toString"]) assert.equal(sectionOf(v), "files");
  for (const v of [undefined, "usage", "ports"]) assert.equal(profilesTabFor(v), "profiles");
});

test("SECTIONS in main.js match the flat NAV_GROUPS ids in order", () => {
  const src = readFileSync(new URL("../mods/dg-settings/main.js", import.meta.url), "utf8");
  const ids = [...src.matchAll(/\{ id: "(\w+)", title:/g)].map((m) => m[1]);
  assert.deepEqual(ids, flat);
});
