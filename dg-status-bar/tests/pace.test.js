import { test, expect } from "bun:test";
import { WINDOW_MS, PACE_MARGIN, paceOf, paceLevel } from "../mods/dg-status-bar/pace.js";
import { WINDOW_MS as SEG_WINDOW_MS, paceOf as segPaceOf } from "../mods/dg-status-bar/segments/usage.js";
import { cfg, usageColor, PACE_MARGIN as SET_MARGIN } from "../mods/dg-status-bar/usage-settings.js";

const T = { warn: 60, critical: 90 };

test("pace mode: ok at or below the tick, warn above it, critical 15+ above it or at 90%+", () => {
  const o = { colorMode: "pace", ...T };
  expect(paceLevel(40, 40, o)).toBe("ok");
  expect(paceLevel(41, 40, o)).toBe("warn");
  expect(paceLevel(55, 40, o)).toBe("warn");
  expect(paceLevel(56, 40, o)).toBe("critical");
  expect(paceLevel(90, 99, o)).toBe("critical");
  // The fixed thresholds play no part while the pace is known.
  expect(paceLevel(70, 80, { colorMode: "pace", warn: 10, critical: 20 })).toBe("ok");
});

test("threshold mode uses warn and critical, whatever the pace", () => {
  const o = { colorMode: "threshold", ...T };
  expect(paceLevel(59, 0, o)).toBe("ok");
  expect(paceLevel(60, 99, o)).toBe("warn");
  expect(paceLevel(90, 99, o)).toBe("critical");
});

test("pace == null falls back to the thresholds", () => {
  const o = { colorMode: "pace", ...T };
  expect(paceLevel(10, null, o)).toBe("ok");
  expect(paceLevel(65, null, o)).toBe("warn");
  expect(paceLevel(95, undefined, o)).toBe("critical");
});

test("paceOf: elapsed percent of the window, null when unknown or out of range", () => {
  const H = 3600000;
  const reset = new Date(Date.now() + 2.5 * H).toISOString();
  expect(paceOf(reset, WINDOW_MS["5h"])).toBe(50);
  expect(paceOf(null, WINDOW_MS["5h"])).toBe(null);
  expect(paceOf(new Date(Date.now() - H).toISOString(), WINDOW_MS["5h"])).toBe(null);
  expect(paceOf(new Date(Date.now() + 6 * H).toISOString(), WINDOW_MS["5h"])).toBe(null);
  expect(PACE_MARGIN).toBe(15);
});

test("segments/usage.js and usage-settings.js re-export the pace.js values", () => {
  expect(SEG_WINDOW_MS).toBe(WINDOW_MS);
  expect(segPaceOf).toBe(paceOf);
  expect(SET_MARGIN).toBe(PACE_MARGIN);
});

test("usageColor maps the level to the theme colour, as before", () => {
  const t = { ansi1: "red", blocked: "amber" };
  const saved = { ...cfg };
  try {
    Object.assign(cfg, { colorMode: "pace", warn: 60, critical: 90 });
    expect(usageColor(30, 40, t, "ok")).toBe("ok");
    expect(usageColor(45, 40, t, "ok")).toBe("amber");
    expect(usageColor(91, 95, t, "ok")).toBe("red");
    Object.assign(cfg, { colorMode: "threshold" });
    expect(usageColor(61, 99, t, "ok")).toBe("amber");
  } finally {
    Object.assign(cfg, saved);
  }
});
