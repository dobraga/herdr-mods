import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseReport, parseDoctor, parsePrune, parseLog, logLine, lastLines, ageLabel, lastCheck, matchSkill, badge, triggerText, actions, archiveClick, doctorView, stateCounts, passesFilter, archivedRows, maintenanceView } from "../mods/dg-skills/usage.js";

const NOW = Date.parse("2026-11-29T12:00:00Z");
const DAY = 86400000;
const iso = (d) => new Date(NOW - d * DAY).toISOString();
const REPORT = JSON.stringify({
  v: 1, skills_dir: "/h/dot/skills/", generated_at: iso(0), stale_days: 30, archive_days: 60, auto_archive: true,
  skills: [
    { name: "a", uses: 3, last_used: iso(2), first_seen: iso(50), age_days: 2, state: "active" },
    { name: "b", uses: 0, last_used: null, first_seen: iso(40), age_days: 40, state: "stale" },
    { name: "c", uses: 1, last_used: iso(90), first_seen: iso(99), age_days: 90, state: "archive" },
    { name: "d", uses: 9, last_used: iso(1), first_seen: iso(99), age_days: 1, state: "pinned" },
    { name: "e", uses: 2, last_used: iso(5), first_seen: iso(99), age_days: 5, state: "scheduled" },
    { name: "weird", uses: -4, state: "bogus" },
    { uses: 1 }, null,
  ],
  trash: [
    { id: "20260101T000000Z/old", name: "old", archived_at: "2026-01-01T00:00:00Z" },
    { id: "20260601T000000Z/new", name: "new", archived_at: "2026-06-01T00:00:00Z" },
    { name: "noid" },
  ],
});

test("parseReport: shape, normalisation, junk entries dropped", () => {
  const r = parseReport(REPORT);
  assert.equal(r.ok, true);
  assert.equal(r.skillsDir, "/h/dot/skills");
  assert.equal(r.autoArchive, true);
  assert.deepEqual(r.skills.map((s) => s.name), ["a", "b", "c", "d", "e", "weird"]);
  const w = r.skills.find((s) => s.name === "weird");
  assert.equal(w.uses, 0);
  assert.equal(w.state, "active");
  assert.equal(r.skills[1].lastUsed, null);
  assert.equal(r.trash.length, 2);
});

test("parseReport: bad, missing and old-version input gives the neutral model", () => {
  for (const bad of ["", "not json", "[]", "null", "42", undefined, null, JSON.stringify({ v: 2, skills: [] }), JSON.stringify({ skills: [] }), '{"v":1,"skills":"x","trash":7}']) {
    const r = parseReport(bad);
    assert.deepEqual(r.skills, [], String(bad));
    assert.deepEqual(r.trash, []);
  }
  assert.equal(parseReport("nope").ok, false);
  assert.equal(parseReport('{"v":1,"skills":"x"}').ok, true);
});

test("parseDoctor", () => {
  const d = parseDoctor('{"checks":[{"id":"a","status":"pass","detail":"ok","fix":""},{"id":"b","status":"zzz"},{"status":"fail"},null]}');
  assert.deepEqual(d.checks.map((c) => [c.id, c.status]), [["a", "pass"], ["b", "warn"]]);
  for (const bad of ["", "x", "[]", null, '{"checks":3}']) assert.deepEqual(parseDoctor(bad).checks, []);
});

test("parsePrune", () => {
  const p = parsePrune('{"candidates":["x",{"name":"y"},3],"moved":[{"name":"x","id":"t/x"},{}],"skipped":[{"name":"p","why":"unpin first"}]}');
  assert.deepEqual(p.candidates, ["x", "y"]);
  assert.deepEqual(p.moved, [{ name: "x", id: "t/x" }]);
  assert.deepEqual(p.skipped, [{ name: "p", why: "unpin first" }]);
  assert.deepEqual(parsePrune("garbage"), { candidates: [], moved: [], skipped: [] });
  assert.deepEqual(parsePrune(null), { candidates: [], moved: [], skipped: [] });
});

test("parseLog: keeps valid events, skips junk, keeps last N", () => {
  const lines = ['{"event":"check","at":"2026-11-24T09:00:00Z","stale":1,"archive_due":["c"],"doctor_fail":0}', "garbage", "", "[1]", '{"event":"nope"}', '{"event":"pin","name":"d"}'];
  assert.equal(parseLog(lines.join("\n")).length, 2);
  const many = Array.from({ length: 300 }, (_, i) => JSON.stringify({ event: "pin", name: `s${i}` })).join("\n");
  const kept = parseLog(many, 5);
  assert.deepEqual(kept.map((e) => e.name), ["s295", "s296", "s297", "s298", "s299"]);
  assert.equal(parseLog(many).length, 200);
  assert.deepEqual(parseLog(undefined), []);
});

test("logLine / lastLines: newest first, capped", () => {
  const ev = parseLog([
    '{"event":"archive","auto":true,"at":"2026-11-24T09:00:00Z","moved":[{"name":"c","id":"t/c"}]}',
    '{"event":"restore","name":"c"}',
    '{"event":"config","key":"auto_archive","value":"on"}',
  ].join("\n"));
  assert.match(logLine(ev[0]), /auto-archived c/);
  assert.match(logLine(ev[0]), /^2026-11-24 09:00/);
  assert.match(logLine(ev[2]), /config auto_archive on/);
  assert.equal(lastLines(ev, 2).length, 2);
  assert.match(lastLines(ev, 2)[0], /config/);
  assert.deepEqual(lastLines(null), []);
});

test("ageLabel", () => {
  assert.equal(ageLabel(iso(0), NOW), "today");
  assert.equal(ageLabel(iso(1), NOW), "yesterday");
  assert.equal(ageLabel(iso(3), NOW), "3d ago");
  assert.equal(ageLabel(iso(21), NOW), "3w ago");
  assert.equal(ageLabel(iso(90), NOW), "3mo ago");
  assert.equal(ageLabel(iso(800), NOW), "2y ago");
  assert.equal(ageLabel(null, NOW), "never");
  assert.equal(ageLabel("junk", NOW), "never");
});

test("lastCheck: latest check line only", () => {
  const ev = [{ event: "check", at: iso(9) }, { event: "pin", at: iso(0) }, { event: "check", at: iso(2) }, { event: "check" }];
  const c = lastCheck(ev, NOW);
  assert.equal(c.label, "2d ago");
  assert.equal(lastCheck([], NOW).label, "never");
  assert.equal(lastCheck(null, NOW).label, "never");
});

test("matchSkill: direct, through ~/.claude and ~/.gemini symlinks, per-skill link; scope and name guards", () => {
  const rep = parseReport(REPORT);
  const a = rep.skills[0];
  assert.equal(matchSkill({ scope: "global", paths: ["/h/dot/skills/a"] }, rep, "/home/u"), a);
  assert.equal(matchSkill({ scope: "global", paths: ["/home/u/.claude/skills/a"] }, rep, "/home/u"), a);
  assert.equal(matchSkill({ scope: "global", paths: ["/home/u/.gemini/skills/a/"] }, rep, "/home/u"), a);
  assert.equal(matchSkill({ scope: "global", paths: ["/home/u/.agents/skills/a"], links: ["/h/dot/skills/a"] }, rep, "/home/u"), a);
  assert.equal(matchSkill({ scope: "global", paths: ["/home/u/.agents/skills/a"] }, rep, "/home/u"), null);
  assert.equal(matchSkill({ scope: "project", paths: ["/h/dot/skills/a"] }, rep, "/home/u"), null);
  assert.equal(matchSkill({ scope: "global", paths: ["/home/u/.claude/skills/zzz"] }, rep, "/home/u"), null);
  assert.equal(matchSkill({ scope: "global", paths: ["/home/u/.claude/skills/a"] }, parseReport("x"), "/home/u"), null);
  assert.equal(matchSkill(null, rep), null);
  assert.equal(matchSkill({ scope: "global", paths: [3, null] }, rep, ""), null);
});

test("badge: every state, uses and last used", () => {
  const rep = parseReport(REPORT);
  assert.deepEqual(rep.skills.slice(0, 5).map((s) => badge(s, NOW).state), ["active", "stale", "archive", "pinned", "scheduled"]);
  const b = badge(rep.skills[0], NOW);
  assert.equal(b.uses, "3 uses");
  assert.equal(b.last, "2d ago");
  assert.match(b.tip, /last used 2d ago/);
  assert.equal(badge(rep.skills[1], NOW).last, "never used");
  assert.equal(badge(rep.skills[3], NOW).uses, "9 uses");
  assert.equal(badge({ name: "x", uses: 1, lastUsed: null, state: "active" }, NOW).uses, "1 use");
  assert.equal(badge(null), null);
});

test("trigger score: parsed from report, shown in the badge tip, junk ignored", () => {
  const rep = parseReport({ v: 1, skills: [
    { name: "a", uses: 1, trigger: { precision: 1, recall: 0.67, cases: 6, commit: "abc1234" } },
    { name: "b", uses: 1, trigger: { precision: "x" } },
    { name: "c", uses: 1 },
  ] });
  assert.deepEqual(rep.skills[0].trigger, { precision: 1, recall: 0.67, cases: 6, commit: "abc1234" });
  assert.equal(rep.skills[1].trigger, null);
  assert.equal(rep.skills[2].trigger, null);
  assert.match(badge(rep.skills[0], NOW).tip, /trigger p1\.00\/r0\.67 @abc1234$/);
  assert.doesNotMatch(badge(rep.skills[2], NOW).tip, /trigger/);
  assert.equal(triggerText(null), "");
});

test("actions: pin/unpin, archive enablement and reasons, 2-step confirm", () => {
  const [a, , , d, e] = parseReport(REPORT).skills;
  assert.equal(actions(a).pin.label, "Pin");
  assert.equal(actions(a).archive.enabled, true);
  assert.equal(actions(a).archive.confirm, false);
  assert.equal(actions(a, "a").archive.confirm, true);
  assert.equal(actions(a, "a").archive.label, "Confirm archive");
  assert.equal(actions(a, "other").archive.confirm, false);
  assert.equal(actions(d).pin.label, "Unpin");
  assert.equal(actions(d).pin.run, "unpin");
  assert.deepEqual([actions(d).archive.enabled, actions(d).archive.reason], [false, "unpin first"]);
  assert.deepEqual([actions(e).archive.enabled, actions(e).archive.reason], [false, "used by a scheduled task"]);
  assert.equal(actions(d, "d").archive.confirm, false);
  assert.equal(actions(null), null);
});

test("archiveClick: first click arms, second runs, disabled never runs", () => {
  const [a, , , d] = parseReport(REPORT).skills;
  assert.deepEqual(archiveClick(a, null), { confirming: "a", run: null });
  assert.deepEqual(archiveClick(a, "a"), { confirming: null, run: "a" });
  assert.deepEqual(archiveClick(d, "d"), { confirming: null, run: null });
  assert.deepEqual(archiveClick(null, null), { confirming: null, run: null });
});

test("doctorView: worst status wins, fix hints only when not passing", () => {
  const mk = (...s) => ({ checks: s.map((status, i) => ({ id: `c${i}`, status, detail: "d", fix: "do x" })) });
  assert.equal(doctorView(mk("pass", "pass")).dot, "pass");
  assert.equal(doctorView(mk("pass", "warn")).dot, "warn");
  assert.equal(doctorView(mk("warn", "fail", "pass")).dot, "fail");
  assert.equal(doctorView(mk("warn", "fail")).text, "1 failing");
  assert.deepEqual(doctorView(mk("pass", "warn")).rows.map((r) => r.fix), ["", "do x"]);
  assert.equal(doctorView(null).dot, "none");
  assert.equal(doctorView({ checks: [] }).dot, "none");
});

test("stateCounts and passesFilter", () => {
  const rep = parseReport(REPORT);
  const c = Object.fromEntries(stateCounts(rep).map((x) => [x.key, x.count]));
  assert.deepEqual(c, { active: 2, stale: 1, archive: 1, pinned: 1, scheduled: 1 });
  assert.equal(stateCounts(null).every((x) => x.count === 0), true);
  assert.equal(passesFilter(rep.skills[1], "stale"), true);
  assert.equal(passesFilter(rep.skills[1], "active"), false);
  assert.equal(passesFilter(null, ""), true);
  assert.equal(passesFilter(null, "stale"), false);
});

test("archivedRows: newest first with restore ids", () => {
  const rows = archivedRows(parseReport(REPORT), NOW);
  assert.deepEqual(rows.map((r) => r.restoreId), ["20260601T000000Z/new", "20260101T000000Z/old"]);
  assert.equal(rows[0].name, "new");
  assert.equal(archivedRows(null).length, 0);
});

test("maintenanceView: full and neutral", () => {
  const rep = parseReport(REPORT);
  const doctor = parseDoctor('{"checks":[{"id":"x","status":"warn","detail":"d","fix":"f"}]}');
  const log = parseLog(JSON.stringify({ event: "check", at: iso(3) }));
  const v = maintenanceView({ report: rep, doctor, log, now: NOW });
  assert.equal(v.available, true);
  assert.equal(v.lastCheckText, "last weekly check: 3d ago");
  assert.equal(v.autoArchiveText, "auto-archive on");
  assert.equal(v.doctor.dot, "warn");
  assert.equal(v.archived.title, "ARCHIVED (2)");
  assert.equal(v.log.length, 1);
  for (const neutral of [maintenanceView(), maintenanceView({}), maintenanceView({ report: parseReport("junk"), doctor: parseDoctor("junk"), log: parseLog("junk") })]) {
    assert.equal(neutral.available, false);
    assert.equal(neutral.lastCheck.label, "never");
    assert.equal(neutral.doctor.dot, "none");
    assert.equal(neutral.archived.title, "ARCHIVED (0)");
    assert.equal(neutral.autoArchiveText, "auto-archive off");
  }
});

test("tasks.json: the two owned tasks per D3", () => {
  const spec = JSON.parse(readFileSync(new URL("../mods/dg-skills/tasks.json", import.meta.url), "utf8"));
  assert.equal(spec.folder, "@*");
  const byId = Object.fromEntries(spec.tasks.map((t) => [t.id, t]));
  assert.deepEqual(Object.keys(byId).sort(), ["dg-skills.consolidate", "dg-skills.weekly"]);
  assert.equal(byId["dg-skills.weekly"].command, "~/.claude/hooks/skill_usage.py prune --auto");
  assert.equal(byId["dg-skills.weekly"].schedule.cron, "0 9 * * 1");
  assert.equal(byId["dg-skills.weekly"].catchUpMinutes, 1440);
  const c = byId["dg-skills.consolidate"];
  assert.deepEqual([c.kind, c.agent, c.permission, c.workspace, c.schedule], ["command", undefined, undefined, undefined, undefined]);
});

// ---- consolidate task + outcome ----
import { consolidateOutcome } from "../mods/dg-skills/usage.js";
const TASKS = JSON.parse(readFileSync(new URL("../mods/dg-skills/tasks.json", import.meta.url), "utf8"));
const taskById = (id) => TASKS.tasks.find((t) => t.id === id);

test("tasks.json: consolidate is a tool-restricted claude command; weekly unchanged", () => {
  const c = taskById("dg-skills.consolidate");
  assert.equal(c.name, "Skills: propose consolidation");
  assert.equal(c.kind, "command");
  for (const needle of ["--tools Read,Grep,Glob", "--strict-mcp-config", "|| exit 1", "--output-format text", "skill_usage.py report --json"]) assert.ok(c.command.includes(needle), needle);
  for (const k of ["agent", "permission", "workspace", "schedule", "prompt"]) assert.equal(k in c, false, k);
  const prompt = c.command.match(/claude -p '([^']*)'/)?.[1];
  assert.ok(prompt && !/[$`]/.test(prompt));
  const w = taskById("dg-skills.weekly");
  assert.deepEqual(w, { id: "dg-skills.weekly", name: "Skills weekly check", kind: "command", command: "~/.claude/hooks/skill_usage.py prune --auto", schedule: { cron: "0 9 * * 1" }, catchUpMinutes: 1440 });
});

test("consolidateOutcome: failed / done / running / none", () => {
  const since = Date.parse("2026-11-29T14:00:00Z");
  const at = "2026-11-29T14:00:05Z";
  const f = consolidateOutcome([{ status: "failed", started: at, error: "boom\nmore" }], since);
  assert.deepEqual([f.state, f.bad, f.message], ["failed", true, "Consolidation failed: boom"]);
  assert.equal(consolidateOutcome([{ status: "failed", started: at, tail: "a\nlast line\n" }], since).message, "Consolidation failed: last line");
  assert.equal(consolidateOutcome([{ status: "failed", started: at, exit_code: 3 }], since).message, "Consolidation failed: exit 3");
  const d = consolidateOutcome([{ status: "done", started: at }], since);
  assert.deepEqual([d.state, d.bad, d.message], ["done", false, "Consolidation proposal ready: Inbox > Tasks"]);
  assert.equal(consolidateOutcome([{ status: "running", started: at }], since).message, "Consolidation running (takes a few minutes); the proposal appears in Inbox > Tasks. Nothing is changed.");
  const n = consolidateOutcome([], since);
  assert.deepEqual([n.state, n.bad, n.message], ["none", false, "Started; no run recorded yet: check Inbox > Tasks"]);
});

test("consolidateOutcome: an older run is ignored; junk never throws", () => {
  const since = Date.parse("2026-11-29T14:00:00Z");
  assert.equal(consolidateOutcome([{ status: "failed", started: "2026-11-29T13:56:00Z", error: "old" }], since).state, "none");
  for (const junk of [null, undefined, "x", 5, {}, [null], [1, "a", []], [{ started: 5 }], [{ started: "nope", status: {} }]]) {
    assert.equal(consolidateOutcome(junk, since).state, "none");
  }
  assert.doesNotThrow(() => consolidateOutcome([{ status: "failed", started: "2026-11-29T14:00:00Z", error: 5, tail: {} }], NaN));
});
