import { test } from "node:test";
import assert from "node:assert/strict";
import { busyStatus, withShells } from "../mods/dg-agents/busy.js";

test("busyStatus lifts idle/done to working for running shells but never blocked", () => {
  assert.equal(busyStatus("idle", 1), "working");
  assert.equal(busyStatus("done", 2), "working");
  assert.equal(busyStatus("working", 0), "working");
  assert.equal(busyStatus("blocked", 3), "blocked");
  assert.equal(busyStatus("idle", 0), "idle");
});

test("withShells overlays busy terminals without mutating the input", () => {
  const list = [
    { address: "t1", status: "idle" },
    { address: "t2", status: "done" },
    { address: "t3", status: "blocked" },
    { address: "t4", status: "working" },
    { address: "t5", status: "idle" },
  ];
  const out = withShells(list, { t1: 1, t2: 2, t3: 1, t4: 1 });
  assert.deepEqual(out.map((a) => [a.address, a.status]), [
    ["t1", "working"],
    ["t2", "working"],
    ["t3", "blocked"],
    ["t4", "working"],
    ["t5", "idle"],
  ]);
  assert.equal(list[0].status, "idle");
  assert.equal(out[0] === list[0], false);
  assert.equal(out[3] === list[3], true);
});

test("withShells tolerates missing inputs", () => {
  const list = [{ address: "t1", status: "idle" }];
  assert.equal(withShells(list, undefined), list);
  assert.equal(withShells(list, null), list);
  assert.deepEqual(withShells(undefined, { t1: 1 }), []);
});
