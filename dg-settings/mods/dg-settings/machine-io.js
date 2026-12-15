// machine-io.js: read, write and run on a machine through exec's `on` (null or "" = this computer).
// `rel` paths are relative to that machine's home, so no mod needs a remote's $HOME.
// Source of truth: dg-prs/mods/dg-prs/machine-io.js. The copies in other mods are byte-identical (cmp in the plan checks).

export const CHUNK = 12288;
export const STAGE_DIR = ".cache/herdr-mods";
export const PY = 'cd "$HOME" || exit 1; command -v python3 >/dev/null 2>&1 || { echo "python3 is not installed there" >&2; exit 127; }; f=$1; shift; exec python3 "$f" "$@"';
export const TASKS = 'b=$(command -v herdr-tasks 2>/dev/null) || b="$HOME/.local/bin/herdr-tasks"; [ -x "$b" ] || { echo "herdr-tasks is not installed there" >&2; exit 127; }; exec "$b" "$@"';
export const AGY = 'b=$(command -v agy 2>/dev/null || true); [ -x "$b" ] || b="$HOME/.local/bin/agy"; [ -x "$b" ] || b="$HOME/.gemini/antigravity-cli/bin/agy"; [ -x "$b" ] || { echo "agy is not installed there" >&2; exit 127; }; exec "$b" "$@"';

const first = (s) => String(s ?? "").trim().split("\n")[0];

export const onOf = (sel) => (typeof sel === "string" && sel ? sel : null);

export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// Splits text into pieces of at most `size` UTF-8 bytes, never inside a code point.
export function chunks(text, size = CHUNK) {
  const out = [];
  let cur = "", n = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    const b = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (n + b > size && cur) { out.push(cur); cur = ""; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out;
}

export const sh = (exec, on, script, args = [], opts = {}) => exec("sh", ["-c", script, "sh", ...args], { ...opts, on: onOf(on) });

export async function readOn(exec, on, rel) {
  const r = await sh(exec, on, 'f="$HOME/$1"; [ -f "$f" ] || exit 3; cat -- "$f"', [rel]);
  if (r.code === 3) return null;
  if (r.code !== 0) throw new Error(first(r.stderr) || `cannot read ~/${rel} (exit ${r.code})`);
  return r.stdout;
}

export async function writeOn(exec, on, rel, text) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const parts = chunks(String(text ?? ""));
  for (let i = 0; i < parts.length; i++) {
    const script = i === 0 ? 'umask 077; f="$HOME/$1.$3.tmp"; mkdir -p "$(dirname "$f")" && printf %s "$2" > "$f"' : 'printf %s "$2" >> "$HOME/$1.$3.tmp"';
    const r = await sh(exec, on, script, [rel, parts[i], id]);
    if (r.code !== 0) throw new Error(first(r.stderr) || `cannot write ~/${rel} (exit ${r.code})`);
  }
  const r = await sh(exec, on, 'mv -f "$HOME/$1.$2.tmp" "$HOME/$1"', [rel, id]);
  if (r.code !== 0) throw new Error(first(r.stderr) || `cannot write ~/${rel} (exit ${r.code})`);
}

const split = (name) => { const d = name.lastIndexOf("."); return d > 0 ? [name.slice(0, d), name.slice(d)] : [name, ""]; };

export const stagedName = (name, text) => { const [stem, ext] = split(name); return `${stem}-${fnv1a(text)}${ext}`; };

// Copies `text` to ~/STAGE_DIR/<stem>-<hash><ext> on the machine unless it is already there; removes older copies.
export async function stageOn(exec, on, name, text) {
  const rel = `${STAGE_DIR}/${stagedName(name, text)}`;
  if ((await sh(exec, on, '[ -s "$HOME/$1" ]', [rel])).code === 0) return rel;
  const [stem, ext] = split(name);
  await sh(exec, on, 'for g in "$HOME/$1/$2"-*"$3"; do [ "$g" = "$HOME/$1/$4" ] || rm -f "$g"; done', [STAGE_DIR, stem, ext, stagedName(name, text)]);
  await writeOn(exec, on, rel, text);
  return rel;
}

// A runner for a python script of this mod: here it runs in place; on a machine it is staged once and run there.
export async function pythonRunner(exec, readTextFile, on, localPath, cache = {}) {
  const m = onOf(on);
  if (!m) return (args, opts = {}) => exec("python3", [localPath, ...args], opts);
  cache[m] ??= (async () => {
    const text = await readTextFile(localPath);
    if (!text) throw new Error(`${localPath} is missing`);
    return stageOn(exec, m, localPath.split("/").pop(), text);
  })();
  let rel;
  try { rel = await cache[m]; } catch (e) { delete cache[m]; throw e; }
  return async (args, opts = {}) => {
    const r = await sh(exec, m, PY, [rel, ...args], opts);
    if (r.code === 2 && /can't open file/.test(r.stderr ?? "")) delete cache[m];
    return r;
  };
}

export const tasksOn = (exec, on, args, opts = {}) => sh(exec, on, TASKS, args, opts);
export const agyOn = (exec, on, args, opts = {}) => (onOf(on) ? sh(exec, on, AGY, args, opts) : exec("agy", args, opts));
