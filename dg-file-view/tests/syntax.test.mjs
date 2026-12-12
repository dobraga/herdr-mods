import test from "node:test";
import assert from "node:assert/strict";
import { tokenize, languageOf } from "../mods/dg-file-view/syntax.js";

test("Lua block comments span lines; plain -- stays a line comment", () => {
  const lua = languageOf("a.lua");
  const first = tokenize("--[[ start", lua, null);
  assert.ok(first.open, "block stays open");
  assert.equal(tokenize("--  note", lua, null).open ?? null, null);
});

test("rust lifetimes are not strings; char literals still are", async () => {
  const { tokenize, languageOf } = await import("../mods/dg-file-view/syntax.js");
  const lang = languageOf("a.rs");
  const toks = tokenize("fn f<'a>(x: &'a str) { let c = 'x'; }", lang, null).tokens;
  assert.deepEqual(toks.filter((t) => t.kind === "string").map((t) => t.text), ["'x'"]);
});

test("colorRows: a block comment opened in a long row still covers the next row", async () => {
  const { colorRows } = await import("../mods/dg-file-view/syntax.js");
  const rows = [{ kind: " ", text: "/* " + "x".repeat(450) }, { kind: " ", text: "still comment */ z" }];
  colorRows(rows, "a.js");
  assert.equal(rows[1].tokens[0].kind, "comment");
});
