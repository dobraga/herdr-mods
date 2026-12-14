import { test, expect } from "bun:test";
import { slotOf, usageFor, agentsOn, machineLabel } from "../mods/dg-usage/machine.js";

test("slotOf: one state per machine, created empty", () => {
  const slots = {};
  const a = slotOf(slots, null);
  expect(slotOf(slots, null)).toBe(a);
  expect(slotOf(slots, undefined)).toBe(a);
  const b = slotOf(slots, "pc");
  expect(b).not.toBe(a);
  expect(slotOf(slots, "pc")).toBe(b);
  expect(a).toEqual({
    ledger: null, scanAt: 0, scanning: false, rescan: false, scanError: null,
    agy: { rows: null, okAt: 0, error: null, missing: false }, agyAt: 0, agyBusy: false, names: {}, home: null,
  });
  a.scanning = true;
  expect(b.scanning).toBe(false);
  expect(Object.keys(slots)).toEqual(["", "pc"]);
});

test("usageFor: status bar data of another machine is dropped", () => {
  const ud = { machine: "pc", claude: 1 };
  expect(usageFor(ud, "pc")).toBe(ud);
  expect(usageFor(ud, null)).toEqual({});
  expect(usageFor(ud, "other")).toEqual({});
  const local = { machine: "", claude: 1 };
  expect(usageFor(local, null)).toBe(local);
  const untagged = { claude: 1 };
  expect(usageFor(untagged, null)).toBe(untagged);
  expect(usageFor(untagged, "pc")).toEqual({});
});

test("agentsOn: this computer keeps addresses without a machine prefix", () => {
  const list = [{ address: "t1" }, { address: "pc/t1" }, { address: "pcx/t1" }];
  expect(agentsOn(list, null).map((a) => a.address)).toEqual(["t1"]);
  expect(agentsOn(list, "pc").map((a) => a.address)).toEqual(["pc/t1"]);
  expect(agentsOn(undefined, "pc")).toEqual([]);
});

test("machineLabel: this computer and a named machine", () => {
  expect(machineLabel(null)).toBe("this computer");
  expect(machineLabel(undefined)).toBe("this computer");
  expect(machineLabel("pc")).toBe("pc");
});
