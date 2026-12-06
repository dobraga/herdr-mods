import { test, expect } from "bun:test";
import { machineOn, machineEnv, agentsOn } from "../mods/dg-status-bar/machine-env.js";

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
