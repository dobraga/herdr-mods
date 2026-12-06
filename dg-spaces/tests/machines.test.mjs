import { test, expect } from "bun:test";
import { machineChoices, showMachinePicker, pickMachine, profilesFor } from "../mods/dg-spaces/machines.js";

test("nothing added: only this computer, no dropdown", () => {
  expect(machineChoices([], [])).toEqual([""]);
  expect(showMachinePicker(machineChoices([], []))).toBe(false);
});

test("spaces on this computer add no choice", () => {
  const c = machineChoices([], [{ machine: null }, { machine: null }]);
  expect(c).toEqual([""]);
  expect(showMachinePicker(c)).toBe(false);
});

test("one added machine shows the dropdown", () => {
  const c = machineChoices([{ name: "vps" }], []);
  expect(c).toEqual(["", "vps"]);
  expect(showMachinePicker(c)).toBe(true);
});

test("hc machines and space machines are merged, sorted, without duplicates", () => {
  expect(machineChoices([{ name: "b" }, { name: "a" }], [{ machine: "b" }, { machine: "c" }])).toEqual(["", "a", "b", "c"]);
});

test("an empty choice list shows no dropdown", () => {
  expect(showMachinePicker([])).toBe(false);
});

test("pickMachine keeps a known machine, else this computer", () => {
  expect(pickMachine("vps", ["", "vps"])).toBe("vps");
  expect(pickMachine("gone", ["", "vps"])).toBe("");
});

test("profilesFor: own list, else this computer's, else the defaults", () => {
  const L = [{ id: "l", name: "L" }], R = [{ id: "r", name: "R" }], D = [{ id: "d", name: "D" }];
  expect(profilesFor({ "": { profiles: L } }, "vps", D)).toBe(L);
  expect(profilesFor({ "": { profiles: L }, vps: { profiles: R } }, "vps", D)).toBe(R);
  expect(profilesFor({}, null, D)).toBe(D);
});
