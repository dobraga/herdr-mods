import { test, expect } from "bun:test";
import { machineOn, machineEnv, agentsOn, forgeStale, forgeFailure } from "../mods/dg-status-bar/machine-env.js";

test("machineOn: only a non-empty string selects a machine", () => {
  expect(machineOn(null)).toBeNull();
  expect(machineOn("")).toBeNull();
  expect(machineOn(undefined)).toBeNull();
  expect(machineOn("vps")).toBe("vps");
});

test("machineEnv: unchanged without a machine, passes { on } with one", async () => {
  const calls = [];
  const env = { mac: true, exec: async (c, a, o) => (calls.push(["exec", c, a, o]), { code: 0 }), readTextFile: async (p, o) => (calls.push(["read", p, o]), "x") };
  expect(machineEnv(env, null, false)).toBe(env);
  const m = machineEnv(env, "vps", false);
  expect(m.mac).toBe(false);
  await m.exec("uptime", [], { timeout: 1 });
  await m.readTextFile("/p");
  expect(calls[0]).toEqual(["exec", "uptime", [], { timeout: 1, on: "vps" }]);
  expect(calls[1]).toEqual(["read", "/p", { on: "vps" }]);
});

test("agentsOn: filters by address prefix, unchanged without a selection", () => {
  const list = [{ address: "t7" }, { address: "vps/t7" }, { address: "vps/t8" }];
  expect(agentsOn(list, null)).toBe(list);
  expect(agentsOn(list, undefined)).toBe(list);
  expect(agentsOn(list, "")).toEqual([{ address: "t7" }]);
  expect(agentsOn(list, "vps")).toEqual([{ address: "vps/t7" }, { address: "vps/t8" }]);
});

test("forgeStale: compares the state's machine with the chosen one", () => {
  expect(forgeStale(null, "vps")).toBe(false);
  expect(forgeStale({}, null)).toBe(false);
  expect(forgeStale({ machine: "" }, "vps")).toBe(true);
  expect(forgeStale({ machine: "vps" }, "vps")).toBe(false);
});

test("forgeFailure: empty state tagged with the machine and the error", () => {
  const f = forgeFailure("vps", "boom", { pollIntervalSec: 30 });
  expect(f.machine).toBe("vps");
  expect(f.helperError).toBe("boom");
  expect(f.pollIntervalSec).toBe(30);
  expect(f.prs).toEqual([]);
  const g = forgeFailure(null, "", null);
  expect(g.machine).toBe("");
  expect(g.helperError).toBe("forge-helper failed");
  expect(g.pollIntervalSec).toBe(90);
});
