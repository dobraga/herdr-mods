import { test } from "node:test";
import assert from "node:assert/strict";
import { choicesOf, norm } from "../mods/dg-new-tab/model.js";

test("choicesOf: Terminal first, installed agents only, unique letters, no crash on a nameless agent", () => {
  const list = choicesOf([
    { key: "claude", name: "Claude Code", installed: true },
    { key: "codex", name: "Codex", installed: true },
    { key: "cursor", name: "Cursor", installed: true }, // c is taken by claude
    { key: "pi", name: "Pi", installed: false },
    { key: "x", installed: true },
    { key: "chat", name: "Chat", installed: true, agent: false },
  ]);
  assert.deepEqual(list.map((c) => c.id), ["terminal", "claude", "codex", "cursor", "x"]);
  const letters = list.map((c) => c.letter).filter(Boolean);
  assert.equal(new Set(letters).size, letters.length);
  assert.equal(list.find((c) => c.id === "cursor").letter, "");
  assert.equal(list.find((c) => c.id === "codex").letter, "x");
});

test("norm maps aliases", () => {
  assert.equal(norm("claude-code"), "claude");
  assert.equal(norm("antigravity"), "agy");
  assert.equal(norm("pi"), "pi");
});
