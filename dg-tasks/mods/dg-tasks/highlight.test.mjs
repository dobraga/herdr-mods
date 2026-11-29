import { test } from "node:test";
import assert from "node:assert/strict";
import { highlight } from "./highlight.js";

const kinds = (s) => highlight(s)[0].map((t) => `${t.kind}:${t.text.trim()}`);

test("colors commands, flags, strings, vars, operators", () => {
  assert.deepEqual(kinds(`grep -q "a b" $X | wc -l`), ["cmd:grep", "flag:-q", "string:\"a b\"", "var:$X", "op:|", "cmd:wc", "flag:-l"]);
});
test("redirect and comment", () => {
  assert.deepEqual(kinds("ls 2>/dev/null # hi"), ["cmd:ls", "op:2>", "plain:/dev/null", "comment:# hi"]);
});
test("keeps text intact and splits lines", () => {
  const s = "a  b\n  c;d";
  assert.equal(highlight(s).map((l) => l.map((t) => t.text).join("")).join("\n"), s);
});
