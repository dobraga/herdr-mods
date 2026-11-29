import { describe, expect, test } from "bun:test";
import { readdirSync, existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { assignIds } from "../src/sets.js";
import { readOnlyRefusal, stepsOf } from "../src/exec.ts";
import { parseTasks, type Task } from "../src/tasks.ts";

const root = resolve(import.meta.dir, "../../..");
// A spec is {folder, tasks}; the store shape parseTasks reads is {folders: {folder: tasks}}.
const specTasks = (file: string): Task[] => {
  const j = JSON.parse(readFileSync(file, "utf8"));
  return parseTasks(JSON.stringify({ folders: { [j.folder]: j.tasks } }));
};
const specs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())
  .flatMap((d) => { const m = join(root, d.name, "mods"); return existsSync(m) ? readdirSync(m).map((x) => join(m, x, "tasks.json")).filter(existsSync) : []; });
// Inside a worktree the refusal never applies (executeTask skips it), so mirror that.
const inWorktree = (t: Task) => t.workspace === "worktree" && stepsOf(t).some((s) => s.kind === "prompt");

describe("owned task specs", () => {
  test("finds at least one spec", () => expect(specs.length).toBeGreaterThan(0));
  for (const file of specs) {
    for (const task of specTasks(file)) {
      test(`${task.id} (${file.slice(root.length + 1)}) is not refused`, () => {
        const steps = assignIds(stepsOf(task)) as any[];
        expect(inWorktree(task) ? null : readOnlyRefusal(task, steps)).toBeNull();
      });
    }
  }

  test("the old spec shape (claude prompt, read-only, workspace root) is refused", () => {
    const task = { id: "x", name: "x", kind: "prompt", folder: "/tmp", prompt: "p", agent: "claude", permission: "read-only", workspace: "root" } as Task;
    expect(readOnlyRefusal(task, assignIds(stepsOf(task)) as any[])).toContain("no reliable read-only mode");
  });
});
