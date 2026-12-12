import { describe, expect, test } from "bun:test";
import { assignIds, availableVars, envFor, envName, insertionFor, levelsOf, referencesIn, render, runWorkflow, validateWorkflow, migrateTask, soleStep } from "../src/workflows.js"
import { parseTasks } from "../src/tasks.ts";

const cmd = (command: string, extra = {}) => ({ kind: "command", command, ...extra });
const prompt = (p: string, extra = {}) => ({ kind: "prompt", prompt: p, agent: "claude", ...extra });

describe("assignIds", () => {
  test("keeps valid unique ids and fills the rest with the next free sN", () => {
    const out = assignIds([cmd("a", { id: "build" }), cmd("b"), prompt("c", { id: "s2" }), cmd("d", { id: "build" }), cmd("e", { id: "Bad Id" })]);
    expect(out.map((s) => s.id)).toEqual(["build", "s1", "s2", "s3", "s4"]);
  });
});

describe("references and variables", () => {
  test("finds every reference with its field", () => {
    expect(referencesIn("a {{steps.s1.stdout}} b {{ steps.s2.response }}").map((r) => `${r.id}.${r.field}`)).toEqual(["s1.stdout", "s2.response"]);
  });
  test("offers earlier steps only, with the fields of their kind", () => {
    const steps = assignIds([cmd("x"), prompt("y"), cmd("z")]);
    expect(availableVars(steps, 0)).toEqual([]);
    expect(availableVars(steps, 2).map((v) => `${v.id}:${v.fields[0]}`)).toEqual(["s1:stdout", "s2:response"]);
  });
});

describe("validateWorkflow", () => {
  test("a valid chain has no problems: prompts use templates, commands use environment variables", () => {
    const steps = assignIds([cmd("git log -5"), prompt("summarise {{steps.s1.stdout}}", { when: "prev_output" }), cmd('echo "$HERDR_S2_RESPONSE"', { when: "prev_ok" }), prompt("translate {{steps.s2.response}}")]);
    expect(validateWorkflow(steps)).toEqual([]);
  });
  test("rejects forward and self references, unknown ids and wrong fields in prompts", () => {
    const steps = assignIds([prompt("{{steps.s2.response}}"), prompt("{{steps.s2.response}} {{steps.nope.stdout}}"), prompt("{{steps.s1.stdout}}")]);
    const p = validateWorkflow(steps).join("\n");
    expect(p).toContain("a later step");
    expect(p).toContain("the step itself");
    expect(p).toContain("does not exist");
    expect(p).toContain('a prompt step has no "stdout"');
  });
  test("a command may not use templates: the message points to the environment variable", () => {
    const steps = assignIds([cmd("echo hi"), cmd("echo {{steps.s1.stdout}}")]);
    const p = validateWorkflow(steps);
    expect(p.length).toBe(1);
    expect(p[0]).toContain("cannot use {{steps.s1.stdout}}");
    expect(p[0]).toContain('"$HERDR_S1_STDOUT"');
  });
  test("rejects empty workflows, empty steps, a dependent first step and duplicate ids", () => {
    expect(validateWorkflow([])).toEqual(["The workflow has no steps."]);
    const p = validateWorkflow([cmd("  ", { id: "a", when: "prev_ok" }), cmd("x", { id: "a" })]).join("\n");
    expect(p).toContain("is empty");
    expect(p).toContain("no previous step");
    expect(p).toContain("already used");
  });
});

describe("environment for commands", () => {
  test("names and values: uppercased ids and fields, trailing whitespace trimmed, objects skipped", () => {
    expect(envName("s1", "stdout")).toBe("HERDR_S1_STDOUT");
    expect(envFor({ s1: { stdout: "hi\n\n", exit_code: 0, failed: false, junk: { a: 1 } }, build: { response: "ok " } })).toEqual({
      HERDR_S1_STDOUT: "hi", HERDR_S1_EXIT_CODE: "0", HERDR_S1_FAILED: "false", HERDR_BUILD_RESPONSE: "ok",
    });
  });
  test("insertion differs by target: template for prompts, quoted variable for commands", () => {
    expect(insertionFor("prompt", "s1", "stdout")).toBe("{{steps.s1.stdout}}");
    expect(insertionFor("command", "s1", "stdout")).toBe('"$HERDR_S1_STDOUT"');
  });
});

describe("render", () => {
  test("substitutes results and blanks what did not run", () => {
    expect(render("a={{steps.s1.stdout}} b={{steps.s9.stdout}}", { s1: { stdout: "hello" } })).toBe("a=hello b=");
  });
});

describe("runWorkflow", () => {
  const fake = (table: Record<string, any>) => async (step: any, text: string) => {
    const r = table[step.id];
    if (r instanceof Error) throw r;
    return typeof r === "function" ? r(text) : r;
  };

  test("passes a command's output to a prompt and the prompt's answer to the next prompt", async () => {
    const steps = assignIds([cmd("git log"), prompt("summarise: {{steps.s1.stdout}}"), prompt("translate: {{steps.s2.response}}")]);
    const seen: string[] = [];
    const res = await runWorkflow(steps, async (step: any, text: string, _env: any) => {
      seen.push(text);
      if (step.id === "s1") return { stdout: "feat: a\nfix: b" };
      if (step.id === "s2") return { response: "two changes" };
      return { response: "duas mudancas" };
    });
    expect(res.status).toBe("done");
    expect(seen).toEqual(["git log", "summarise: feat: a\nfix: b", "translate: two changes"]);
  });

  test("a step that references nothing receives nothing in its text", async () => {
    const steps = assignIds([cmd("echo secret"), prompt("plain prompt")]);
    const seen: string[] = [];
    await runWorkflow(steps, async (_s: any, text: string) => (seen.push(text), { stdout: "secret", response: "r" }));
    expect(seen[1]).toBe("plain prompt");
  });

  test("a command gets its text untouched and the previous results as environment variables", async () => {
    const steps = assignIds([cmd("a"), prompt("p"), cmd('echo "$HERDR_S2_RESPONSE"')]);
    const calls: any[] = [];
    await runWorkflow(steps, async (step: any, text: string, env: any) => {
      calls.push({ id: step.id, text, env });
      return step.id === "s1" ? { stdout: "out1\n" } : step.id === "s2" ? { response: "answer $(rm -rf /)" } : {};
    });
    expect(calls[2].text).toBe('echo "$HERDR_S2_RESPONSE"'); // never rewritten with the answer
    expect(calls[2].env).toMatchObject({ HERDR_S1_STDOUT: "out1", HERDR_S2_RESPONSE: "answer $(rm -rf /)" });
    expect(calls[1].env).toEqual({});
  });

  test("onFailure stop skips the rest; continue runs on; either way the workflow is failed", async () => {
    const mk = (onFailure: string) => assignIds([cmd("a", { onFailure }), cmd("b")]);
    const exec = fake({ s1: { exit_code: 3 }, s2: { stdout: "ok" } });
    const stop = await runWorkflow(mk("stop"), exec);
    expect(stop.status).toBe("failed");
    expect(stop.steps.map((s: any) => s.status)).toEqual(["failed", "skipped"]);
    const cont = await runWorkflow(mk("continue"), exec);
    expect(cont.status).toBe("failed");
    expect(cont.steps.map((s: any) => s.status)).toEqual(["failed", "done"]);
  });

  test("a thrown error is a failed step, not a crash", async () => {
    const res = await runWorkflow(assignIds([cmd("a")]), fake({ s1: new Error("spawn failed") }));
    expect(res.steps[0].status).toBe("failed");
    expect(res.steps[0].result.error).toBe("spawn failed");
  });

  test("when: prev_ok needs a successful previous step; prev_output also needs non-empty output", async () => {
    const steps = assignIds([cmd("a"), cmd("b", { when: "prev_output" }), cmd("c", { when: "prev_ok" })]);
    const empty = await runWorkflow(steps, fake({ s1: { stdout: "" }, s2: { stdout: "x" }, s3: { stdout: "y" } }));
    expect(empty.steps.map((s: any) => s.status)).toEqual(["done", "skipped", "skipped"]);
    const full = await runWorkflow(steps, fake({ s1: { stdout: "data" }, s2: { stdout: "x" }, s3: { stdout: "y" } }));
    expect(full.steps.map((s: any) => s.status)).toEqual(["done", "done", "done"]);
  });

  test("a failed previous step with continue skips a prev_ok step", async () => {
    const steps = assignIds([cmd("a", { onFailure: "continue" }), cmd("b", { when: "prev_ok" })]);
    const res = await runWorkflow(steps, fake({ s1: { exit_code: 1 }, s2: { stdout: "x" } }));
    expect(res.steps.map((s: any) => s.status)).toEqual(["failed", "skipped"]);
  });

  test("calls the hooks in order", async () => {
    const log: string[] = [];
    await runWorkflow(assignIds([cmd("a"), cmd("b")]), fake({ s1: {}, s2: {} }), { onStart: (s: any) => log.push(`start ${s.id}`), onEnd: (s: any) => log.push(`end ${s.id}`) });
    expect(log).toEqual(["start s1", "end s1", "start s2", "end s2"]);
  });
});

test("retry resumes at a step with the earlier results", async () => {
  const steps = [
    { id: "s1", kind: "command", command: "a" },
    { id: "s2", kind: "prompt", prompt: "use {{steps.s1.stdout}}" },
  ];
  const ran: string[] = [];
  const res = await runWorkflow(steps, async (s: any, text: string) => { ran.push(`${s.id}:${text}`); return { response: "ok" }; }, { from: 1, seed: { s1: { stdout: "kept", exit_code: 0, failed: false } } });
  expect(ran).toEqual(["s2:use kept"]);
  expect(res.status).toBe("done");
  expect(res.steps[0]).toMatchObject({ id: "s1", status: "done", kept: true });
});

const load = (...tasks: any[]) => parseTasks(JSON.stringify({ folders: { "/work": tasks } }))[0] as any;

describe("legacy kinds load as workflows", () => {
  test("a stored set loads as a workflow", () => {
    const t = load({ id: "a", name: "a", kind: "set", permission: "edit", steps: [{ id: "s1", kind: "command", command: "x" }, { id: "s2", kind: "set", subtask: {} }] });
    expect(t.kind).toBe("workflow");
    expect(t.permission).toBe("edit");
    expect(t.steps.map((s: any) => s.kind)).toEqual(["command", "workflow"]);
    expect(migrateTask({ id: "w", kind: "workflow", steps: [{ id: "s1", kind: "command", command: "x" }] }).steps).toHaveLength(1);
    expect(migrateTask({ id: "u", kind: "mystery" }).kind).toBe("mystery");
  });

  test("a stored command loads as a one-step workflow", () => {
    const t = load({ id: "c", name: "c", kind: "command", command: "make", cwd: "sub", schedule: { cron: "* * * * *" }, paused: true });
    expect(t).toMatchObject({ kind: "workflow", schedule: { cron: "* * * * *" }, paused: true, folder: "/work", steps: [{ id: "s1", kind: "command", command: "make", cwd: "sub" }] });
    expect(t.command).toBeUndefined();
    expect(t.cwd).toBeUndefined();
    // a script is the same, and a legacy kind wins over stale steps
    const s = load({ id: "s", name: "s", kind: "script", command: "bun run x", steps: [{ id: "old", kind: "prompt", prompt: "stale" }] });
    expect(s.steps).toEqual([{ id: "s1", kind: "command", command: "bun run x" }]);
    expect(soleStep(s)).toMatchObject({ kind: "command" });
  });

  test("a stored prompt loads as a one-step workflow", () => {
    const t = load({ id: "p", name: "p", kind: "prompt", prompt: "ask", agent: "claude", model: "m", workspace: "worktree" });
    expect(t).toMatchObject({ kind: "workflow", workspace: "worktree", steps: [{ id: "s1", kind: "prompt", prompt: "ask", agent: "claude", model: "m", permission: "read-only" }] });
    expect(t.prompt).toBeUndefined();
    expect(t.agent).toBeUndefined();
    const e = load({ id: "e", name: "e", kind: "prompt", prompt: "ask", agent: "claude", permission: "edit" });
    expect(e.steps[0].permission).toBe("edit");
  });

  test("soleStep is the step of a one-step command or prompt workflow, else null", () => {
    expect(soleStep({ steps: [cmd("a", { id: "s1" }), cmd("b", { id: "s2" })] })).toBeNull();
    expect(soleStep({ steps: [{ id: "s1", kind: "task", ref: "x" }] })).toBeNull();
    expect(soleStep({ steps: [prompt("p", { id: "s1" })] })).toMatchObject({ kind: "prompt" });
  });
});

const approval = (extra = {}) => ({ kind: "approval", ...extra });
const statuses = (res: any) => res.steps.map((s: any) => s.status);

describe("approval steps", () => {
  const steps = assignIds([cmd("a"), approval({ message: "ship it?" }), cmd("b")]);
  const ran: string[] = [];
  const exec = async (s: any) => { ran.push(s.id); return { stdout: s.id }; };

  test("an approval step stops the run as waiting", async () => {
    ran.length = 0;
    const res = await runWorkflow(steps, exec);
    expect(res.status).toBe("waiting");
    expect(statuses(res)).toEqual(["done", "waiting", "skipped"]);
    expect(res.steps[2].reason).toBe("waiting for approval");
    expect(ran).toEqual(["s1"]);
  });

  test("a waiting approval step carries its message, and none without one", async () => {
    const res = await runWorkflow(steps, exec);
    expect(res.steps[1]).toMatchObject({ id: "s2", status: "waiting", message: "ship it?" });
    const bare = await runWorkflow(assignIds([cmd("a"), approval(), cmd("b")]), exec);
    expect(bare.steps[1].message).toBeUndefined();
  });

  test("approve resumes at the approval step", async () => {
    ran.length = 0;
    const res = await runWorkflow(steps, exec, { from: 1, approve: "s2", seed: { s1: { stdout: "kept", exit_code: 0, failed: false } } });
    expect(res.status).toBe("done");
    expect(statuses(res)).toEqual(["done", "done", "done"]);
    expect(res.steps[1].result).toMatchObject({ response: "approved", exit_code: 0, failed: false });
    expect(ran).toEqual(["s3"]);
  });

  test("an unmet when skips an approval step and the run goes on; a failure beats waiting", async () => {
    const gated = assignIds([cmd("a"), approval({ when: "prev_output" }), cmd("b")]);
    const res = await runWorkflow(gated, async () => ({ stdout: "" }));
    expect(res.status).toBe("done");
    expect(statuses(res)).toEqual(["done", "skipped", "done"]);
    const failing = assignIds([cmd("a", { onFailure: "continue" }), approval(), cmd("b")]);
    expect((await runWorkflow(failing, async () => ({ exit_code: 1 }))).status).toBe("failed");
  });

  test("an approval step runs on its own", () => {
    expect(validateWorkflow(assignIds([cmd("a"), approval({ parallel: true })])).join("\n")).toContain("an approval step runs on its own");
    expect(validateWorkflow(assignIds([approval(), cmd("a", { parallel: true })])).join("\n")).toContain("an approval step runs on its own");
    expect(validateWorkflow(assignIds([cmd("a"), approval({ message: "ok?" }), cmd("b")]))).toEqual([]);
  });
});

describe("side-by-side steps", () => {
  test("levelsOf groups a parallel step with the step above it", () => {
    expect(levelsOf(assignIds([cmd("a"), cmd("b", { parallel: true }), cmd("c"), cmd("d", { parallel: true }), cmd("e", { parallel: true })]))).toEqual([[0, 1], [2, 3, 4]]);
    expect(levelsOf([cmd("a"), approval({ parallel: true })])).toEqual([[0], [1]]);
  });

  test("side-by-side steps run at the same time", async () => {
    const steps = assignIds([cmd("a"), cmd("b", { parallel: true }), cmd("c")]);
    const started: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const exec = async (s: any) => {
      started.push(s.id);
      if (s.id !== "s3") {
        if (started.length === 2) release();
        await gate; // neither finishes before both started
      }
      return { stdout: s.id };
    };
    const res = await runWorkflow(steps, exec);
    expect(started.slice(0, 2).sort()).toEqual(["s1", "s2"]);
    expect(res.status).toBe("done");
    expect(res.steps.map((s: any) => s.id)).toEqual(["s1", "s2", "s3"]);
  });

  test("a side-by-side step cannot use a result from its own layer", () => {
    const own = assignIds([cmd("a"), prompt("use {{steps.s1.stdout}}", { parallel: true })]);
    expect(validateWorkflow(own).join("\n")).toContain("refers to a step in its own layer");
    const after = assignIds([cmd("a"), prompt("b", { parallel: true }), prompt("use {{steps.s1.stdout}} and {{steps.s2.response}}")]);
    expect(validateWorkflow(after)).toEqual([]);
    expect(availableVars(after, 1)).toEqual([]);
    expect(availableVars(after, 2).map((v) => v.id)).toEqual(["s1", "s2"]);
    expect(validateWorkflow(assignIds([cmd("a", { parallel: true })])).join("\n")).toContain("the first step has nothing to run alongside");
  });

  test("retry from a side-by-side step reruns its whole layer", async () => {
    const steps = assignIds([cmd("a"), cmd("b"), cmd("c", { parallel: true }), cmd("d")]);
    const ran: string[] = [];
    const res = await runWorkflow(steps, async (s: any) => { ran.push(s.id); return { stdout: s.id }; }, { from: 2, seed: { s1: { stdout: "kept1" }, s2: { stdout: "kept2" } } });
    expect(ran.sort()).toEqual(["s2", "s3", "s4"]);
    expect(res.steps[0]).toMatchObject({ status: "done", kept: true });
    expect(res.steps[1].kept).toBeUndefined();
  });

  test("a layer holds at most 3 steps", () => {
    const four = assignIds([cmd("a"), cmd("b", { parallel: true }), cmd("c", { parallel: true }), cmd("d", { parallel: true })]);
    const p = validateWorkflow(four);
    expect(p).toEqual(["Step 4: at most 3 steps can run side by side."]);
    expect(validateWorkflow(four.slice(0, 3))).toEqual([]);
  });

  test("when looks at the whole previous layer, and a failure stops the later layers", async () => {
    const steps = assignIds([cmd("a", { onFailure: "continue" }), cmd("b", { parallel: true, onFailure: "continue" }), cmd("c", { when: "prev_ok" })]);
    const mixed = await runWorkflow(steps, async (s: any) => (s.id === "s2" ? { exit_code: 1 } : { stdout: "x" }));
    expect(statuses(mixed)).toEqual(["done", "failed", "skipped"]);
    expect(mixed.steps[2].reason).toBe("previous step did not succeed");
    const good = await runWorkflow(steps, async () => ({ stdout: "x" }));
    expect(statuses(good)).toEqual(["done", "done", "done"]);
    const stop = assignIds([cmd("a"), cmd("b", { parallel: true }), cmd("c")]);
    const res = await runWorkflow(stop, async (s: any) => (s.id === "s1" ? { exit_code: 2 } : { stdout: "x" }));
    expect(statuses(res)).toEqual(["failed", "done", "skipped"]);
    expect(res.steps[2].reason).toBe("workflow stopped");
  });
});

describe("retry keeps a failed step's failure", () => {
  test("a kept failed step still fails the run", async () => {
    const { runWorkflow } = await import("../src/workflows.js");
    const steps = [{ id: "a", kind: "command", command: "x", onFailure: "continue" }, { id: "b", kind: "command", command: "y" }];
    const r = await runWorkflow(steps, async () => ({ exit_code: 0 }), { from: 1, seed: { a: { failed: true, exit_code: 1 } } });
    expect(r.status).toBe("failed");
  });
});

import { envFor as _envFor } from "../src/workflows.js";
test("envFor drops NUL bytes so later commands can still start", () => {
  expect(_envFor({ s1: { stdout: "a\0b\n" } }).HERDR_S1_STDOUT).toBe("ab");
});
