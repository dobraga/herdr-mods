// Adapted from herdr-powertools (github.com/stefanoginella/herdr-powertools, packages/git-panel, Apache-2.0, Copyright 2026 Stefano Ginella); changed: only the log/refs/numstat/name-status parsers and the time/initials/hash helpers are kept (status, stash and name checks dropped), hash returns a string, and pills() is new (the upstream history() pill logic as a pure function).
// What git is asked, and what its answers mean.
//
// Nothing here touches the app, so it runs under `node`: test a change to it there, against
// what a real `git` prints.

// A read writes nothing under .git (no index refresh or lock, no fsmonitor cookie): the panel
// watches that folder, and every refresh would start the next one.
export const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false"];

// Fields end with \x1f and records with \x1e: neither is in a name or a subject.
const FIELD = "\x1f", RECORD = "\x1e";

// The history of every branch, tag and remote branch, and of HEAD. Not `--all`: other tools
// keep refs of their own (refs/stash, a review tool's), and their commits would show as tips
// that belong to nothing. Before the first commit there is no HEAD to name.
export const logArgs = (limit, head = true) => ["log", "--branches", "--tags", "--remotes", ...(head ? ["HEAD"] : []), "--date-order", `-n${limit}`,
  "--format=%H%x1f%P%x1f%an%x1f%at%x1f%s%x1e"];

// [{ sha, parents, author, time (seconds), subject }], newest first.
export function parseLog(text) {
  const out = [];
  for (const record of text.split(RECORD)) {
    const f = record.replace(/^\n/, "").split(FIELD);
    if (f.length < 5 || !f[0]) continue;
    out.push({ sha: f[0], parents: f[1] ? f[1].split(" ") : [], author: f[2], time: Number(f[3]) || 0, subject: f[4] });
  }
  return out;
}

export const refArgs = ["for-each-ref", "--format=%(refname)%1f%(objectname)%1f%(*objectname)%1f%(upstream:short)%1f%(upstream:track)%1f%(creatordate:unix)%1f%(upstream:remotename)%1f%(upstream:remoteref)%1f%(if)%(worktreepath)%(then)Y%(end)%1f%(subject)%1e",
  "refs/heads", "refs/remotes", "refs/tags"];

// { heads, remotes, tags }. A head: { name, sha, upstream, ahead, behind, gone, time, remote,
// remoteBranch, checkedOut, subject }. A remote branch: { name ("origin/main"), remote, branch, sha, time, subject }. A tag:
// { name, sha (the commit it leads to), time }.
// `remoteNames`: the remotes, to tell where a remote's name ends when it has a slash in it.
export function parseRefs(text, remoteNames = []) {
  const heads = [], remotes = [], tags = [];
  for (const record of text.split(RECORD)) {
    const f = record.replace(/^\n/, "").split(FIELD);
    if (f.length < 8) continue;
    const [ref, sha, peeled, upstream, track, time, remote, remoteRef] = f;
    const subject = f.slice(9).join(FIELD);
    if (ref.startsWith("refs/heads/")) {
      heads.push({
        name: ref.slice(11), sha, subject, checkedOut: f[8] === "Y", upstream: upstream || null, time: Number(time) || 0,
        ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0), behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
        gone: track.includes("gone"), remote: remote || null,
        remoteBranch: remoteRef.startsWith("refs/heads/") ? remoteRef.slice(11) : null,
      });
    } else if (ref.startsWith("refs/remotes/")) {
      const name = ref.slice(13);
      const known = remoteNames.filter((r) => name.startsWith(`${r}/`)).sort((a, b) => b.length - a.length)[0];
      const slash = known ? known.length : name.indexOf("/");
      // `origin/HEAD` only says which branch the remote shows first.
      if (slash < 0 || name.endsWith("/HEAD")) continue;
      remotes.push({ name, remote: name.slice(0, slash), branch: name.slice(slash + 1), sha, subject, time: Number(time) || 0 });
    } else if (ref.startsWith("refs/tags/")) {
      tags.push({ name: ref.slice(10), sha: peeled || sha, time: Number(time) || 0 });
    }
  }
  return { heads, remotes, tags };
}
// `--numstat -z` (without renames): { path: { add, del, binary } }.
export function parseNumstat(text) {
  const out = {};
  for (const entry of text.split("\0")) {
    const [add, del, ...parts] = entry.split("\t");
    if (!parts.length) continue;
    out[parts.join("\t")] = { add: Number(add) || 0, del: Number(del) || 0, binary: add === "-" };
  }
  return out;
}

// `--name-status -z` (without renames): [{ path, mark }], in git's order.
export function parseNameStatus(text) {
  const f = text.split("\0"), out = [];
  for (let i = 0; i + 1 < f.length; i += 2) if (f[i]) out.push({ mark: f[i][0] === "T" ? "M" : f[i][0], path: f[i + 1] });
  return out;
}

// "3m", "5h", "2d", "6w", "4mo", "2y": how long ago, in as little room as it takes.
export function ago(seconds, now = Date.now() / 1000) {
  if (!seconds) return "";
  const s = Math.max(0, now - seconds);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 14) return `${Math.floor(s / 86400)}d`;
  if (s < 86400 * 60) return `${Math.floor(s / (86400 * 7))}w`;
  if (s < 86400 * 365) return `${Math.floor(s / (86400 * 30))}mo`;
  return `${Math.floor(s / (86400 * 365))}y`;
}

// An author's initials, for the circle in a commit's row: the first letter of the first and of
// the last word of the name ("Ada Lovelace": AL), or the first two of a name of one word. What
// is in brackets is left out ("dependabot[bot]": DE), and an address is cut at its @.
export function initials(name) {
  const words = String(name ?? "").replace(/[\[(<].*?[\])>]/g, " ").split("@")[0].split(/[\s._\-]+/).filter(Boolean);
  if (!words.length) return "?";
  const first = Array.from(words[0]), last = words.length > 1 ? Array.from(words[words.length - 1]) : [];
  return (first[0] + (last[0] ?? first[1] ?? "")).toUpperCase();
}

// A day and a time, for a commit's own line: "22 Nov 2026, 14:05".
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function when(seconds) {
  if (!seconds) return "";
  const d = new Date(seconds * 1000), two = (n) => String(n).padStart(2, "0");
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

// A short number that changes when the text does: to tell whether anything moved.
export function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h);
}

// What points at each commit: Map<sha, [{kind: "branch"|"remote"|"tag"|"detached", name, current?}]>.
// A local branch synced with its upstream hides that remote's pill; the current one comes first.
export function pills(refs, { branch = null, head = null } = {}) {
  const out = new Map(), add = (sha, pill) => { if (!out.has(sha)) out.set(sha, []); out.get(sha).push(pill); };
  const synced = new Set();
  for (const h of refs.heads ?? []) {
    if (h.upstream && (refs.remotes ?? []).some((r) => r.name === h.upstream && r.sha === h.sha)) synced.add(h.upstream);
    add(h.sha, { kind: "branch", name: h.name, current: h.name === branch });
  }
  for (const r of refs.remotes ?? []) if (!synced.has(r.name)) add(r.sha, { kind: "remote", name: r.name });
  for (const t of refs.tags ?? []) add(t.sha, { kind: "tag", name: t.name });
  if (head && !branch) add(head, { kind: "detached", name: "HEAD", current: true });
  for (const list of out.values()) list.sort((a, b) => Number(Boolean(b.current)) - Number(Boolean(a.current)));
  return out;
}
