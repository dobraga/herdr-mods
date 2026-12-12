import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(import.meta.dir, "../src/cli.ts");

function setup() {
  const home = mkdtempSync(join(tmpdir(), "approve-"));
  const store = join(home, ".config/herdr-app/data/tasks/tasks.json");
  mkdirSync(join(home, ".config/herdr-app/data/tasks"), { recursive: true });
  const w = { id: "w", name: "w", folder: home, schedule: null, steps: [
    { id: "s1", kind: "command", command: "echo a" }, { id: "s2", kind: "approval" }, { id: "s3", kind: "command", command: "echo b" },
  ] };
  writeFileSync(store, JSON.stringify({ version: 1, folders: { [home]: [w] } }));
  const env = { ...process.env, HERDR_TASKS_HOME: home } as Record<string, string | undefined>;
  delete env.HERDR_TASKS_STATE;
  delete env.HERDR_TASKS_DATA;
  const cli = (...args: string[]) => spawnSync("bun", [CLI, ...args], { env, encoding: "utf8" });
  const history = () => readFileSync(join(home, ".local/state/herdr/tasks/history.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  return { cli, history, home };
}

describe("approve", () => {
  test("approve continues the same run", () => {
    const { cli, history } = setup();
    const first = cli("run", "w", "--wait");
    expect(first.status).toBe(0);
    const run_id = JSON.parse(first.stdout).run_id;
    const waiting = new Set(history().map((l) => l.run_id));
    expect([...waiting]).toEqual([run_id]);
    expect(history().at(-1).status).toBe("waiting");

    const approved = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(approved.status).toBe(0);
    expect(approved.stderr).toBe("");
    const lines = history();
    expect(new Set(lines.map((l) => l.run_id)).size).toBe(1);
    expect(lines.map((l) => l.status)).toEqual(["running", "waiting", "running", "done"]);
    expect(lines[2].seen).toBe(false);
    const out = JSON.parse(approved.stdout);
    expect(out.run_id).toBe(run_id);
    expect(out.status).toBe("done");
    expect(out.steps.map((s: any) => `${s.id}:${s.status}`)).toEqual(["s1:done", "s2:done", "s3:done"]);
    const cur = cli("history", "--task", "w");
    expect(JSON.parse(cur.stdout)).toHaveLength(1);
  });

  test("approving a run that is not waiting is refused", () => {
    const { cli, history } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    expect(cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait").status).toBe(0);
    const count = history().length;
    for (const extra of [["--wait"], []]) {
      const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", ...extra);
      expect(again.status).toBe(1);
      expect(again.stderr).toContain("is not waiting");
    }
    expect(cli("run", "w", "--from", "s1", "--retry-of", run_id, "--approve").stderr).toContain("is not an approval step");
    expect(cli("run", "w", "--approve").stderr).toContain("--approve needs --from");
    expect(history().length).toBe(count);
  });

  test("a second approval while one holds the claim is refused; a dead claim is taken over", () => {
    const { cli, history, home } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const runs = join(home, ".local/state/herdr/tasks/runs");
    mkdirSync(runs, { recursive: true });
    const claim = join(runs, `${run_id}.s2.approve`);
    writeFileSync(claim, String(process.pid)); // this test process is alive
    const count = history().length;
    const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(again.status).toBe(1);
    expect(again.stderr).toContain("already being approved");
    expect(history().length).toBe(count);
    writeFileSync(claim, "999999999"); // no such process
    expect(cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait").status).toBe(0);
  });
});

test("retry from an unknown step fails instead of rerunning everything", async () => {
  const { executeTask } = await import("../src/exec.ts");
  const r = await executeTask({ id: "x", name: "x", folder: "/tmp", schedule: null, steps: [{ id: "a", kind: "command", command: "echo hi" }] } as any, { from: "zzz", seed: {} });
  expect(r.status).toBe("failed");
  expect(r.error).toContain("unknown step");

});

test("an empty claim file is held while fresh", () => {
    const { cli, home } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const runs = join(home, ".local/state/herdr/tasks/runs");
    mkdirSync(runs, { recursive: true });
    writeFileSync(join(runs, `${run_id}.s2.approve`), "");
    const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(again.stderr).toContain("already being approved");
});

test("a retry that keeps a failed continue-step ends failed with an error and a non-zero exit", async () => {
  const { executeTask } = await import("../src/exec.ts");
  const task: any = { id: "t", name: "t", folder: process.cwd(), kind: "workflow", steps: [{ id: "s1", kind: "command", command: "exit 3", onFailure: "continue" }, { id: "s2", kind: "command", command: "true" }] };
  const first = await executeTask(task, {});
  const r = await executeTask(task, { from: "s2", seed: first.results });
  expect(r.status).toBe("failed");
  expect(r.exit_code).not.toBe(0);
  expect(r.error).toBeTruthy();
});

describe("reject", () => {
  test("reject ends a waiting run as cancelled", () => {
    const { cli, history } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const r = cli("reject", run_id, "--step", "s2");
    expect(r.status).toBe(0);
    expect(r.stderr).toBe("");
    expect(JSON.parse(r.stdout)).toEqual({ run_id, status: "cancelled" });
    const last = history().at(-1);
    expect(last.status).toBe("cancelled");
    expect(last.reason).toBe("rejected at step s2");
    expect(last.seen).toBe(true);
    expect(last.steps.map((s: any) => `${s.id}:${s.status}:${s.reason ?? ""}`)).toEqual(["s1:done:", "s2:skipped:rejected", "s3:skipped:approval rejected"]);
    const cur = JSON.parse(cli("history", "--task", "w").stdout);
    expect(cur).toHaveLength(1);
    expect(cur[0].status).toBe("cancelled");
    const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(again.status).toBe(1);
    expect(again.stderr).toContain("is not waiting");
  });

  test("rejecting a run that is not waiting, or at another step, is refused", () => {
    const { cli, history } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const count = history().length;
    expect(cli("reject", run_id).stderr).toContain("reject needs --step");
    const other = cli("reject", run_id, "--step", "s1");
    expect(other.status).toBe(1);
    expect(other.stderr).toContain(`run ${run_id} is not waiting at step s1`);
    expect(cli("reject", "nope", "--step", "s2").stderr).toContain("run nope is not waiting");
    expect(cli("reject").stderr).toContain("reject needs a run id");
    expect(history().length).toBe(count);
    expect(cli("reject", run_id, "--step", "s2").status).toBe(0);
    expect(history().length).toBe(count + 1);
    const second = cli("reject", run_id, "--step", "s2");
    expect(second.status).toBe(1);
    expect(second.stderr).toContain("is not waiting");
  });
});
