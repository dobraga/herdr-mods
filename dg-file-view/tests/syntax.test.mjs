import test from "node:test";
import assert from "node:assert/strict";
import { tokenize, languageOf } from "../mods/dg-file-view/syntax.js";

test("Lua block comments span lines; plain -- stays a line comment", () => {
  const lua = languageOf("a.lua");
  const first = tokenize("--[[ start", lua, null);
  assert.ok(first.open, "block stays open");
  assert.equal(tokenize("--  note", lua, null).open ?? null, null);
});
