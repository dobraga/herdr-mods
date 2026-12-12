import { describe, expect, test } from "bun:test";
import { readdirSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { assignIds } from "../src/workflows.js";
import { readOnlyRefusal, stepsOf } from "../src/exec.ts";
import { applyOwned, parseTasks, type Task } from "../src/tasks.ts";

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
    const task = { id: "x", name: "x", kind: "prompt", folder: "/tmp", prompt: "p", agent: "claude", permission: "read-only", workspace: "root" } as any;
    expect(readOnlyRefusal(task, assignIds(stepsOf(task)) as any[])).toContain("no reliable read-only mode");
  });

  test("an owned command task loads as a workflow after a panel save", () => {
    // The panel saved the owned task as a workflow with steps; the mod's next sync still sends the legacy command spec.
    const file = join(mkdtempSync(join(tmpdir(), "own-wf-")), "tasks.json");
    const saved = { id: "mod.build", name: "Build", kind: "workflow", steps: [{ id: "s1", kind: "command", command: "old" }, { id: "s2", kind: "command", command: "later" }], schedule: { cron: "0 * * * *" } };
    writeFileSync(file, JSON.stringify({ version: 1, folders: { "/proj": [saved] } }));
    applyOwned(file, "mod", { folder: "/proj", tasks: [{ id: "mod.build", name: "Build", kind: "command", command: "make all" }] });
    const [t] = parseTasks(readFileSync(file, "utf8"));
    expect(t.kind).toBe("workflow");
    expect(t.steps).toEqual([{ id: "s1", kind: "command", command: "make all" }]);
    expect(t.schedule).toEqual({ cron: "0 * * * *" });
  });
});
