import { test } from "node:test";
import assert from "node:assert/strict";
import { INTERVALS, portsSettings, parsePortsSettings } from "../mods/dg-ports/settings.js";

test("portsSettings: defaults, kept values and the interval fallback", () => {
  assert.deepEqual(portsSettings(null), { enabled: true, interval: 4, ignore: [] });
  assert.deepEqual(portsSettings({ enabled: false, interval: 10, ignore: [] }), { enabled: false, interval: 10, ignore: [] });
  assert.equal(portsSettings({ interval: 3 }).interval, 4);
  assert.deepEqual(INTERVALS, [2, 4, 10]);
});

test("parsePortsSettings: bad text gives the defaults", () => {
  assert.deepEqual(parsePortsSettings("not json"), { enabled: true, interval: 4, ignore: [] });
  assert.deepEqual(parsePortsSettings(null), { enabled: true, interval: 4, ignore: [] });
  assert.deepEqual(parsePortsSettings('{"enabled":false,"interval":2}'), { enabled: false, interval: 2, ignore: [] });
});

test("portsSettings: ignore keeps trimmed unique strings", () => {
  assert.deepEqual(portsSettings({ ignore: [" Armoury ", "riot", "riot", "", 5] }).ignore, ["Armoury", "riot", "5"]);
  assert.deepEqual(portsSettings({ ignore: "x" }).ignore, []);
});
