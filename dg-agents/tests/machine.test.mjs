import { test } from "node:test";
import assert from "node:assert/strict";
import { agentMachine, onMachine, nativeOn } from "../mods/dg-agents/machine.js";

const list = [{ address: "t7" }, { address: "vps/t7" }, { address: "vps/t8" }];

test("agentMachine reads the address prefix", () => {
  assert.equal(agentMachine("vps/t7"), "vps");
  assert.equal(agentMachine("t7"), "");
});

test("onMachine without a string returns the list unchanged", () => {
  assert.equal(onMachine(list, null), list);
  assert.equal(onMachine(list, undefined), list);
});

test("onMachine keeps the local agents for empty string", () => {
  assert.deepEqual(onMachine(list, ""), [{ address: "t7" }]);
});

test("onMachine keeps only the named machine", () => {
  assert.deepEqual(onMachine(list, "vps"), [{ address: "vps/t7" }, { address: "vps/t8" }]);
});

test("nativeOn prefixes keys with the machine", () => {
  const r = { agentId: "a" };
  assert.deepEqual(nativeOn({ t7: [r] }, "vps"), { "vps/t7": [r] });
});

test("nativeOn without a machine keeps the index", () => {
  const idx = { t7: [] };
  assert.equal(nativeOn(idx, ""), idx);
  assert.equal(nativeOn(idx, null), idx);
  assert.equal(nativeOn(idx, undefined), idx);
  assert.deepEqual(nativeOn(null, null), {});
});
