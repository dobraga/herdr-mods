import { test, expect } from "bun:test";
import {
  classifyAgent,
  kindOfTerminal,
  opencodeSessionOf,
  parseOpencodeSessions,
  matchOpencode,
  agyRunningTasks,
  agyConversationFromLsof,
  busyStatus,
} from "../mods/dg-tabs/shells.js";

test("classifyAgent and kindOfTerminal recognize OpenCode and AGY", () => {
  expect(classifyAgent("opencode", "")).toBe("opencode");
  expect(classifyAgent("antigravity", "")).toBe("agy");
  expect(classifyAgent("program", "agy")).toBe("agy");
  expect(classifyAgent("codex", "codex")).toBeNull();

  expect(kindOfTerminal({ agent: "opencode", status: { app: "opencode" } })).toBe("opencode");
  expect(kindOfTerminal({ agent: "agy", status: { app: "antigravity" } })).toBe("agy");
  expect(kindOfTerminal({ foreground: { argv: ["/opt/homebrew/bin/agy"], name: "agy" } })).toBe("agy");
  expect(kindOfTerminal({ foreground: { argv: ["/usr/local/bin/opencode"], name: "opencode" } })).toBe("opencode");
  expect(kindOfTerminal({ foreground: { argv: ["zsh"], name: "zsh" } }, "opencode")).toBe("opencode");
});

test("parseOpencodeSessions keeps sessions with running shells", () => {
  const raw = JSON.stringify([
    { id: "ses_a", title: "A", directory: "/w", updated: 10, shells: 2 },
    { id: "ses_b", title: "B", directory: "/w", updated: 20, shells: 0 },
  ]);
  expect(parseOpencodeSessions(raw)).toEqual([{ id: "ses_a", title: "A", directory: "/w", updated: 10, shells: 2 }]);
  expect(parseOpencodeSessions("")).toEqual([]);
  expect(parseOpencodeSessions("[]")).toEqual([]);
  expect(parseOpencodeSessions("{bad")).toBeNull();
  expect(parseOpencodeSessions('{"not":"array"}')).toBeNull();
});

test("opencodeSessionOf reads report.id, records, and the matching title", () => {
  expect(opencodeSessionOf({ status: { id: "ses_abc", state: "working" } })).toBe("ses_abc");
  expect(opencodeSessionOf({ records: { ses_one: { state: "working" } } })).toBe("ses_one");
  expect(opencodeSessionOf({
    title: "OC | Two",
    records: { ses_one: { title: "One" }, ses_two: { title: "Two" } },
  })).toBe("ses_two");
  expect(opencodeSessionOf({ status: { app: "opencode", state: "idle" } })).toBeNull();
  expect(opencodeSessionOf(null)).toBeNull();
});

test("matchOpencode matches by session id, title + folder, title alone, then a unique folder session", () => {
  const sessions = [
    { id: "ses_1", title: "Consolidar branches", directory: "/w/scaffold/", updated: 1, shells: 2 },
    { id: "ses_2", title: "Other", directory: "/w/other", updated: 2, shells: 1 },
  ];
  const found = matchOpencode([
    { address: "t1", title: "OC | Consolidar branches", cwd: "/w/scaffold", sessionId: null },
    { address: "t2", title: "Renamed in terminal", cwd: "/anywhere", sessionId: "ses_1" },
    { address: "t3", title: "OC | Other", cwd: "/somewhere/else", sessionId: null },
    { address: "t4", title: "OC | Unknown", cwd: "/w/scaffold", sessionId: null },
    { address: "t5", title: "OC | Unknown", cwd: "/w/nope", sessionId: null },
  ], sessions);
  expect(found).toEqual({ t1: 2, t2: 2, t3: 1 });
});

test("matchOpencode does not guess between duplicate titles or multiple candidates in one folder", () => {
  const sessions = [
    { id: "ses_a", title: "Same", directory: "/w", updated: 5, shells: 1 },
    { id: "ses_b", title: "Same", directory: "/w", updated: 9, shells: 2 },
    { id: "ses_c", title: "UniqueDir", directory: "/x", updated: 1, shells: 3 },
  ];
  const exact = matchOpencode([{ address: "t1", title: "OC | Same", cwd: "/w" }], sessions);
  expect(exact).toEqual({ t1: 2 });
  const ambiguousDir = matchOpencode([
    { address: "t1", title: "OC | A", cwd: "/x" },
    { address: "t2", title: "OC | B", cwd: "/x" },
  ], sessions);
  expect(ambiguousDir).toEqual({});
  const uniqueDir = matchOpencode([{ address: "t1", title: "OC | A", cwd: "/x" }], sessions);
  expect(uniqueDir).toEqual({ t1: 3 });
});

const line = (o) => JSON.stringify(o);
const planner = (step, calls) => line({ step_index: step, type: "PLANNER_RESPONSE", status: "DONE", tool_calls: calls });
const generic = (step, status, content) => line({ step_index: step, type: "GENERIC", status, content });
const sysmsg = (step, sender, content) => line({
  step_index: step,
  type: "SYSTEM_MESSAGE",
  status: "DONE",
  content: `The following is a <SYSTEM_MESSAGE> not actually sent by the user.\n\n<SYSTEM_MESSAGE>\n[Message] timestamp=2026-12-07T16:46:53Z sender=${sender} priority=MESSAGE_PRIORITY_HIGH content=${content}`,
});

test("agyRunningTasks tracks background run_command tasks, including daemon commands", () => {
  const transcript = [
    sysmsg(0, "system", "hello"),
    planner(1, [
      { name: "run_command", args: { CommandLine: '"python3 -m http.server 8787"', IsDaemon: '"true"' } },
      { name: "run_command", args: { CommandLine: '"long job"' } },
    ]),
    generic(2, "RUNNING", "Tool is running as a background task with task id: conv/task-2\nTask Description: server"),
    generic(3, "RUNNING", "Tool is running as a background task with task id: conv/task-3\nTask Description: job"),
    "{not json",
    planner(4, [{ name: "read_file", args: {} }]),
    generic(5, "DONE", "Tool is running as a background task with task id: conv/task-4"), // not RUNNING
  ].join("\n");
  expect(agyRunningTasks(transcript).sort()).toEqual(["conv/task-2", "conv/task-3"]);
});

test("agyRunningTasks drops tasks when a system message reports their end", () => {
  const transcript = [
    planner(1, [{ name: "run_command", args: { CommandLine: '"job"' } }]),
    generic(2, "RUNNING", "Tool is running as a background task with task id: conv/task-2\nTask Description: job"),
    sysmsg(3, "conv/task-2", 'Task id "conv/task-2" finished with result:\nok'),
  ].join("\n");
  expect(agyRunningTasks(transcript)).toEqual([]);
});

test("agyRunningTasks drops tasks killed through manage_task, with or without the conversation prefix", () => {
  const start = [
    planner(1, [
      { name: "run_command", args: { CommandLine: '"a"' } },
      { name: "run_command", args: { CommandLine: '"b"' } },
    ]),
    generic(2, "RUNNING", "Tool is running as a background task with task id: conv/task-2\n"),
    generic(3, "RUNNING", "Tool is running as a background task with task id: conv/task-3\n"),
  ];
  const killPrefixed = [
    ...start,
    planner(4, [{ name: "manage_task", args: { Action: '"kill"', TaskId: '"conv/task-2"' } }]),
    generic(5, "DONE", "killed"),
  ].join("\n");
  expect(agyRunningTasks(killPrefixed)).toEqual(["conv/task-3"]);

  const killShort = [
    ...start,
    planner(4, [{ name: "manage_task", args: { Action: '"kill"', TaskId: '"task-3"' } }]),
    generic(5, "DONE", "killed"),
  ].join("\n");
  expect(agyRunningTasks(killShort)).toEqual(["conv/task-2"]);
});

test("agyRunningTasks clears everything on the all-stopped notice", () => {
  const transcript = [
    planner(1, [{ name: "run_command", args: { CommandLine: '"a"' } }]),
    generic(2, "RUNNING", "Tool is running as a background task with task id: conv/task-2\n"),
    sysmsg(3, "system", "[Notice] All your background tasks have been stopped due to restart."),
  ].join("\n");
  expect(agyRunningTasks(transcript)).toEqual([]);
});

test("agyRunningTasks ignores non-run_command tools and empty input", () => {
  const transcript = [
    planner(1, [{ name: "run_workflow", args: {} }]),
    generic(2, "RUNNING", "Tool is running as a background task with task id: conv/task-2\n"),
  ].join("\n");
  expect(agyRunningTasks(transcript)).toEqual([]);
  expect(agyRunningTasks("")).toEqual([]);
});

test("agyConversationFromLsof reads the open conversation database", () => {
  const out = [
    "p45681",
    "f12",
    "n/Users/x/.gemini/antigravity-cli/conversation_summaries.db",
    "f23",
    "n/Users/douglas.braga/.gemini/antigravity-cli/conversations/b448007f-1d5d-4173-96c4-55d208a1c3fb.db",
    "f24",
    "n/Users/douglas.braga/.gemini/antigravity-cli/conversations/b448007f-1d5d-4173-96c4-55d208a1c3fb.db-wal",
  ].join("\n");
  expect(agyConversationFromLsof(out)).toBe("b448007f-1d5d-4173-96c4-55d208a1c3fb");
  expect(agyConversationFromLsof("")).toBeNull();
});

test("busyStatus lifts idle/done to working for running shells but never blocked", () => {
  expect(busyStatus("idle", 2)).toBe("working");
  expect(busyStatus("done", 1)).toBe("working");
  expect(busyStatus("working", 0)).toBe("working");
  expect(busyStatus("blocked", 2)).toBe("blocked");
  expect(busyStatus("idle", 0)).toBe("idle");
});
