// Pure helpers for Search in Project (no herdr / gpui-kit imports, so node:test can load it).
//
// Design decisions:
// - ignoreArgs(engine, list) builds the excludes; rgArgs and gitGrepArgs call it. rg gets
//   `--glob !<name>` pairs before `-e`; the git argv always ends with `--` followed by the
//   `:(exclude,glob)` pathspecs (none when the list is empty).
// - `ignore` is a string[] of names, or undefined for DEFAULT_IGNORE. [] means "ignore nothing"
//   (the caller passes [] when Settings > Files "use the ignore list" is off).
// - parseOutput does NOT assume its input is already ignore-filtered. It applies the ignore list
//   itself (applyIgnore) and caps AFTER filtering, so ignored hits never consume the cap.
//   parseOutput(stdout, engine, {max = 500, ignore}) -> {matches, capped}; ignore undefined = default list.
// - The argv returned by rgArgs / gitGrepArgs is what follows the program name ("rg" / "git").

export const MAX_MATCHES = 500;

// keep in sync with dg-file-picker/mods/dg-file-picker/quick-open.js ignoreFilter
export const DEFAULT_IGNORE = ["*.pyc", "__pycache__", ".venv", "venv", "node_modules", ".git", ".DS_Store", ".mypy_cache", ".pytest_cache", ".ruff_cache"];

// keep in sync with dg-file-picker/mods/dg-file-picker/quick-open.js ignoreFilter
// Entry: trimmed, trailing "/" removed. Without "*" it matches a path segment exactly; with "*"
// (e.g. "*.ext") it is a glob over one segment. A path is hidden if any segment matches.
function cleanList(list) {
  const src = Array.isArray(list) ? list : DEFAULT_IGNORE;
  return src.map((x) => String(x).trim().replace(/\/+$/, "")).filter(Boolean);
}

// keep in sync with dg-file-picker/mods/dg-file-picker/quick-open.js ignoreFilter
export function ignoreMatcher(list) {
  const names = new Set(), globs = [];
  for (const x of cleanList(list)) {
    if (x.includes("*")) globs.push(new RegExp("^" + x.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"));
    else names.add(x);
  }
  if (!names.size && !globs.length) return () => false;
  return (path) => {
    for (const seg of String(path).split(/[\\/]/)) if (names.has(seg) || globs.some((g) => g.test(seg))) return true;
    return false;
  };
}

export function applyIgnore(matches, list) {
  const hidden = ignoreMatcher(list);
  return matches.filter((m) => !hidden(m.path));
}

export function ignoreArgs(engine, list) {
  const out = [];
  for (const name of cleanList(list)) {
    if (engine === "rg") out.push("--glob", `!${name}`);
    else out.push(`:(exclude,glob)**/${name}`, `:(exclude,glob)**/${name}/**`);
  }
  return out;
}

export function rgArgs({ query, matchCase, regex, word, ignore } = {}) {
  return [
    "--no-config", "--null", "--line-number", "--column", "--no-heading", "--color", "never",
    "--hidden", "--no-ignore", "--glob", "!.git",
    "--max-count", "100", "--max-columns", "300", "--max-columns-preview",
    matchCase ? "-s" : "-i",
    ...(regex ? [] : ["-F"]),
    ...(word ? ["-w"] : []),
    ...ignoreArgs("rg", ignore),
    "-e", query,
  ];
}

export function gitGrepArgs({ query, matchCase, regex, word, ignore } = {}) {
  return [
    "--no-optional-locks", "grep", "--no-color", "-z", "-n", "--column", "-I", "--untracked", "--no-exclude-standard",
    ...(matchCase ? [] : ["-i"]),
    regex ? "-E" : "-F",
    ...(word ? ["-w"] : []),
    "-e", query,
    "--", ...ignoreArgs("git", ignore),
  ];
}

export function parseOutput(stdout, engine, { max = MAX_MATCHES, ignore } = {}) {
  const all = [];
  for (let raw of String(stdout || "").split("\n")) {
    if (raw.endsWith("\r")) raw = raw.slice(0, -1);
    if (!raw) continue;
    const nul = raw.indexOf("\0");
    if (nul < 0) continue;
    let path = raw.slice(0, nul);
    const rest = raw.slice(nul + 1);
    let m;
    if (engine === "git") m = /^(\d+)\0(\d+)\0([\s\S]*)$/.exec(rest);
    else m = /^(\d+):(\d+):([\s\S]*)$/.exec(rest);
    if (!m) continue;
    if (path.startsWith("./")) path = path.slice(2);
    all.push({ path, line: Number(m[1]), col: Number(m[2]), text: m[3] });
  }
  const kept = applyIgnore(all, ignore);
  return { matches: kept.slice(0, max), capped: kept.length > max };
}

export function groupByFile(matches) {
  const by = new Map();
  for (const m of matches) {
    let g = by.get(m.path);
    if (!g) by.set(m.path, (g = { path: m.path, matches: [] }));
    g.matches.push(m);
  }
  return [...by.values()];
}

const isWord = (c) => c !== undefined && /\w/.test(c);

export function highlightRanges({ text, query, matchCase, regex, word, col } = {}) {
  text = String(text ?? "");
  if (!query) return [];
  const out = [];
  if (regex) {
    let re;
    try { re = new RegExp(word ? `\\b(?:${query})\\b` : query, "g" + (matchCase ? "" : "i")); } catch { re = null; }
    if (re) {
      let m;
      while ((m = re.exec(text))) {
        if (m[0] === "") { re.lastIndex++; continue; }
        out.push([m.index, m.index + m[0].length]);
      }
      return out;
    }
    // Dialect gap: one range at the engine's byte column, converted to a UTF-16 offset.
    if (!col || col < 1) return [];
    const bytes = new TextEncoder().encode(text);
    const start = new TextDecoder().decode(bytes.slice(0, col - 1)).length;
    if (start >= text.length) return [];
    return [[start, Math.min(text.length, start + query.length)]];
  }
  // Lower-case per character and keep any whose lower case changes its length (İ), so offsets still index `text`.
  const hay = matchCase ? text : [...text].map((c) => { const l = c.toLowerCase(); return l.length === c.length ? l : c; }).join("");
  const needle = matchCase ? query : query.toLowerCase();
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) {
    const end = i + needle.length;
    if (word && (isWord(text[i - 1]) || isWord(text[end]))) continue;
    out.push([i, end]);
  }
  return out;
}
