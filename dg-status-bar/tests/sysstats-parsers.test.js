import { test, expect } from "bun:test";
import { fmtRate, parseMeminfo, parseProcStat, parseProcNetDev, parseDf, pollDelay } from "../mods/dg-status-bar/sysstats.js";

test("fmtRate picks a unit and never goes negative", () => {
  expect(fmtRate(0)).toBe("0");
  expect(fmtRate(1536)).toBe("1.5K");
  expect(fmtRate(5 * 1024 * 1024)).toBe("5.2M");
  expect(fmtRate(-1)).toBe("0");
});

test("parseMeminfo gives used percent, null without MemAvailable", () => {
  expect(parseMeminfo("MemTotal: 1000 kB\nMemAvailable: 250 kB\nSwapTotal: 100 kB\nSwapFree: 40 kB\n")).toBe(75);
  expect(parseMeminfo("MemTotal: 1000 kB\n")).toBeNull();
});

test("parseProcStat / parseProcNetDev / parseDf", () => {
  expect(parseProcStat("cpu  100 0 100 800 0 0 0 0 0 0\n")).toEqual({ idle: 800, total: 1000 });
  const net = "Inter-|   Receive\n face |bytes\n  lo: 100 0 0 0 0 0 0 0 100 0 0 0 0 0 0 0\neth0: 5000 1 0 0 0 0 0 0 7000 1 0 0 0 0 0 0\n";
  expect(parseProcNetDev(net)).toEqual({ rx: 5000, tx: 7000 }); // loopback is not traffic
  expect(parseDf("Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/sda1 1000 400 600 40% /\n")).toBe(40);
});

test("pollDelay backs off and is capped", () => {
  expect(pollDelay(0, 1000)).toBe(1000);
  expect(pollDelay(3, 1000)).toBe(8000);
  expect(pollDelay(30, 1000)).toBe(300000);
});

test("applySettings survives null/array JSON and does not read null or '' as a 0 threshold", async () => {
  const { applySettings, cfg } = await import("../mods/dg-status-bar/usage-settings.js");
  for (const raw of ["null", "5", "[]", "{", ""]) { applySettings(raw); expect(cfg.warn).toBe(60); expect(cfg.critical).toBe(90); }
  applySettings('{"warn":null,"critical":"","ctxWarn":null}');
  expect([cfg.warn, cfg.critical, cfg.ctxWarn]).toEqual([60, 90, 60]);
  applySettings('{"warn":50,"critical":80}');
  expect([cfg.warn, cfg.critical]).toEqual([50, 80]);
});

import { parseNvidiaSmi as _pn, parseLoad as _pl } from "../mods/dg-status-bar/sysstats.js";
test("parseNvidiaSmi: [N/A] memory is null, not NaN", () => {
  const g = _pn("5, [N/A], 8192, 40");
  expect(g.memUsed).toBeNull();
  expect(g.memTotal).toBeNull();
  expect(g.util).toBe(5);
  expect(_pn("5, 100, 8192, 40").memUsed).toBe(100 * 2 ** 20);
});
