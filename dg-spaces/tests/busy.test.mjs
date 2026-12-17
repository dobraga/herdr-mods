import { test } from "node:test";
import assert from "node:assert/strict";
import { busyStatus } from "../mods/dg-spaces/busy.js";

test("busyStatus lifts idle/done/null to working for running shells but keeps blocked", () => {
  assert.equal(busyStatus("idle", 1), "working");
  assert.equal(busyStatus("done", 2), "working");
  assert.equal(busyStatus(null, 1), "working");
  assert.equal(busyStatus("working", 0), "working");
  assert.equal(busyStatus("blocked", 1), "blocked");
  assert.equal(busyStatus("idle", 0), "idle");
});
