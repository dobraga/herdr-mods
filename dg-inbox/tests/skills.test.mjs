import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMarker, parseMaintenanceLog, skillItems, newSkillItems, buildItems, normalizeSettings, rank, DEFAULT_SETTINGS } from "../mods/dg-inbox/items.js";

const NOW = Date.parse("2026-11-29T12:00:00Z");
const marker = (o = {}) => JSON.stringify({ v: 1, tool: "claude", session: "s1", cwd: "/home/u/src/proj", calls: 42, corrections: 2, why: "a long stretch of work", at: "2026-11-29T10:00:00+00:00", ...o });

test("parseMarker reads a marker and rejects malformed ones", () => {
  const m = parseMarker(marker());
  assert.equal(m.tool, "claude");
  assert.equal(m.calls, 42);
  assert.equal(m.at, Date.parse("2026-11-29T10:00:00Z"));
  for (const bad of ["", "nope", "[]", "null", marker({ at: "x" }), marker({ session: "" }), JSON.stringify({ tool: "agy" })]) assert.equal(parseMarker(bad), null);
});

test("parseMaintenanceLog keeps valid lines only", () => {
  const text = [
    '{"at":"2026-11-29T09:00:00Z","event":"check","stale":[],"archive_due":["a"],"doctor_fail":0}',
    "garbage", "", '{"event":"check"}', '{"at":"bad","event":"check"}', '{"at":"2026-11-29T09:01:00Z","event":"pin","name":"x"}',
  ].join("\n");
  const log = parseMaintenanceLog(text);
  assert.deepEqual(log.map((e) => e.event), ["check", "pin"]);
  assert.equal(parseMaintenanceLog(null).length, 0);
});

test("a marker becomes a SKILL-EVOLVE row in REVIEW", () => {
  const [r] = skillItems({ markers: [parseMarker(marker())], now: NOW });
  assert.equal(r.kind, "SKILL-EVOLVE");
  assert.equal(r.section, 1);
  assert.equal(r.group, "skills");
  assert.equal(r.title, "proj · claude");
  assert.equal(r.body, "42 tool calls, 2 corrections since the last review: run /skill-evolve");
  assert.equal(r.key, `skill-claude:s1:${Date.parse("2026-11-29T10:00:00Z")}`);
});

test("log events: archive_due, auto archive, doctor failures; others ignored", () => {
  const log = parseMaintenanceLog([
    '{"at":"2026-11-29T09:00:00Z","event":"check","stale":["z"],"archive_due":["a","b"],"doctor_fail":3}',
    '{"at":"2026-11-29T09:01:00Z","event":"check","stale":[],"archive_due":[],"doctor_fail":0}',
    '{"at":"2026-11-29T09:02:00Z","event":"archive","auto":true,"moved":[{"name":"a","id":"i1"},{"name":"b","id":"i2"}]}',
    '{"at":"2026-11-29T09:03:00Z","event":"archive","auto":false,"moved":[{"name":"c","id":"i3"}]}',
    '{"at":"2026-11-29T09:04:00Z","event":"archive","auto":true,"moved":[]}',
    '{"at":"2026-11-29T09:05:00Z","event":"restore","id":"i1","name":"a"}',
  ].join("\n"));
  const rows = skillItems({ log, now: NOW });
  assert.deepEqual(rows.map((r) => r.body).sort(), [
    "2 skills ready to archive: a, b",
    "Auto-archived a, b. Restore: Skills > Archived, or `skill_usage.py restore <id>`",
    "Skill doctor: 3 failing",
  ].sort());
  assert.ok(rows.every((r) => r.kind === "SKILLS" && r.section === 1));
  assert.equal(skillItems({ log: parseMaintenanceLog('{"at":"2026-11-29T09:00:00Z","event":"check","archive_due":["a"]}'), now: NOW })[0].body, "1 skill ready to archive: a");
});

test("retention drops old markers and log lines", () => {
  const old = new Date(NOW - 15 * 86_400_000).toISOString();
  const fresh = new Date(NOW - 13 * 86_400_000).toISOString();
  const markers = [parseMarker(marker({ at: old, session: "o" })), parseMarker(marker({ at: fresh, session: "f" }))];
  const log = parseMaintenanceLog(`{"at":"${old}","event":"check","archive_due":["a"]}`);
  const rows = skillItems({ markers, log, now: NOW, retentionDays: 14 });
  assert.deepEqual(rows.map((r) => r.key.split(":")[1]), ["f"]);
  assert.equal(skillItems({ markers, now: NOW, retentionDays: 30 }).length, 2);
});

test("ids are unique; missing input is empty", () => {
  const m = parseMarker(marker());
  assert.equal(skillItems({ markers: [m, m], now: NOW }).length, 1);
  assert.equal(skillItems({ markers: [m, { ...m, session: "s2" }], now: NOW }).length, 2);
  assert.deepEqual(skillItems(), []);
});

test("buildItems: skills rows follow sources.skills, and the setting defaults on", () => {
  assert.equal(DEFAULT_SETTINGS.sources.skills, true);
  assert.equal(normalizeSettings({}).sources.skills, true);
  assert.equal(normalizeSettings({ sources: { skills: false } }).sources.skills, false);
  const skills = skillItems({ markers: [parseMarker(marker())], now: NOW });
  const on = buildItems({ skills, settings: normalizeSettings({}), state: {} });
  assert.equal(on.length, 1);
  assert.equal(rank(on, { filter: "skills" }).length, 1);
  assert.equal(buildItems({ skills, settings: normalizeSettings({ sources: { skills: false } }), state: {} }).length, 0);
});

test("toasts: never on the first scan, never when notify is off, only new rows after", () => {
  const rows = skillItems({ markers: [parseMarker(marker()), parseMarker(marker({ session: "s2" }))], now: NOW });
  assert.deepEqual(newSkillItems(null, rows, "asks"), []);
  assert.deepEqual(newSkillItems(new Set(), rows, "off"), []);
  assert.equal(newSkillItems(new Set(), rows, "asks").length, 2);
  assert.deepEqual(newSkillItems(new Set([rows[0].key]), rows, "all").map((i) => i.key), [rows[1].key]);
});
