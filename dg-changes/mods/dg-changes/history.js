// Adapted from herdr-powertools (github.com/stefanoginella/herdr-powertools, packages/git-panel, Apache-2.0, Copyright 2026 Stefano Ginella); changed: state, sync, loadMore, detail, items and resolve are new; the history()/load() logic of its main.js is lifted out of the view into a pure module (git injected, no app imports, no stash and no hub marks; extra state fields tree, head, branch, logged, gen; items() also returns width; resolve() maps a file key to what opens its commit diff), the log is re-read only when a ref/HEAD/limit stamp moved, and items() builds the flat, self-describing list the virtual list draws.
// The commit history of one repository: what was read, how it is laid out, and the rows to draw.
//
// Nothing here touches the app, so it runs under `node`. `git(args)` is injected: it takes the
// arguments after `git` and returns `Promise<{ code, stdout, stderr }>`, already bound to the
// repository and the machine (`main.js` wraps `exec("git", args, { cwd, on, timeout })`). Every
// call here puts `READ` (git-log.js) in front, so a read writes nothing under .git.
//
// State (`newHistory()`): { root, on, stamp, limit, more, commits, rows, width, pills, index,
// details, empty, tree, open, dirty, head, branch, logged, version, gen }.
//   commits  what the layout was given, newest first: the log's entries ({ sha, parents, author,
//            time, subject }), with the WORK commit on top while there is something uncommitted
//            ({ sha: WORK, parents: [head], loose: true, subject, time: 0, author: "" }).
//   logged   the log's entries alone (no WORK).
//   rows     layout rows, one per `commits` entry (lanes.js). width: lane columns (can be 0).
//   index    Map<sha, position in commits (and rows)>.   pills: Map<sha, pill[]> (git-log.js).
//   details  Map<sha, { loading, body, files, from, error }>, at most DETAILS, oldest dropped.
//   open     sha of the commit whose message and files are shown, or null. Set by the caller.
//   empty    true when the repository has no commits.   tree: git's empty tree (read once).
//   dirty    number of uncommitted paths, as given to sync.   head, branch: as given to sync.
//   version  grows on every rebuild (the list id carries it).   gen: tells states apart.
//
// items(h) -> { keys, sizes, list, width }, `keys.length === sizes.length === list.length`,
// keys unique. Every entry is { key, kind, size, ... }; `size` is its height in px.
//   commit      { key: sha, kind: "commit", size: ROW, i (position in h.commits/h.rows), sha,
//                 subject, author, time (seconds), merge (2+ parents), current (this is HEAD), open (its detail rows follow),
//                 row (the layout row: { lane, color, lines }), pills (pill[]) }
//   work        { key: "work", kind: "work", size: ROW, count (dirty), row }
//   msg         { key: "m:<sha>", kind: "msg", size: 10 + MSG_LINE * (lines.length + 1), sha,
//                 lines (the message's lines, at most MSG_MAX; none while loading or on error),
//                 truncated (more lines than MSG_MAX: put "…" at the end of the last one),
//                 loading, error (string|null), author, time, through, color (the commit row's lane colour) }
//   file        { key: "f:<sha>:<n>", kind: "file", size: FILE_ROW, sha, n, path, mark ("A" "M"
//                 "D"...), add, del, binary, from (what the diff starts at), through, color }
//   more-files  { key: "x:<sha>", kind: "more-files", size: FILE_ROW, sha, hidden (files past
//                 FILES), through, color }
//   more        { key: "more", kind: "more", size: ROW }  (last; there are older commits to read)
// `through` is `passing(row of the commit)` (lanes.js): the lanes to draw straight through a
// detail entry. The detail entries follow their commit, in the order msg, file..., more-files.
// A pill is { kind: "branch"|"remote"|"tag"|"detached", name, current? }.
//
// resolve(h, key) -> { sha, path, from, title } for a `file` key whose detail is held, else null.

import { READ, logArgs, parseLog, refArgs, parseRefs, parseNumstat, parseNameStatus, hash, pills } from "./git-log.js";
import { layout, passing } from "./lanes.js";

export const PAGE = 500, MOST = 5000, ROW = 26, FILE_ROW = 24, MSG_LINE = 17, MSG_MAX = 8, FILES = 300, DETAILS = 60, WORK = "work";

let states = 0;

export function newHistory() {
  return {
    root: "", on: null, stamp: "", limit: PAGE, more: false, commits: [], rows: [], width: 0, pills: new Map(), index: new Map(),
    details: new Map(), empty: false, tree: null, open: null, dirty: 0, head: null, branch: null, logged: [], version: 0, gen: ++states,
  };
}

// Reads what moved and rebuilds the layout when it did. Returns true when the items changed.
// A root or machine change starts over (the version goes on, so a list id is never reused).
// Nothing is read unless the refs, HEAD, branch or limit moved; a change of `dirty` alone
// rebuilds the layout without asking git. A failed read changes nothing and returns false.
export async function sync(h, git, { root, on = null, head = null, branch = null, dirty = 0 }) {
  on = on ?? null; head = head || null; branch = branch || null; dirty = Math.max(0, Number(dirty) || 0);
  let reset = false;
  if (h.root !== root || h.on !== on) {
    const version = h.version;
    Object.assign(h, newHistory(), { root, on, version });
    reset = true;
  }
  const gen = h.gen, ask = (args) => git([...READ, ...args]);
  try {
    const refs = await ask(refArgs);
    if (h.gen !== gen) return false;
    const refsText = refs.code === 0 ? refs.stdout : "";
    const stamp = `${hash(refsText)}:${head}:${branch}:${h.limit}`;
    if (stamp !== h.stamp) {
      const limit = h.limit, log = await ask(logArgs(limit, Boolean(head)));
      if (h.gen !== gen) return false;
      // Before the first commit some gits fail where others print nothing: that is no history.
      if (log.code !== 0 && head) return reset ? rebuild(h) : false;
      const commits = log.code === 0 ? parseLog(log.stdout) : [];
      h.logged = commits;
      h.more = commits.length >= limit && limit < MOST;
      h.pills = pills(parseRefs(refsText), { branch, head });
      h.stamp = stamp; h.head = head; h.branch = branch; h.dirty = dirty;
      return rebuild(h);
    }
    if (dirty !== h.dirty) {
      h.dirty = dirty;
      return rebuild(h);
    }
    return false;
  } catch {
    return false;
  }
}

// The layout of the commits read, with the uncommitted work on top.
function rebuild(h) {
  const list = h.logged.slice();
  if (h.dirty > 0 && h.head) list.unshift({ sha: WORK, parents: [h.head], loose: true, subject: "Uncommitted changes", time: 0, author: "" });
  const placed = layout(list);
  h.commits = list; h.rows = placed.rows; h.width = placed.width;
  h.index = new Map(list.map((c, i) => [c.sha, i]));
  h.empty = h.logged.length === 0;
  h.version++;
  return true;
}

// Asks for the next page: the next sync reads it. False when there is nothing older to read.
export function loadMore(h) {
  if (!h.more || h.limit >= MOST) return false;
  h.limit = Math.min(MOST, h.limit + PAGE);
  h.more = h.limit < MOST;
  h.stamp = "";
  return true;
}

const pending = new WeakMap();

// A commit's message and files, read once and kept (the newest DETAILS). The entry is there,
// `loading`, as soon as this is called; the promise resolves to it when it is filled. A failed
// read is kept with its `error` and read again on the next call.
export function detail(h, git, sha) {
  const held = h.details.get(sha);
  if (held && !held.error) return held.loading ? pending.get(held) ?? Promise.resolve(held) : Promise.resolve(held);
  h.details.delete(sha);
  const entry = { loading: true, body: "", files: [], from: null, error: null };
  h.details.set(sha, entry);
  // The oldest goes, except the one that is open.
  while (h.details.size > DETAILS) {
    const old = [...h.details.keys()].find((k) => k !== h.open && k !== sha);
    if (old === undefined) break;
    h.details.delete(old);
  }
  const gen = h.gen;
  // A read that failed is an error, never an empty answer: the entry is kept with it and read again.
  const ask = async (args) => {
    const r = await git([...READ, ...args]);
    if (r.code !== 0) throw new Error(String(r.stderr ?? "").trim() || `git ${args[0]} failed (${r.code})`);
    return r;
  };
  const run = (async () => {
    try {
      let from = h.commits[h.index.get(sha)]?.parents?.[0];
      if (!from) {
        // A first commit is compared with nothing: git's empty tree (not the same in every hash).
        if (h.gen === gen && h.tree) from = h.tree;
        else {
          from = (await ask(["hash-object", "-t", "tree", "/dev/null"])).stdout.trim();
          if (!from) throw new Error("git hash-object printed no tree");
          if (h.gen === gen) h.tree = from;
        }
      }
      const [body, names, stats] = await Promise.all([
        ask(["show", "-s", "--format=%B", sha]),
        ask(["diff", "--name-status", "-z", "--no-renames", from, sha]),
        ask(["diff", "--numstat", "-z", "--no-renames", from, sha]),
      ]);
      const counts = parseNumstat(stats.stdout);
      entry.files = parseNameStatus(names.stdout).map((f) => ({ ...f, add: 0, del: 0, binary: false, ...(counts[f.path] ?? {}) }));
      entry.body = body.stdout.trim();
      entry.from = from;
    } catch (e) {
      entry.error = String(e?.message ?? e);
    }
    entry.loading = false;
    return entry;
  })();
  pending.set(entry, run);
  return run;
}

// The list to draw: { keys, sizes, list, width } (see the top of this file).
export function items(h) {
  const keys = [], sizes = [], list = [];
  const push = (item) => { keys.push(item.key); sizes.push(item.size); list.push(item); };
  h.commits.forEach((c, i) => {
    const row = h.rows[i];
    if (c.sha === WORK) {
      push({ key: WORK, kind: "work", size: ROW, count: h.dirty, row });
      return;
    }
    push({
      key: c.sha, kind: "commit", size: ROW, i, sha: c.sha, subject: c.subject, author: c.author, time: c.time,
      merge: c.parents.length > 1, current: c.sha === h.head, open: h.open === c.sha, row, pills: h.pills.get(c.sha) ?? [],
    });
    if (h.open !== c.sha) return;
    const d = h.details.get(c.sha) ?? { loading: true, body: "", files: [], from: null, error: null };
    const through = passing(row);
    const all = d.loading || d.error || !d.body ? [] : d.body.split("\n");
    const lines = all.slice(0, MSG_MAX);
    push({
      key: `m:${c.sha}`, kind: "msg", size: 10 + MSG_LINE * (lines.length + 1), sha: c.sha, lines, truncated: all.length > MSG_MAX,
      loading: Boolean(d.loading), error: d.error ?? null, author: c.author, time: c.time, through, color: row.color,
    });
    d.files.slice(0, FILES).forEach((f, n) => push({
      key: `f:${c.sha}:${n}`, kind: "file", size: FILE_ROW, sha: c.sha, n, path: f.path, mark: f.mark, add: f.add, del: f.del,
      binary: f.binary, from: d.from, through, color: row.color,
    }));
    if (d.files.length > FILES) push({ key: `x:${c.sha}`, kind: "more-files", size: FILE_ROW, sha: c.sha, hidden: d.files.length - FILES, through, color: row.color });
  });
  if (h.more) push({ key: "more", kind: "more", size: ROW });
  return { keys, sizes, list, width: h.width };
}

// What opens the diff of a `file` key: { sha, path, from, title } (title: the commit's subject).
export function resolve(h, key) {
  const m = /^f:([^:]+):(\d+)$/.exec(String(key));
  if (!m) return null;
  const d = h.details.get(m[1]), file = d?.files?.[Number(m[2])];
  if (!file || Number(m[2]) >= FILES || !d.from) return null;
  return { sha: m[1], path: file.path, from: d.from, title: h.commits[h.index.get(m[1])]?.subject ?? "" };
}
