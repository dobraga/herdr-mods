import { test, expect } from "bun:test";
import {
  CHUNK, STAGE_DIR, PY, TASKS, AGY, onOf, fnv1a, chunks, readOn, writeOn, stageOn, stagedName, pythonRunner, tasksOn, agyOn,
} from "../mods/dg-prs/machine-io.js";

const fake = (answers = []) => {
  const calls = [];
  const exec = async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return answers.length ? answers.shift() : { code: 0, stdout: "", stderr: "" }; };
  return { exec, calls };
};
const ok = (stdout = "") => ({ code: 0, stdout, stderr: "" });

test("onOf", () => {
  expect(onOf(null)).toBe(null);
  expect(onOf("")).toBe(null);
  expect(onOf(undefined)).toBe(null);
  expect(onOf("vps")).toBe("vps");
});

test("fnv1a", () => {
  expect(fnv1a("")).toBe("811c9dc5");
  expect(fnv1a("a")).toBe("e40c292c");
  expect(fnv1a("hello world")).toMatch(/^[0-9a-f]{8}$/);
});

test("chunks", () => {
  expect(chunks("", 4)).toEqual([""]);
  expect(chunks("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  const c = chunks("aaa😀b", 4);
  expect(c[0]).toBe("aaa");
  expect(c.join("")).toBe("aaa😀b");
});

test("readOn", async () => {
  const { exec, calls } = fake([{ code: 3, stdout: "", stderr: "" }, ok("hi"), { code: 1, stdout: "", stderr: "boom\nmore" }]);
  expect(await readOn(exec, "vps", "x/y")).toBe(null);
  expect(calls[0].cmd).toBe("sh");
  expect(calls[0].args[0]).toBe("-c");
  expect(calls[0].args[2]).toBe("sh");
  expect(calls[0].args[3]).toBe("x/y");
  expect(calls[0].opts).toEqual({ on: "vps" });
  expect(await readOn(exec, "vps", "x/y")).toBe("hi");
  await expect(readOn(exec, "vps", "x/y")).rejects.toThrow("boom");
});

test("writeOn chunks, appends, moves", async () => {
  const { exec, calls } = fake();
  await writeOn(exec, "vps", "a/b", "a".repeat(CHUNK + 1));
  expect(calls.length).toBe(3);
  expect(calls[0].args[1]).toContain('> "$f"');
  expect(calls[1].args[1]).toContain(">>");
  expect(calls[2].args[1]).toContain("mv -f");
  for (const c of calls) expect(c.opts.on).toBe("vps");
  expect(calls[0].args.at(-1)).toBe(calls[1].args.at(-1));
  await expect(writeOn(fake([{ code: 1, stdout: "", stderr: "nope" }]).exec, "vps", "a", "x")).rejects.toThrow("nope");
});

test("stageOn skips when present", async () => {
  const { exec, calls } = fake([ok()]);
  const rel = await stageOn(exec, "vps", "forge-helper.py", "text");
  expect(calls.length).toBe(1);
  expect(rel).toBe(`.cache/herdr-mods/forge-helper-${fnv1a("text")}.py`);
});

test("stageOn writes when missing", async () => {
  const { exec, calls } = fake([{ code: 1, stdout: "", stderr: "" }]);
  await stageOn(exec, "vps", "forge-helper.py", "text");
  expect(calls.length).toBe(4);
  expect(calls[1].args[1]).toContain("rm -f");
  expect(calls[1].args.slice(3)).toEqual([STAGE_DIR, "forge-helper", ".py", stagedName("forge-helper.py", "text")]);
  expect(calls[3].args[1]).toContain("mv -f");
});

test("pythonRunner here", async () => {
  const { exec, calls } = fake();
  let reads = 0;
  const run = await pythonRunner(exec, async () => { reads++; return "x"; }, null, "/x/forge-helper.py");
  await run(["sync"], { timeout: 1 });
  expect(calls[0]).toEqual({ cmd: "python3", args: ["/x/forge-helper.py", "sync"], opts: { timeout: 1 } });
  expect(reads).toBe(0);
});

test("pythonRunner on a machine", async () => {
  const { exec, calls } = fake();
  let reads = 0;
  const read = async () => { reads++; return "text"; };
  const cache = {};
  const r1 = await pythonRunner(exec, read, "vps", "/x/forge-helper.py", cache);
  await pythonRunner(exec, read, "vps", "/x/forge-helper.py", cache);
  expect(reads).toBe(1);
  const rel = `.cache/herdr-mods/forge-helper-${fnv1a("text")}.py`;
  calls.length = 0;
  await r1(["sync"], { timeout: 1 });
  expect(calls[0]).toEqual({ cmd: "sh", args: ["-c", PY, "sh", rel, "sync"], opts: { timeout: 1, on: "vps" } });
  const bad = fake([{ code: 2, stdout: "", stderr: "python3: can't open file 'x'" }]);
  const r2 = await pythonRunner(exec, read, "vps", "/x/forge-helper.py", cache);
  const run2 = await (async () => { const f = bad.exec; cache.vps = Promise.resolve(rel); return pythonRunner(f, read, "vps", "/x/forge-helper.py", cache); })();
  await run2(["sync"]);
  expect(cache.vps).toBeUndefined();
  void r2;
});

test("pythonRunner rejected staging leaves no cache", async () => {
  const { exec } = fake();
  const cache = {};
  await expect(pythonRunner(exec, async () => "", "vps", "/x/f.py", cache)).rejects.toThrow("missing");
  expect(cache.vps).toBeUndefined();
});

test("tasksOn", async () => {
  const { exec, calls } = fake();
  await tasksOn(exec, "vps", ["ls"]);
  expect(calls[0]).toEqual({ cmd: "sh", args: ["-c", TASKS, "sh", "ls"], opts: { on: "vps" } });
});

test("agyOn: direct exec locally, sh wrapper on remote", async () => {
  const local = fake();
  await agyOn(local.exec, null, ["usage", "--json"], { timeout: 5000 });
  expect(local.calls[0]).toEqual({ cmd: "agy", args: ["usage", "--json"], opts: { timeout: 5000 } });

  const remote = fake();
  await agyOn(remote.exec, "vps", ["-p", "/usage"], { timeout: 25000 });
  expect(remote.calls[0]).toEqual({ cmd: "sh", args: ["-c", AGY, "sh", "-p", "/usage"], opts: { timeout: 25000, on: "vps" } });
});

test("AGY wrapper: resolves PATH, ~/.local/bin, ~/.gemini/antigravity-cli/bin, else 127", () => {
  const { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } = require("node:fs");
  const { join } = require("node:path");
  const { tmpdir } = require("node:os");
  const { spawnSync } = require("node:child_process");

  const root = mkdtempSync(join(tmpdir(), "agy-wrapper-"));
  try {
    const run = (home, pathEnv) =>
      spawnSync("sh", ["-c", AGY, "sh", "--arg", "val"], {
        env: { HOME: home, PATH: pathEnv },
        encoding: "utf8",
      });

    const mkBin = (dir, label) => {
      mkdirSync(dir, { recursive: true });
      const p = join(dir, "agy");
      writeFileSync(p, `#!/bin/sh\nprintf '%s:%s' '${label}' "$*"\n`);
      chmodSync(p, 0o755);
      return p;
    };

    const emptyHome = join(root, "empty");
    mkdirSync(emptyHome, { recursive: true });
    const miss = run(emptyHome, "/bin:/usr/bin");
    expect(miss.status).toBe(127);

    const gemHome = join(root, "gem");
    mkBin(join(gemHome, ".gemini/antigravity-cli/bin"), "gem");
    const rGem = run(gemHome, "/bin:/usr/bin");
    expect(rGem.status).toBe(0);
    expect(rGem.stdout).toBe("gem:--arg val");

    const localHome = join(root, "local");
    mkBin(join(localHome, ".gemini/antigravity-cli/bin"), "gem");
    mkBin(join(localHome, ".local/bin"), "local");
    const rLocal = run(localHome, "/bin:/usr/bin");
    expect(rLocal.status).toBe(0);
    expect(rLocal.stdout).toBe("local:--arg val");

    const pathDir = join(root, "pathbin");
    mkBin(pathDir, "path");
    const rPath = run(localHome, `${pathDir}:/bin:/usr/bin`);
    expect(rPath.status).toBe(0);
    expect(rPath.stdout).toBe("path:--arg val");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
