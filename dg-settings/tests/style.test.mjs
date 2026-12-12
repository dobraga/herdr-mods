import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { cleanStyle, THEMES, themeOf, isHex, parseSettingsText, withAccent, NAV_ITEMS, cleanNavHidden, toggleNavHidden } from "../mods/dg-settings/style.js";
import { ITEMS } from "../../dg-nav/mods/dg-nav/nav.js";

test("cleanStyle keeps the three valid keys and drops the rest", () => {
  assert.deepEqual(cleanStyle({ corners: "round", density: "compact", header: "plain", x: 1 }), { corners: "round", density: "compact", header: "plain" });
  assert.deepEqual(cleanStyle({ corners: "bad" }), {});
  assert.deepEqual(cleanStyle(null), {});
  assert.deepEqual(cleanStyle({ corners: "toString" }), {});
});

test("isHex", () => {
  assert.equal(isHex("#A1b2C3"), true);
  for (const s of ["ff8800", "#fff", "", null]) assert.equal(isHex(s), false);
});

test("withAccent sets, keeps other keys, removes, and does not mutate", () => {
  const a = { font: "Geist" };
  assert.deepEqual(withAccent(a, "#ff8800"), { font: "Geist", colors: { accent: "#ff8800" } });
  assert.deepEqual(a, { font: "Geist" });
  const b = { colors: { accent: "#111111", ansi1: "#222222" } };
  assert.deepEqual(withAccent(b, null), { colors: { ansi1: "#222222" } });
  assert.equal(b.colors.accent, "#111111");
  assert.deepEqual(withAccent({ colors: { accent: "#111111" }, zoom: 1 }, null), { zoom: 1 });
  assert.deepEqual(withAccent({}, null), {});
});

test("parseSettingsText", () => {
  assert.deepEqual(parseSettingsText(""), { ok: true, value: {} });
  assert.deepEqual(parseSettingsText("  \n"), { ok: true, value: {} });
  assert.deepEqual(parseSettingsText('{"a":1}'), { ok: true, value: { a: 1 } });
  for (const s of ["{bad", "[1]", "3", "null"]) assert.deepEqual(parseSettingsText(s), { ok: false });
});

test("cleanStyle keeps valid frame and surface, drops the rest", () => {
  assert.deepEqual(cleanStyle({ frame: "flat", surface: "raised" }), { frame: "flat", surface: "raised" });
  assert.deepEqual(cleanStyle({ frame: "box", surface: "#ff0000" }), {});
  assert.deepEqual(cleanStyle({ surface: "canvas" }), {});
  assert.deepEqual(cleanStyle({ frame: "toString", surface: "toString" }), {});
});

test("NAV_ITEMS matches dg-nav ITEMS", () => {
  assert.deepEqual(NAV_ITEMS, ITEMS.map(({ id, label, key }) => ({ id, label, key })));
});

test("cleanNavHidden", () => {
  assert.deepEqual(cleanNavHidden(["usage", "files", "usage", "settings"]), ["files", "usage"]);
  assert.deepEqual(cleanNavHidden("x"), []);
  assert.deepEqual(cleanNavHidden(null), []);
});

test("toggleNavHidden", () => {
  assert.deepEqual(toggleNavHidden([], "skills"), ["skills"]);
  assert.deepEqual(toggleNavHidden(["skills"], "skills"), []);
  assert.deepEqual(toggleNavHidden(["usage", "nope"], "nope"), ["usage"]);
  assert.deepEqual(toggleNavHidden(["usage"], "files"), ["files", "usage"]);
});

test("cleanStyle keeps navHidden", () => {
  assert.deepEqual(cleanStyle({ navHidden: ["git"], corners: "round" }), { corners: "round", navHidden: ["git"] });
  assert.deepEqual(cleanStyle({ navHidden: [] }), {});
});

test("STYLE_KEYS lists exactly the keys cleanStyle can produce", async () => {
  const { cleanStyle, STYLE_KEYS } = await import("../mods/dg-settings/style.js");
  const full = cleanStyle({ corners: "round", density: "compact", header: "none", frame: "none", surface: "flat", navHidden: ["inbox"], extra: 1 });
  for (const k of Object.keys(full)) assert.ok(STYLE_KEYS.includes(k), k);
  assert.ok(!STYLE_KEYS.includes("extra"));
});

test("themeOf recognises each preset and ignores extra keys", () => {
  assert.equal(themeOf(THEMES.workbench), "workbench");
  assert.equal(themeOf(THEMES.herdr), "herdr");
  assert.equal(themeOf({ ...THEMES.herdr, navHidden: ["git"] }), "herdr");
});

test("themeOf gives null for a changed row or no style; presets are valid", () => {
  assert.equal(themeOf({ ...THEMES.workbench, corners: "round" }), null);
  assert.equal(themeOf(null), null);
  assert.equal(themeOf(undefined), null);
  assert.deepEqual(cleanStyle(THEMES.workbench), THEMES.workbench);
  assert.deepEqual(cleanStyle(THEMES.herdr), THEMES.herdr);
});

test("THEMES.workbench equals the look.js defaults", () => {
  const src = readFileSync(new URL("../../dg-changes/mods/dg-changes/look.js", import.meta.url), "utf8");
  for (const key of Object.keys(THEMES.workbench)) {
    const m = new RegExp('\\? o\\.' + key + ' : "([a-z]+)"').exec(src);
    assert.ok(m, "look.js default for " + key);
    assert.equal(m[1], THEMES.workbench[key]);
  }
});
