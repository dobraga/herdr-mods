import { test } from "node:test";
import assert from "node:assert/strict";
import { profilesOn, machineLabel } from "../mods/dg-settings/machine.js";

const L = [{ id: "a", name: "A" }];
const R = [{ id: "r", name: "R" }];
const D = [{ id: "d", name: "D" }];

test("profilesOn copies this computer's list for a machine without one", () => {
  const sf = { "": { profiles: L } };
  const out = profilesOn(sf, "vps", D);
  assert.deepEqual(out, L);
  assert.notEqual(out, L);
  assert.notEqual(out[0], L[0]);
});

test("profilesOn prefers the machine's own list and ignores an empty one", () => {
  assert.deepEqual(profilesOn({ "": { profiles: L }, vps: { profiles: R } }, "vps", D), R);
  assert.deepEqual(profilesOn({ "": { profiles: L }, vps: { profiles: [] } }, "vps", D), L);
});

test("profilesOn gives the defaults when nothing is stored", () => {
  assert.deepEqual(profilesOn({}, null, D), D);
  assert.deepEqual(profilesOn(undefined, "vps", D), D);
});

test("machineLabel names this computer for no machine", () => {
  assert.equal(machineLabel(null), "This computer");
  assert.equal(machineLabel(""), "This computer");
  assert.equal(machineLabel("vps"), "vps");
});
