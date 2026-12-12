import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChat, lastResponse, chatItems } from "../mods/dg-dashboard/chat.js";

const R = "─".repeat(40);
const screen = (lines) => lines.join("\n");

test("parseChat: you, agent and tool messages from a Claude Code screen", () => {
  const { messages } = parseChat(screen([
    "❯ fix the bug",
    "",
    "● Read(src/a.js)",
    "  ⎿  Read 10 lines",
    "● Found it.",
    "",
    "  It was the loop.",
    "✻ Churned for 3s",
    R, "❯ ", R, "  ? for shortcuts",
  ]));
  assert.deepEqual(messages, [
    { role: "you", text: "fix the bug" },
    { role: "tool", text: "Read(src/a.js)" },
    { role: "agent", text: "Found it.\n\nIt was the loop." },
  ]);
});

test("parseChat: the input box and its draft are not a message", () => {
  const { messages, tail } = parseChat(screen(["● Done.", R, "❯ half typed draft", R, "  footer"]));
  assert.deepEqual(messages, [{ role: "agent", text: "Done." }]);
  assert.ok(!tail.includes("draft"));
});

test("parseChat: tool output after ⎿ is dropped", () => {
  const { messages } = parseChat(screen(["● Here is the result", "  ⎿  line one", "     line two", "  more", "● Next"]));
  assert.deepEqual(messages, [{ role: "agent", text: "Here is the result" }, { role: "agent", text: "Next" }]);
});

test("parseChat: a screen with no markers gives no messages and its tail", () => {
  const out = parseChat("\nplain line 1\nplain line 2\n\n");
  assert.deepEqual(out, { messages: [], tail: "plain line 1\nplain line 2" });
  assert.deepEqual(parseChat(""), { messages: [], tail: "" });
});

test("lastResponse: the last agent message; none gives empty", () => {
  assert.equal(lastResponse([{ role: "agent", text: "a" }, { role: "you", text: "b" }, { role: "agent", text: "c" }, { role: "tool", text: "d" }]), "c");
  assert.equal(lastResponse([{ role: "you", text: "x" }]), "");
  assert.equal(lastResponse(undefined), "");
});

test("chatItems: consecutive tool messages become one group; you and agent messages stay apart", () => {
  const items = chatItems([
    { role: "you", text: "go" }, { role: "tool", text: "Read(a)" }, { role: "tool", text: "Edit(b)" },
    { role: "agent", text: "done" }, { role: "tool", text: "Bash(c)" },
  ]);
  assert.deepEqual(items, [
    { kind: "you", text: "go" }, { kind: "tools", lines: ["Read(a)", "Edit(b)"] },
    { kind: "agent", text: "done" }, { kind: "tools", lines: ["Bash(c)"] },
  ]);
  assert.deepEqual(chatItems(undefined), []);
  assert.deepEqual(chatItems("x"), []);
});
