// Quick Open helpers: pure (no herdr or gpui import), so bun can load them in tests.
// Used by main.js (tests: dg-file-picker/tests/quick-open.test.mjs).

export const MAX_FILES = 10000;
export const MAX_SHOWN = 80;
// Settings > Files > "Ignored names". Names match any path segment; "*.ext" style globs match the file name.
export const DEFAULT_IGNORE = ["*.pyc", "__pycache__", ".venv", "venv", "node_modules", ".git", ".DS_Store", ".mypy_cache", ".pytest_cache", ".ruff_cache"];

function cleanIgnore(list) {
  return (Array.isArray(list) ? list : DEFAULT_IGNORE)
    .map((x) => String(x).trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

// list: undefined or not an array = DEFAULT_IGNORE; [] keeps everything.
export function ignoreFilter(list) {
  const pats = cleanIgnore(list);
  const names = new Set(), globs = [];
  for (const x of pats) {
    if (x.includes("*")) globs.push(new RegExp("^" + x.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"));
    else names.add(x);
  }
  if (!names.size && !globs.length) return () => true;
  return (path) => {
    const segs = path.split("/");
    for (const seg of segs) if (names.has(seg) || globs.some((g) => g.test(seg))) return false;
    return true;
  };
}

function capFiles(list, ignore) {
  return [...new Set(list)].filter(ignoreFilter(ignore)).slice(0, MAX_FILES); // a conflicted file is listed once per stage
}

export function parseTokens(q) {
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      let s = raw;
      let neg = false;
      let exact = false;
      let prefix = false;
      let suffix = false;
      if (s.startsWith("!") && s.length > 1) { neg = true; s = s.slice(1); }
      if (s.startsWith("'") && s.length > 1) { exact = true; s = s.slice(1); }
      if (s.startsWith("^") && s.length > 1) { prefix = true; s = s.slice(1); }
      if (s.endsWith("$") && s.length > 1) { suffix = true; s = s.slice(0, -1); }
      return { neg, exact, prefix, suffix, text: s };
    })
    .filter((t) => t.text.length > 0);
}

export function fuzzyScore(tokens, lp, ln) {
  let total = 0;
  const lpLen = lp.length;
  const lnLen = ln.length;

  for (let t = 0; t < tokens.length; t++) {
    const { neg, exact, prefix, suffix, text: tok } = tokens[t];
    const tokLen = tok.length;

    if (neg) {
      if (lp.includes(tok)) return -1;
      continue;
    }
    if (tokLen > lpLen) return -1;
    if (prefix) {
      if (!lp.startsWith(tok)) return -1;
      if (suffix && lp !== tok && ln !== tok) return -1; // ^name$ is an exact match
      total += 320 - lpLen * 0.1;
      continue;
    }
    if (suffix) {
      if (!lp.endsWith(tok) && !ln.endsWith(tok)) return -1;
      total += 300 - lpLen * 0.1;
      continue;
    }
    if (exact) {
      const idx = lp.indexOf(tok);
      if (idx < 0) return -1;
      total += 220 - idx * 0.5 - lpLen * 0.1;
      continue;
    }
    if (ln === tok) { total += 500; continue; }
    if (ln.startsWith(tok)) { total += 350 - lnLen; continue; }
    const nIdx = ln.indexOf(tok);
    if (nIdx >= 0) { total += 250 - nIdx * 2 - lnLen * 0.2; continue; }
    const pIdx = lp.indexOf(tok);
    if (pIdx >= 0) { total += 160 - pIdx * 0.5 - lpLen * 0.1; continue; }

    // Subsequence match on path, rewarding word boundaries.
    let qi = 0, score = 0, prevMatch = -2;
    for (let i = 0; i < lpLen && qi < tokLen; i++) {
      if (lp.charCodeAt(i) === tok.charCodeAt(qi)) {
        let boundary = i === 0;
        if (!boundary) {
          const prev = lp.charCodeAt(i - 1);
          boundary = prev === 47 || prev === 95 || prev === 45 || prev === 46; // / _ - .
        }
        score += 10 + (boundary ? 12 : 0) + (i === prevMatch + 1 ? 8 : 0);
        prevMatch = i;
        qi++;
      }
    }
    if (qi < tokLen) return -1;
    total += score - lpLen * 0.1;
  }
  return total;
}

export function buildEntries(filePaths) {
  const dirChildren = new Map();
  const files = [];
  for (let idx = 0; idx < filePaths.length; idx++) {
    const p = filePaths[idx];
    const slash = p.lastIndexOf("/");
    const name = slash >= 0 ? p.slice(slash + 1) : p;
    const dir = slash >= 0 ? p.slice(0, slash) : "";
    files.push({
      kind: "file",
      path: p,
      name,
      dir,
      lp: p.toLowerCase(),
      ln: name.toLowerCase(),
    });
    let child = p;
    let cur = dir;
    while (cur) {
      let set = dirChildren.get(cur);
      if (!set) {
        set = new Set();
        dirChildren.set(cur, set);
      }
      set.add(child);
      child = cur;
      const prevSlash = cur.lastIndexOf("/");
      cur = prevSlash >= 0 ? cur.slice(0, prevSlash) : "";
    }
  }
  const dirs = [];
  for (const [d, children] of dirChildren.entries()) {
    const slash = d.lastIndexOf("/");
    const name = slash >= 0 ? d.slice(slash + 1) : d;
    const parent = slash >= 0 ? d.slice(0, slash) : "";
    dirs.push({
      kind: "dir",
      path: d,
      name,
      dir: parent,
      lp: d.toLowerCase(),
      ln: name.toLowerCase(),
      count: children.size,
    });
  }
  dirs.sort((a, b) => a.path.localeCompare(b.path));
  return [...dirs, ...files];
}

export async function listFiles(exec, cwd, on, { ignore, windows = false } = {}) {
  const pats = cleanIgnore(ignore);
  const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on }).catch(() => null);
  if (top?.code === 0) {
    const root = top.stdout.trim();
    const gitExclude = pats.flatMap((p) => ["-x", p]);
    const res = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "ls-files", "--cached", "--others", ...gitExclude, "-z"], { cwd: root, on });
    if (res.code === 0) {
      // `--cached` still lists a file removed from the working tree: leave those out, opening one would fail.
      const gone = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "ls-files", "--deleted", "-z"], { cwd: root, on }).then((r) => (r.code === 0 ? new Set(r.stdout.split("\0").filter(Boolean)) : new Set()), () => new Set());
      const files = res.stdout.split("\0").filter(Boolean).filter((f) => !f.endsWith("/") && !gone.has(f));
      // Sub-repos (ignored or untracked in this repo, e.g. a scaffold folder holding several services) are invisible to the parent's git: list each on its own.
      const found = await exec("sh", ["-c", 'cd "$1" && find . -maxdepth 3 -name .git -not -path "./.git" -not -path "*/node_modules/*" -not -path "*/.venv/*" 2>/dev/null | sed "s|^\\./||; s|/\\.git$||"', "file-picker", root], { on }).catch(() => null);
      const nested = (found?.stdout ?? "").split("\n").filter(Boolean).slice(0, 20);
      const parts = await Promise.all(nested.map((dir) =>
        exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "ls-files", "--cached", "--others", ...gitExclude, "-z"], { cwd: `${root}/${dir}`, on })
          .then((r) => (r.code === 0 ? r.stdout.split("\0").filter(Boolean).map((f) => `${dir}/${f}`) : []))
          .catch(() => [])));
      return { root, files: capFiles([...files, ...parts.flat()], ignore) };
    }
  }
  const rgExclude = pats.flatMap((p) => ["--glob", `!${p}`]);
  const rgRes = await exec("rg", ["--no-config", "--files", "--null", "--hidden", "--no-ignore", "--glob", "!.git", ...rgExclude], { cwd, on }).catch(() => null);
  if (rgRes?.code === 0) {
    return {
      root: cwd,
      files: capFiles(rgRes.stdout.split("\0").filter(Boolean), ignore),
    };
  }
  if (!on && windows) {
    const r = await exec("powershell", ["-NoProfile", "-Command", "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($p) Get-ChildItem -LiteralPath $p -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\\\\\.git\\\\' } | Select-Object -First 4000 | ForEach-Object { $_.FullName.Substring($p.Length).TrimStart('\\') -replace '\\\\','/' } } '" + cwd.replace(/['‘’‚‛]/g, "$&$&") + "'"], { on });
    if (r.code !== 0) throw new Error(r.stderr || "Cannot list files");
    return { root: cwd, files: r.stdout.split(/\r?\n/).filter(Boolean).slice(0, MAX_FILES) };
  }
  const r = await exec("sh", ["-c", 'cd "$1" && find . -maxdepth 6 -not -path "./.git/*" -not -path "*/node_modules/*" -type f 2>/dev/null | sed "s|^\\./||" | head -n 5000', "file-picker", cwd], { on });
  if (r.code !== 0) throw new Error(r.stderr || "Cannot list files");
  return { root: cwd, files: capFiles(r.stdout.split("\n").filter(Boolean), ignore) };
}

export function cleanPathInput(raw) {
  let s = raw.trim();
  if (s.length >= 2 && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))) {
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith("file://")) {
    s = s.slice(7);
    try { s = decodeURIComponent(s); } catch {}
  }
  return s;
}

export function isDirectPath(q) {
  return q === "~" || q.startsWith("~/") || q.startsWith("/");
}

export function shortDir(dir, on, homeDir) {
  if (!dir) return "";
  if (!on) {
    const h = homeDir;
    if (h && dir === h) return "~";
    if (h && dir.startsWith(h + "/")) return "~" + dir.slice(h.length);
  }
  return dir;
}

export function expandLocalPath(q, on, homeDir) {
  if (on) return q;
  const h = homeDir;
  if (!h) return q;
  if (q === "~") return h;
  if (q.startsWith("~/")) return h + q.slice(1);
  return q;
}

export function joinFullPath(root, rel) {
  if (!root) return rel;
  if (root === "/") return "/" + rel;
  return `${root.replace(/[\\/]+$/, "")}/${rel}`;
}

export function splitParent(absPath) {
  const trimmed = absPath.length > 1 ? absPath.replace(/\/+$/, "") : absPath;
  const slash = trimmed.lastIndexOf("/");
  if (slash < 0) return { dir: "", base: trimmed };
  return { dir: slash === 0 ? "/" : trimmed.slice(0, slash), base: trimmed.slice(slash + 1) };
}

export const PATH_PROBE_SCRIPT = [
  'p="$1"',
  'case "$p" in "~") p="$HOME" ;; "~/"*) p="$HOME/${p#??}" ;; esac',
  'if [ -f "$p" ]; then',
  '  d=$(dirname -- "$p")',
  '  rd=$(cd -- "$d" 2>/dev/null && pwd) || rd="$d"',
  '  printf "F\\t%s\\t%s\\n" "$rd" "$(basename -- "$p")"',
  'elif [ -d "$p" ]; then',
  '  rd=$(cd -- "$p" 2>/dev/null && pwd) || rd="$p"',
  '  printf "D\\t%s\\t\\n" "$rd"',
  '  LC_ALL=C ls -1Ap -- "$rd" 2>/dev/null | head -n 2000',
  'else',
  '  d=$(dirname -- "$p")',
  '  b=$(basename -- "$p")',
  '  if [ -d "$d" ]; then',
  '    rd=$(cd -- "$d" 2>/dev/null && pwd) || rd="$d"',
  '    printf "P\\t%s\\t%s\\n" "$rd" "$b"',
  '    LC_ALL=C ls -1Ap -- "$rd" 2>/dev/null | head -n 2000',
  '  fi',
  'fi',
].join("\n");

export function parseProbeOutput(stdout, on, homeDir) {
  if (!stdout) return null;
  const lines = stdout.split("\n");
  const header = lines[0] ?? "";
  const [kind, dir, name] = header.split("\t");
  if (!kind || !dir) return null;
  const displayDir = shortDir(dir, on, homeDir);
  if (kind === "F" && name) {
    return {
      kind: "file",
      dir,
      entries: [
        {
          kind: "file",
          path: name,
          name,
          dir: displayDir,
          externalRoot: dir,
          lp: name.toLowerCase(),
          ln: name.toLowerCase(),
        },
      ],
    };
  }
  if (kind === "D" || kind === "P") {
    const dirs = [];
    const files = [];
    for (let i = 1; i < lines.length; i++) {
      const raw = lines[i];
      if (!raw) continue;
      const isDir = raw.endsWith("/");
      const entryName = isDir ? raw.slice(0, -1) : raw;
      if (!entryName) continue;
      const entry = isDir
        ? {
            kind: "dir",
            path: entryName,
            name: entryName,
            dir: displayDir,
            externalPath: joinFullPath(dir, entryName),
            lp: entryName.toLowerCase(),
            ln: entryName.toLowerCase(),
            count: null,
          }
        : {
            kind: "file",
            path: entryName,
            name: entryName,
            dir: displayDir,
            externalRoot: dir,
            lp: entryName.toLowerCase(),
            ln: entryName.toLowerCase(),
          };
      if (isDir) dirs.push(entry);
      else files.push(entry);
    }
    return {
      kind: kind === "D" ? "dir" : "partial",
      dir,
      partial: name || "",
      entries: [...dirs, ...files],
    };
  }
  return null;
}

export async function probePath(exec, rawPath, on, { windows = false, homeDir } = {}) {
  if (!on && windows) return null;
  const res = await exec("sh", ["-c", PATH_PROBE_SCRIPT, "file-picker-path", rawPath], { on }).catch(() => null);
  if (!res || res.code !== 0) return null;
  return parseProbeOutput(res.stdout, on, homeDir);
}

function scoreEntries(entries, tokens) {
  const scored = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const s = fuzzyScore(tokens, e.lp, e.ln);
    if (s >= 0) scored.push({ f: e, s });
  }
  scored.sort((a, b) => b.s - a.s || a.f.name.length - b.f.name.length || a.f.name.localeCompare(b.f.name));
  return scored.slice(0, MAX_SHOWN).map((x) => x.f);
}

const rank = (a, b) => b.s - a.s || a.f.path.length - b.f.path.length || (a.f.path < b.f.path ? -1 : a.f.path > b.f.path ? 1 : 0);

// The typed text as a query on the listing: "root/x" and "./x" mean "x".
function normalizeQuery(filter, root) {
  const q = (filter ?? "").trim();
  if (root && q.startsWith(root + "/")) return q.slice(root.length + 1);
  return q.startsWith("./") ? q.slice(2) : q;
}

// A fuzzy search that runs in slices, so no single script call runs long enough to be interrupted.
// step(n) scores n more entries and returns true when done; rows() is the best MAX_SHOWN so far.
// prev: a finished search; when the new query only extends it, only its matches are scanned again.
export function createSearch({ files, filter, scope = "", root = null, prev = null }) {
  const q = normalizeQuery(filter, root);
  const tokens = parseTokens(q);
  const operators = /[!'^$]/; // these can make a longer query match more
  const narrow = prev?.done && prev.files === files && prev.scope === scope && prev.q && q.startsWith(prev.q) && !operators.test(prev.q) && !operators.test(q);
  const source = !tokens.length ? [] : narrow ? prev.matches : files;
  const scopePrefix = scope ? scope + "/" : "";
  const matches = [], best = [];
  let i = 0;
  const search = {
    q, files, scope, matches,
    done: !source.length,
    step(n = Infinity) {
      for (const end = Math.min(source.length, i + n); i < end; i++) {
        const f = source[i];
        if (scopePrefix && !f.path.startsWith(scopePrefix)) continue;
        const s = fuzzyScore(tokens, scopePrefix ? f.lp.slice(scopePrefix.length) : f.lp, f.ln);
        if (s < 0) continue;
        matches.push(f);
        const hit = { f, s };
        if (best.length === MAX_SHOWN && rank(hit, best[MAX_SHOWN - 1]) >= 0) continue;
        let lo = 0, hi = best.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (rank(hit, best[mid]) < 0) hi = mid;
          else lo = mid + 1;
        }
        best.splice(lo, 0, hit);
        if (best.length > MAX_SHOWN) best.pop();
      }
      return (search.done = i >= source.length);
    },
    rows: () => best.map((x) => x.f),
  };
  return search;
}

// Rows for the list. files: buildEntries(); filter: raw query; scope: folder path or ""; openPaths: Set of open
// file paths; root: listing root; ext: { query, result } for a "~" or "/" query.
export function quickRows({ files, filter, scope = "", openPaths = new Set(), root = null, ext = null }) {
  const q = (filter ?? "").trim();
  const scopePrefix = scope ? scope + "/" : "";

  if (!q) {
    if (scope) {
      // Inside a folder: direct children first (dirs then files), then nested files.
      const directDirs = [];
      const directFiles = [];
      const nested = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (!f.path.startsWith(scopePrefix)) continue;
        if (f.dir === scope) {
          if (f.kind === "dir") directDirs.push(f);
          else directFiles.push(f);
        } else if (f.kind === "file") {
          nested.push(f);
        }
      }
      return [...directDirs, ...directFiles, ...nested].slice(0, MAX_SHOWN);
    }
    // At root: already-open files first, then top-level dirs, then files.
    const open = [];
    const topDirs = [];
    const rest = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.kind === "file" && openPaths.has(f.path)) open.push(f);
      else if (f.kind === "dir" && !f.dir) topDirs.push(f);
      else if (f.kind === "file") rest.push(f);
    }
    return [...open, ...topDirs, ...rest].slice(0, MAX_SHOWN);
  }

  const rawQ = cleanPathInput(filter);
  if (!scope && isDirectPath(rawQ)) {
    if (!ext || ext.query !== rawQ || !ext.result) return [];
    const res = ext.result;
    if (res.kind === "file") return res.entries;
    if (res.kind === "dir") return res.entries.slice(0, MAX_SHOWN);
    const tokens = parseTokens(res.partial || "");
    if (!tokens.length) return res.entries.slice(0, MAX_SHOWN);
    return scoreEntries(res.entries, tokens);
  }

  const search = createSearch({ files, filter, scope, root });
  search.step();
  return search.rows();
}

// What Enter or a click does on a row. secondary = Shift, Ctrl or Cmd held.
export function rowAction(row, secondary) {
  if (row.kind === "dir") {
    if (row.externalPath) return "enter-external";
    return secondary ? "reveal" : "enter";
  }
  return "open";
}

// Where a file row opens: { root, path } (re-rooted to cwd when the file lies under it), or null.
export function openTarget(row, { root, cwd }) {
  let r = root;
  let path = row.path;
  if (row.externalRoot) {
    const full = joinFullPath(row.externalRoot, row.path);
    if (root && full.startsWith(root + "/")) {
      r = root;
      path = full.slice(root.length + 1);
    } else {
      r = row.externalRoot;
      path = row.path;
    }
  }
  if (!r) return null;
  // The Files tab keys files by the space's cwd, not the git toplevel the listing comes from;
  // re-root so the same file is recognised (and reuses its tab) whichever way it is opened.
  const c = cwd?.replace(/[\\/]+$/, "");
  if (c && r !== c) {
    const full = joinFullPath(r, path);
    if (full.startsWith(c + "/")) {
      r = c;
      path = full.slice(c.length + 1);
    }
  }
  return { root: r, path };
}
