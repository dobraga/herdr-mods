import { test, expect } from "bun:test";
import { machineChoices, showMachinePicker, pickMachine, profilesFor, machineSwitch, chipLabel } from "../mods/dg-spaces/machines.js";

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

const n = (k) => ["", ...Array.from({ length: k - 1 }, (_, i) => `m${i}`)];

test("machineSwitch: one machine is none whatever the setting", () => {
  for (const st of ["auto", "chips", "dropdown"]) expect(machineSwitch(st, [""])).toBe("none");
});

test("machineSwitch auto: chips with 2, dropdown with 3 and 4", () => {
  expect(machineSwitch("auto", n(2))).toBe("chips");
  expect(machineSwitch("auto", n(3))).toBe("dropdown");
  expect(machineSwitch("auto", n(4))).toBe("dropdown");
});

test("machineSwitch chips and dropdown are kept", () => {
  expect(machineSwitch("chips", n(5))).toBe("chips");
  expect(machineSwitch("dropdown", n(2))).toBe("dropdown");
});

test("machineSwitch: an unknown setting counts as auto", () => {
  for (const st of [undefined, "x"]) {
    expect(machineSwitch(st, n(2))).toBe("chips");
    expect(machineSwitch(st, n(3))).toBe("dropdown");
  }
});

test("chipLabel: Local, short names whole, long ones cut", () => {
  expect(chipLabel("")).toBe("Local");
  expect(chipLabel("server")).toBe("server");
  expect(chipLabel("production-box")).toBe("productio…");
  expect(chipLabel("0123456789")).toBe("0123456789");
});

import { foldedView, pickerElsewhere } from "../mods/dg-spaces/machines.js";

test("pickerElsewhere: a dg-nav block holding a picker", () => {
  const block = (content) => ({ id: "b", content });
  const foot = (props) => block({ mod: "dg-nav", props });
  expect(pickerElsewhere(null, "server")).toBe(false);
  expect(pickerElsewhere(foot({ part: "foot" }), "server")).toBe(false);
  expect(pickerElsewhere({ children: [{ children: [foot({ part: "foot", selector: true })] }] }, "server")).toBe(true);
  expect(pickerElsewhere({ children: [block({ mod: "dg-nav", props: { selector: true } })] }, "server")).toBe(true);
  expect(pickerElsewhere({ children: [block({ mod: "dg-spaces", props: { selector: true } })] }, "server")).toBe(false);
  expect(pickerElsewhere(foot({ part: "foot", selector: false }), "server")).toBe(false);
  // per-picker marks and the selector fallback
  expect(pickerElsewhere(foot({ part: "foot", selector: true }), "profile")).toBe(true);
  expect(pickerElsewhere(foot({ part: "foot", server: true }), "server")).toBe(true);
  expect(pickerElsewhere(foot({ part: "foot", server: true }), "profile")).toBe(false);
  expect(pickerElsewhere(foot({ part: "foot", selector: true, profile: false }), "profile")).toBe(false);
  expect(pickerElsewhere(foot({ part: "foot", selector: true, profile: false }), "server")).toBe(true);
});

test("foldedView manual: the stored state, whatever else", () => {
  for (const st of ["manual", undefined, "x"]) {
    expect(foldedView(st, true, false)).toBe(true);
    expect(foldedView(st, false, false)).toBe(false);
    expect(foldedView(st, undefined, false)).toBe(false);
  }
});

test("foldedView accordion: folded unless it holds the active space", () => {
  expect(foldedView("accordion", false, false)).toBe(true);
  expect(foldedView("accordion", true, false)).toBe(true);
  expect(foldedView("accordion", true, true)).toBe(false);
});
