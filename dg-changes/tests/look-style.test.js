import { test, expect, mock } from "bun:test";

const store = {};
mock.module("gpui-kit", () => ({ div: () => null, svg: () => null }));
const calls = [];
const chain = () => {
  const self = new Proxy({}, {
    get: (_, name) => name === "when" ? (c, f) => (c && f(self), self) : (...args) => (calls.push([name, ...args]), self),
  });
  return self;
};
mock.module("gpui-base", () => ({ h_flex: () => null, v_flex: chain }));
mock.module("herdr", () => ({ shared: (k) => store[k] }));

const { styleOf, style, panel, surface } = await import("../mods/dg-changes/look.js");

test("defaults match today's numbers", () => {
  const s = styleOf(undefined);
  expect([s.corners, s.density, s.header]).toEqual(["soft", "default", "tile"]);
  expect([s.headerH, s.field, s.control]).toEqual([46, 28, 24]);
  expect([s.r(8), s.r(9)]).toEqual([8, 9]);
});

test("density, corners and header pick", () => {
  const c = styleOf({ density: "compact" });
  expect([c.headerH, c.field, c.control]).toEqual([38, 24, 20]);
  const f = styleOf({ density: "comfortable" });
  expect([f.headerH, f.field, f.control]).toEqual([52, 32, 28]);
  expect(styleOf({ corners: "square" }).r(8)).toBe(0);
  const r = styleOf({ corners: "round" });
  expect([r.r(8), r.r(9)]).toEqual([12, 14]);
  expect(styleOf({ header: "plain" }).header).toBe("plain");
});

test("style() follows the shared value", () => {
  expect(style().density).toBe("default");
  store["style.settings"] = { density: "compact" };
  expect(style().headerH).toBe(38);
  store["style.settings"] = { density: "comfortable" };
  expect(style().headerH).toBe(52);
  delete store["style.settings"];
});

test("unknown values fall back to the defaults", () => {
  const s = styleOf({ corners: "x", density: 3, header: null });
  expect([s.corners, s.density, s.header]).toEqual(["soft", "default", "tile"]);
  expect(styleOf({ corners: "toString" }).corners).toBe("soft");
  expect(styleOf({ density: "constructor" }).density).toBe("default");
});

const t = { background: "BG", chrome: "CH", surface: "SU", raised: "RA", border: "BO" };
const names = (cs) => cs.map((c) => c[0]);
const run = (...a) => { calls.length = 0; panel(...a); return calls.slice(); };
const has = (cs, ...c) => cs.some((x) => JSON.stringify(x) === JSON.stringify(c));

test("frame and surface default to card and background, and pick", () => {
  const s = styleOf(undefined);
  expect([s.frame, s.surface]).toEqual(["card", "background"]);
  const f = styleOf({ frame: "flat", surface: "raised" });
  expect([f.frame, f.surface]).toEqual(["flat", "raised"]);
});

test("panel() draws today's card with no settings", () => {
  const cs = run(t);
  expect(has(cs, "bg", "BG")).toBe(true);
  for (const n of ["border_l", "border_r", "border_t", "border_b"]) expect(has(cs, n, 1)).toBe(true);
  expect(has(cs, "rounded", 10)).toBe(true);
  expect(names(cs)).toContain("overflow_hidden");
  expect(run(t, { id: "x" })[0]).toEqual(["id", "x"]);
});

test("surface(t) follows the Surface setting", () => {
  store["style.settings"] = { surface: "chrome" };
  expect(surface(t)).toBe("CH");
  expect(has(run(t), "bg", "CH")).toBe(true);
  delete store["style.settings"];
});

test("flat frame has fill only", () => {
  store["style.settings"] = { frame: "flat" };
  const cs = run(t);
  expect(has(cs, "bg", "BG")).toBe(true);
  expect(names(cs).some((n) => n.startsWith("border_") || n.startsWith("rounded") || n === "overflow_hidden")).toBe(false);
  delete store["style.settings"];
});

test("parts draw one piece of a shared card", () => {
  const top = run(t, { part: "top" });
  expect(has(top, "rounded_t", 10)).toBe(true);
  expect(names(top)).toContain("border_t");
  expect(names(top)).not.toContain("border_b");
  const mid = run(t, { part: "middle" });
  for (const n of ["bg", "overflow_hidden", "border_l", "border_r", "border_color"]) expect(names(mid)).toContain(n);
  for (const n of ["border_t", "border_b", "border_1", "rounded", "rounded_t", "rounded_b"]) expect(names(mid)).not.toContain(n);
  const bot = run(t, { part: "bottom" });
  expect(has(bot, "rounded_b", 10)).toBe(true);
  expect(names(bot)).toContain("border_b");
  expect(names(bot)).not.toContain("border_t");
});

test("round corners scale the card radius; unknown frame and surface fall back", () => {
  store["style.settings"] = { corners: "round" };
  expect(has(run(t), "rounded", 15)).toBe(true);
  delete store["style.settings"];
  for (const v of ["x", "toString", 3]) {
    const s = styleOf({ frame: v, surface: v });
    expect([s.frame, s.surface]).toEqual(["card", "background"]);
  }
});
