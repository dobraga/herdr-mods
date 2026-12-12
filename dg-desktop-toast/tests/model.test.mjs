import { test } from "node:test";
import assert from "node:assert/strict";
import { notifyArgs } from "../mods/dg-desktop-toast/model.js";

test("notifyArgs: urgency, expiry, text after --, null when empty", () => {
  assert.equal(notifyArgs({ title: " ", body: "" }, "/h"), null);
  const e = notifyArgs({ title: "-x", body: "b", level: "error" }, "/h");
  assert.ok(e.includes("--urgency=critical"));
  assert.ok(!e.some((a) => a.startsWith("--expire-time")));
  assert.deepEqual(e.slice(e.indexOf("--") + 1), ["-x", "b"]);
  assert.ok(notifyArgs({ body: "b", level: "success" }, "/h").includes("--expire-time=5000"));
  assert.equal(notifyArgs({ body: "b" }, "/h").at(-2), "Herdr");
});
