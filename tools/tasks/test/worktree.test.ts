import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorktree, pruneWorktrees, rootIn } from "../src/worktree.ts";

const sh = (cwd: string, ...a: string[]) => execFileSync("git", a, { cwd, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();
function repo() {
  const d = mkdtempSync(join(tmpdir(), "wt-repo-"));
  sh(d, "init", "-q", "-b", "main");
  writeFileSync(join(d, "a.txt"), "one\n");
  sh(d, "add", "."); sh(d, "commit", "-q", "-m", "init");
  return d;
}
const base = () => mkdtempSync(join(tmpdir(), "wt-base-"));

describe("worktrees", () => {
  test("creates a worktree on a new auto/ branch outside the repo, from a subfolder too", async () => {
    const r = repo(), b = base();
    const wt = await createWorktree(join(r, "."), "Nightly Tests!", b, new Date("2026-08-10T09:00:00Z"));
    expect(wt.branch).toBe("auto/nightly-tests-20260810090000");
    expect(wt.path.startsWith(b)).toBe(true);
    expect(existsSync(join(wt.path, "a.txt"))).toBe(true);
    expect(sh(r, "branch", "--list", wt.branch)).toContain(wt.branch);
    expect(sh(r, "status", "--porcelain")).toBe(""); // the working copy is untouched
  });

  test("refuses a folder that is not a git repository, and a repo with no commits, with clear messages", async () => {
    const plain = mkdtempSync(join(tmpdir(), "wt-plain-"));
    await expect(createWorktree(plain, "x", base())).rejects.toThrow("not inside a git repository");
    const empty = mkdtempSync(join(tmpdir(), "wt-empty-"));
    sh(empty, "init", "-q");
    await expect(createWorktree(empty, "x", base())).rejects.toThrow("no commits");
  });

  test("prune removes a clean worktree and its branch, but keeps one with edits or its own commits", async () => {
    const r = repo(), b = base();
    const clean = await createWorktree(r, "clean", b, new Date("2026-08-10T09:00:00Z"));
    const dirty = await createWorktree(r, "dirty", b, new Date("2026-08-10T09:01:00Z"));
    const committed = await createWorktree(r, "committed", b, new Date("2026-08-10T09:02:00Z"));
    writeFileSync(join(dirty.path, "a.txt"), "changed\n");
    writeFileSync(join(committed.path, "b.txt"), "new\n");
    sh(committed.path, "add", "."); sh(committed.path, "commit", "-q", "-m", "work");

    const rep = await pruneWorktrees(b);
    expect(rep.removed).toEqual([clean.path]);
    expect(rep.kept.map((k) => k.why).sort()).toEqual(["has 1 commit(s) of its own", "has uncommitted changes"]);
    expect(existsSync(clean.path)).toBe(false);
    expect(sh(r, "branch", "--list", clean.branch)).toBe("");
    expect(existsSync(dirty.path) && existsSync(committed.path)).toBe(true);
  });

  test("prune on a missing folder is a no-op", async () => {
    expect(await pruneWorktrees(join(tmpdir(), "does-not-exist-xyz"))).toEqual({ removed: [], kept: [] });
  });

  test("rootIn keeps a subfolder task in the same subfolder of the worktree", async () => {
    const r = repo(), b = base();
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(r, "sub")); writeFileSync(join(r, "sub", "f.txt"), "x\n"); sh(r, "add", "."); sh(r, "commit", "-q", "-m", "sub");
    const wt = await createWorktree(join(r, "sub"), "s", b);
    expect(rootIn(wt.path, join(r, "sub"), wt.repo)).toBe(join(wt.path, "sub"));
    expect(rootIn(wt.path, join(r, "sub"))).toBe(join(wt.path, "sub")); // repo read from the saved meta (a retry)
    expect(rootIn(wt.path, r, wt.repo)).toBe(wt.path);
  });
});

test("rootIn resolves a symlinked task folder", async () => {
  const { mkdtempSync, mkdirSync, symlinkSync, realpathSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { rootIn } = await import("../src/worktree.ts");
  const d = realpathSync(mkdtempSync(join(tmpdir(), "rt-")));
  mkdirSync(join(d, "repo", "sub"), { recursive: true });
  mkdirSync(join(d, "wt", "sub"), { recursive: true });
  symlinkSync(join(d, "repo"), join(d, "link"));
  expect(rootIn(join(d, "wt"), join(d, "link", "sub"), join(d, "repo"))).toBe(join(d, "wt", "sub"));
});

test("two worktrees for the same task in the same second do not collide", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { execFileSync } = await import("node:child_process");
  const { createWorktree } = await import("../src/worktree.ts");
  const r = mkdtempSync(join(tmpdir(), "wc-")), b = mkdtempSync(join(tmpdir(), "wcb-"));
  const g = (...a: string[]) => execFileSync("git", ["-c", "user.email=a@a", "-c", "user.name=a", ...a], { cwd: r });
  g("init", "-q", "."); g("commit", "-q", "--allow-empty", "-m", "i");
  const now = new Date("2026-08-10T09:00:00Z");
  const a = await createWorktree(r, "same", b, now), c = await createWorktree(r, "same", b, now);
  expect(a.path).not.toBe(c.path);
  expect(c.branch).toBe("auto/same-20260810090000-2");
});

test("prune keeps a worktree whose branch has commits even when HEAD was moved back to the base", async () => {
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { execFileSync } = await import("node:child_process");
  const { createWorktree, pruneWorktrees } = await import("../src/worktree.ts");
  const r = mkdtempSync(join(tmpdir(), "pr-")), b = mkdtempSync(join(tmpdir(), "prb-"));
  const g = (cwd: string, ...a: string[]) => execFileSync("git", ["-c", "user.email=a@a", "-c", "user.name=a", ...a], { cwd }).toString().trim();
  g(r, "init", "-q", "."); g(r, "commit", "-q", "--allow-empty", "-m", "i");
  const wt = await createWorktree(r, "t", b, new Date("2026-08-10T09:00:00Z"));
  writeFileSync(join(wt.path, "f"), "x"); g(wt.path, "add", "f"); g(wt.path, "commit", "-q", "-m", "work");
  g(wt.path, "switch", "-q", "--detach", wt.base);
  const rep = await pruneWorktrees(b);
  expect(rep.removed).toEqual([]);
  expect(g(r, "branch", "--list", wt.branch)).toContain(wt.branch);
});
