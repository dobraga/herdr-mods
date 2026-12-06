import { test } from "node:test";
import assert from "node:assert/strict";
import { profileOf, forMachine } from "../mods/dg-inbox/items.js";

const sf = {
  "": { of: { "4": "g1" }, list: [{ id: "g1", profile: "personal" }] },
  vps: { of: { "4": "f1" }, list: [{ id: "f1", profile: "work" }] },
};
const src = {
  agents: [{ address: "t1" }, { address: "vps/t7" }],
  asks: [{ address: "t1" }, { address: "vps/t7" }],
  runs: [{ run_id: 1 }],
  notifs: [{ id: "a" }, { id: "b", machine: "" }, { id: "c", machine: "vps" }],
};

test("profileOf reads the space's own machine entry", () => {
  assert.equal(profileOf({ id: "vps/4" }, sf), "work");
  assert.equal(profileOf({ id: "4" }, sf), "personal");
});
test("forMachine null is no filter", () => assert.deepEqual(forMachine(src, null), src));
test("forMachine remote", () => {
  const r = forMachine(src, "vps");
  assert.deepEqual(r.agents, [{ address: "vps/t7" }]);
  assert.deepEqual(r.asks, [{ address: "vps/t7" }]);
  assert.deepEqual(r.runs, src.runs);
  assert.deepEqual(r.notifs, [{ id: "c", machine: "vps" }]);
});
test("forMachine local", () => {
  const r = forMachine(src, "");
  assert.deepEqual(r.agents, [{ address: "t1" }]);
  assert.deepEqual(r.asks, [{ address: "t1" }]);
  assert.deepEqual(r.runs, src.runs);
  assert.deepEqual(r.notifs, [{ id: "a" }, { id: "b", machine: "" }]);
});
