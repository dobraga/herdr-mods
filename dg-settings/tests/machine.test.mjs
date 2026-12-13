import { test } from "node:test";
import assert from "node:assert/strict";
import { profilesOn, machineLabel, foldersOf } from "../mods/dg-settings/machine.js";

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

const FE = { profiles: [{ id: "a" }, { id: "b" }], list: [{ id: "1", name: "X", path: "~/x", profile: "b" }, { id: "2", path: "~/code/y/", profile: null }, { id: "3", path: "C:\\w\\z" }, { id: "4", name: "nopath", profile: "a" }] };

test("foldersOf lists a profile's folders; no-profile folders go to the first profile", () => {
  assert.deepEqual(foldersOf(FE, "b", "a"), [{ id: "1", name: "X", path: "~/x" }]);
  assert.deepEqual(foldersOf(FE, "a", "a"), [{ id: "2", name: "y", path: "~/code/y/" }, { id: "3", name: "z", path: "C:\\w\\z" }]);
});

test("foldersOf tolerates a missing entry, a bad list and an unknown profile", () => {
  assert.deepEqual(foldersOf(null, "a", "a"), []);
  assert.deepEqual(foldersOf({ list: "x" }, "a", "a"), []);
  assert.deepEqual(foldersOf(FE, "c", "a"), []);
});
