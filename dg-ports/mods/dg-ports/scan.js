// Listening TCP ports on a machine, matched to the spaces whose git checkout they run in.
// Adapted from VladTemp27/herdr-mods live-ports/mods/live-ports/scan.js at commit
// df13c8791d92eaf22b1601708a7664e7390bb30b (Apache License 2.0, see NOTICE).
// Changes from upstream: Windows/WSL support dropped; `reachable` is true only for this computer; folder.svg
// is not used; the parsers, ownerOf, groupPorts and scanMachine are exported as pure functions taking
// `exec` as a parameter (tests pass a fake), and owners come in as { id, root } entries.

// Keyed by machine as well: pids and folders mean different things on different machines.
const key = (on, x) => JSON.stringify([on, x]);

// `lsof -F` records: p<pid>, c<command>, n<address>.
export function parseLsof(text) {
  const seen = new Map();
  let pid = null;
  let name = null;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const tag = line[0];
    const value = line.slice(1);
    if (tag === "p") pid = Number(value);
    else if (tag === "c") name = value;
    else if (tag === "n") {
      const m = value.match(/^(.*):(\d+)$/);
      if (!m || !pid) continue;
      const port = Number(m[2]);
      const k = `${pid}:${port}`;
      if (!seen.has(k)) seen.set(k, { pid, port, name, bind: m[1] });
    }
  }
  return [...seen.values()].sort((a, b) => a.port - b.port);
}

// Linux without lsof: `ss -ltnpH` lines (`LISTEN 0 5 127.0.0.1:5173 0.0.0.0:* users:(("node",pid=12,fd=3))`)
// rewritten as lsof records, so one parser reads both.
export function parseSs(text) {
  const records = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const local = line.trim().split(/\s+/)[3];
    for (const m of line.matchAll(/\("([^"]*)",pid=(\d+)/g)) records.push(`p${m[2]}`, `c${m[1]}`, `n${local}`);
  }
  return parseLsof(records.join("\n"));
}

// Windows: `netstat -ano -p tcp` LISTENING rows (`TCP 127.0.0.1:8000 0.0.0.0:0 LISTENING 12096`), one entry per pid:port.
export function parseNetstat(text) {
  const seen = new Map();
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = line.trim().match(/^TCP\s+(\S+):(\d+)\s+\S+\s+LISTENING\s+(\d+)$/i);
    if (!m || !Number(m[3])) continue;
    const k = `${m[3]}:${m[2]}`;
    if (!seen.has(k)) seen.set(k, { pid: Number(m[3]), port: Number(m[2]), name: null, bind: m[1], win: true });
  }
  return [...seen.values()].sort((a, b) => a.port - b.port);
}

// `tasklist /FO CSV /NH` rows ("node.exe","123",...): Map pid -> image name without .exe.
export function parseTasklist(text) {
  const out = new Map();
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)","(\d+)"/);
    if (m) out.set(Number(m[2]), m[1].replace(/\.exe$/i, ""));
  }
  return out;
}

// `lsof -d cwd -F n` (or the /proc fallback, same records): Map pid -> folder.
export function parseCwds(text) {
  const out = new Map();
  let pid = null;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (line[0] === "p") pid = Number(line.slice(1));
    else if (line[0] === "n" && pid && line.length > 1) out.set(pid, line.slice(1));
  }
  return out;
}

const inside = (path, root) => path === root || path.startsWith(`${root}/`);

// The space id whose git root holds `folder` (the deepest root wins), or null.
export function ownerOf(folder, owners) {
  if (!folder) return null;
  let best = null;
  for (const o of owners ?? []) if (inside(folder, o.root) && (!best || o.root.length > best.root.length)) best = o;
  return best ? best.id : null;
}

// listeners: parseLsof output; cwds: Map pid -> folder; owners: { id, root }[].
export function groupPorts(listeners, cwds, owners) {
  const bySpace = {};
  const external = [];
  for (const l of listeners) {
    const port = { port: l.port, pid: l.pid, name: l.name ?? `PID ${l.pid}`, bind: l.bind, ...(l.win ? { win: true } : {}) };
    const id = ownerOf(cwds.get(l.pid), owners);
    if (id) (bySpace[id] ??= []).push(port);
    else external.push(port);
  }
  return { bySpace, external };
}

const LOOPBACK = new Set(["127.0.0.1", "[::1]", "localhost"]);

async function listeners(exec, on) {
  const r = await exec("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-F", "pcn"], { on }).catch(() => null);
  if (r) return parseLsof(r.stdout);
  const ss = await exec("ss", ["-ltnpH"], { on }).catch((e) => (on === null ? null : Promise.reject(e)));
  if (ss) return parseSs(ss.stdout);
  // This computer has neither: Windows.
  const found = parseNetstat((await exec("netstat", ["-ano", "-p", "tcp"], { on })).stdout);
  const names = await exec("tasklist", ["/FO", "CSV", "/NH"], { on }).then((r) => parseTasklist(r.stdout), () => new Map());
  // Windows services listen on every interface (0.0.0.0, ::); a dev server you started listens on loopback.
  return found.filter((l) => LOOPBACK.has(l.bind)).map((l) => ({ ...l, name: names.get(l.pid) ?? null }));
}

async function loadCwds(exec, on, pids, cache) {
  const missing = pids.filter((p) => !cache.has(key(on, p)));
  if (!missing.length) return;
  const r = await exec("lsof", ["-a", "-d", "cwd", "-F", "n", "-p", missing.join(",")], { on })
    // No lsof: the same records from /proc; none on Windows, where the ports then count as "other".
    .catch(() => exec("sh", ["-c", 'for p; do printf "p%s\\nn%s\\n" "$p" "$(readlink "/proc/$p/cwd")"; done', "sh", ...missing.map(String)], { on }))
    .catch(() => ({ stdout: "" }));
  const found = parseCwds(r.stdout);
  for (const p of missing) cache.set(key(on, p), found.get(p) ?? null);
}

async function gitRoot(exec, on, folder, cache) {
  const k = key(on, folder);
  if (cache.has(k)) return cache.get(k);
  const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder, on }).catch(() => null);
  const root = r?.code === 0 ? r.stdout.trim() : null;
  cache.set(k, root);
  return root;
}

// { id, root }[] for the spaces on machine `on`: the git roots of a space's folder and of each of its panes' folders.
export async function spaceOwners(exec, on, spaceList, paneList, ctx) {
  const out = [];
  for (const s of spaceList) {
    if ((s.machine ?? null) !== on) continue;
    const tabs = new Set((s.tabs ?? []).map((t) => t.id));
    const folders = new Set([s.folder, ...paneList.filter((p) => tabs.has(p.tab)).map((p) => p.cwd)]);
    for (const f of folders) {
      const root = f && (await gitRoot(exec, on, f, ctx.rootCache));
      if (root && !out.some((o) => o.id === s.id && o.root === root)) out.push({ id: s.id, root });
    }
  }
  return out;
}

// One machine. ctx = { owners, cwdCache: Map, rootCache: Map } (the caches live as long as the mod).
// Returns { bySpace, external } with `machine` and `reachable` added to each port.
export async function scanMachine(exec, on, ctx) {
  const found = await listeners(exec, on);
  const live = new Set(found.map((l) => key(on, l.pid)));
  for (const k of ctx.cwdCache.keys()) if (JSON.parse(k)[0] === on && !live.has(k)) ctx.cwdCache.delete(k);
  await loadCwds(exec, on, [...new Set(found.map((l) => l.pid))], ctx.cwdCache);
  const cwds = new Map(found.map((l) => [l.pid, ctx.cwdCache.get(key(on, l.pid))]));
  const g = groupPorts(found, cwds, ctx.owners);
  const reachable = on === null;
  const tag = (p) => ({ ...p, machine: on, reachable });
  return {
    bySpace: Object.fromEntries(Object.entries(g.bySpace).map(([id, l]) => [id, l.map(tag)])),
    external: g.external.map(tag),
  };
}

// Ports whose process name contains one of the `ignore` entries (case-insensitive) are dropped.
export function dropIgnored({ bySpace, external }, ignore) {
  const words = (ignore ?? []).map((w) => w.toLowerCase());
  if (!words.length) return { bySpace, external };
  const keep = (p) => !words.some((w) => String(p.name).toLowerCase().includes(w));
  return {
    bySpace: Object.fromEntries(Object.entries(bySpace).map(([k, l]) => [k, l.filter(keep)]).filter(([, l]) => l.length)),
    external: external.filter(keep),
  };
}

// A port forwarded to this computer is an ssh process here and the real server on the machine it comes from:
// keep the machine's entry and drop the ssh mirror with the same number.
export function dropMirrors({ bySpace, external }) {
  const remote = new Set();
  for (const p of [...Object.values(bySpace).flat(), ...external]) if (p.machine != null) remote.add(p.port);
  const keep = (p) => !(p.machine == null && /^ssh$/i.test(p.name) && remote.has(p.port));
  return {
    bySpace: Object.fromEntries(Object.entries(bySpace).map(([k, l]) => [k, l.filter(keep)]).filter(([, l]) => l.length)),
    external: external.filter(keep),
  };
}
