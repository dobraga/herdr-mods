import { test, expect } from "bun:test";
import { buildSignals, usageWindows } from "../mods/dg-status-bar/signals.js";

const cfg = { colorMode: "pace", warn: 60, critical: 90 };
const inHours = (h) => new Date(Date.now() + h * 3600000).toISOString();

test("claude windows get a pace and a level", () => {
  const data = { claude: { fiveHour: { utilization: 94, resets_at: inHours(3) }, sevenDay: { utilization: 20, resets_at: inHours(100) } } };
  const s = buildSignals(data, cfg, null, "vps", 123);
  expect(s.machine).toBe("vps");
  expect(s.at).toBe(123);
  expect(s.usage.map((u) => u.label)).toEqual(["Claude 5h", "Claude 7d"]);
  expect(s.usage[0]).toMatchObject({ pct: 94, level: "critical" });
  expect(s.usage[0].pace).toBe(40);
  expect(s.usage[1].level).toBe("ok");
});

test("threshold mode ignores the pace", () => {
  const data = { claude: { fiveHour: { utilization: 70, resets_at: inHours(4.9) } } };
  expect(buildSignals(data, { ...cfg, colorMode: "threshold" }, null, "", 1).usage[0].level).toBe("warn");
});

test("agy takes the worst group per window; opencode go windows are listed", () => {
  const data = {
    agy: { groups: [{ name: "a", buckets: [{ window: "5h", remainingPct: 80, resetTime: inHours(2) }] }, { name: "b", buckets: [{ window: "5h", remainingPct: 10, resetTime: inHours(2) }] }] },
    opencode: { go: { rolling: { percent: 30, resetsAt: inHours(1) }, weekly: { percent: 5, resetsAt: inHours(50) } } },
  };
  const u = usageWindows(data);
  expect(u.find((x) => x.label === "Antigravity 5h").pct).toBe(90);
  expect(u.map((x) => x.label)).toEqual(["Antigravity 5h", "OpenCode 5h", "OpenCode W"]);
});

test("disk passes through, junk becomes null; no data gives empty usage", () => {
  expect(buildSignals(undefined, cfg, { free: 5, total: 10 }, null, 1)).toEqual({ machine: "", usage: [], disk: { free: 5, total: 10 }, at: 1 });
  expect(buildSignals({}, cfg, { free: NaN, total: 10 }, "", 1).disk).toBeNull();
  expect(buildSignals({}, cfg, { free: 1, total: 0 }, "", 1).disk).toBeNull();
});
