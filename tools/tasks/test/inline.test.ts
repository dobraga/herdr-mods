import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(import.meta.dir, "../src/cli.ts");
const run = (home: string, ...args: string[]) => {
  const env = { ...process.env, HERDR_TASKS_HOME: home };
  delete env.HERDR_TASKS_STATE;
  delete env.HERDR_TASKS_DATA;
  return spawnSync("bun", [CLI, ...args], { env, encoding: "utf8" });
};
const historyOf = (home: string) => {
  const f = join(home, ".local/state/herdr/tasks/history.jsonl");
  return existsSync(f) ? readFileSync(f, "utf8") : "";
};

describe("run-inline", () => {
  test("run-inline runs a one-step workflow and records it in history", () => {
    const home = mkdtempSync(join(tmpdir(), "inline-"));
    const task = { id: "script:pkg:build", name: "build", folder: home, steps: [{ id: "s1", kind: "command", command: "echo built" }] };
    const r = run(home, "run-inline", JSON.stringify(task), "--wait");
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ status: "done", tail: "built" });
    const lines = historyOf(home).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.length).toBe(2); // running, then done
    expect(lines.every((l) => l.run_id.startsWith("script:pkg:build-") && l.task === "script:pkg:build")).toBe(true);
    expect(lines[1].status).toBe("done");
  });

  test("run-inline refuses an invalid workflow", () => {
    const home = mkdtempSync(join(tmpdir(), "inline-"));
    const r = run(home, "run-inline", JSON.stringify({ id: "x", name: "x", folder: home, steps: [] }), "--wait");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("The workflow has no steps.");
    expect(historyOf(home)).toBe("");
    expect(run(home, "run-inline", "not json").status).toBe(1);
  });
});
