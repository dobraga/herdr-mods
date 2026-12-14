// Offers one click to resume the Claude sessions a restart stopped. Herdr itself restores
// spaces, tabs and shells; this mod only remembers which kept terminal ran which Claude
// session (snapshot.json) and, after a restart, types `claude --resume <id>` into the shell.
// A floating block (bottom, end): it renders nothing unless a session was lost.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { appHome, checking, exec, focused, hc, home, notify, readTextFile, theme, writeTextFile } from "herdr";
import { next, isClaude, canSend, candidates, parseSession, projectDir, resumeLine, isNu } from "./restore.js";
import { blocker, parseSettings, parseAutoResume, parseActivity, parseHibernated, wakeTargets } from "./hibernate.js";

const TICK_MS = 15000;
const HIDE_MS = 60000; // a resumed row stays hidden until Claude shows as the foreground program
const FOCUS_MS = 1000; // focus poll: wakes hibernated sessions (no hc call unless the tab has an entry)
const EXIT_MS = 15000; // a hibernated Claude may still be exiting this long
const WAKE_RETRY_MS = 5000; // pause before retrying a wake that kept its entry

export default class SessionRestore extends View {
  init(_props, cx) {
    this.cx = cx;
    this.dir = `${appHome()}/data/dg-session-restore`;
    this.file = `${this.dir}/snapshot.json`;
    this.snapshot = { version: 1, sessions: {} };
    this.onDisk = null; // text last read from / written to the snapshot file
    this.lost = [];
    this.resumed = new Map(); // address -> hide-until (ms), in memory only
    this.bootId = null;
    this.busy = false;
    this.acting = false;
    this.tried = new Set(); // address+session already auto-resumed once
    this.settingsFile = `${this.dir}/settings.json`;
    this.hibFile = `${this.dir}/hibernated.json`;
    this.settings = { enabled: false, idleMinutes: 30 };
    this.autoResume = true; // restart auto-resume, settings.json `autoResume: false` turns it off
    this.hib = { version: 1, entries: {} };
    this.hibOnDisk = null; // text last read from / written to hibernated.json
    this.seenAt = new Map(); // herdr tab id -> last ms it was seen focused
    this.startedAt = Date.now();
    this.refused = new Set(); // sessionIds that ignored SIGTERM: never retried this boot
    this.wakeRetryAt = 0;
    if (checking()) return;
    this.ready = this.load();
    cx.timer.after(2000, (c) => void this.tick(c));
    cx.timer.every(TICK_MS, (c) => void this.tick(c));
    cx.timer.every(FOCUS_MS, (c) => void this.watchFocus(c));
  }

  async load() {
    try {
      const r = await exec("cat", ["/proc/sys/kernel/random/boot_id"]);
      this.bootId = r.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
    } catch {
      this.bootId = null;
    }
    try {
      this.onDisk = (await readTextFile(this.file)) ?? null;
      const o = this.onDisk ? JSON.parse(this.onDisk) : null;
      if (o && o.version === 1 && o.sessions && typeof o.sessions === "object") {
        // A hand-damaged entry (not an object, no sessionId or cwd) would be reported as a lost session that cannot resume: drop it.
        for (const [k, e] of Object.entries(o.sessions)) if (!e || typeof e.sessionId !== "string" || typeof e.cwd !== "string") delete o.sessions[k];
        this.snapshot = o;
      }
    } catch {
      // absent or unreadable: start empty
    }
    try {
      this.hibOnDisk = (await readTextFile(this.hibFile)) ?? null;
      if (this.hibOnDisk) this.hib = parseHibernated(this.hibOnDisk);
    } catch {
      // absent or unreadable: start empty
    }
  }

  async save() {
    const text = JSON.stringify(this.snapshot, null, 2) + "\n";
    if (text === this.onDisk) return;
    await exec("mkdir", ["-p", this.dir]);
    try {
      await writeTextFile(this.file, text, this.onDisk);
    } catch {
      // stale expectation: re-read the file once and retry
      this.onDisk = (await readTextFile(this.file).catch(() => null)) ?? null;
      await writeTextFile(this.file, text, this.onDisk);
    }
    this.onDisk = text;
  }

  async saveHib() {
    const text = JSON.stringify(this.hib, null, 2) + "\n";
    if (text === this.hibOnDisk) return;
    await exec("mkdir", ["-p", this.dir]);
    try {
      await writeTextFile(this.hibFile, text, this.hibOnDisk);
    } catch {
      // stale expectation: re-read the file once and retry
      this.hibOnDisk = (await readTextFile(this.hibFile).catch(() => null)) ?? null;
      await writeTextFile(this.hibFile, text, this.hibOnDisk);
    }
    this.hibOnDisk = text;
  }

  // One poll. Any hc/exec failure skips the tick without writing.
  async tick(cx) {
    if (this.busy || this.acting) return;
    this.busy = true;
    try {
      await this.ready;
      const ls = await hc(["ls", "--all", "--json"]);
      if (ls.code !== 0) return;
      const rows = JSON.parse(ls.stdout).terminals;
      if (!Array.isArray(rows)) return;
      const addrs = candidates(rows, this.snapshot);
      const gets = {};
      const sessions = {};
      const acts = {};
      for (const a of addrs) {
        if (!rows.some((r) => r.address === a && r.state === "live")) continue;
        let info;
        try {
          const g = await hc(["get", a, "--json"]);
          if (g.code !== 0) continue; // vanished terminal: skip it, not the tick
          info = JSON.parse(g.stdout);
        } catch {
          continue;
        }
        gets[a] = info;
        if (isClaude(info) && info.foreground.pid !== info.pid && !(info.foreground.pid in sessions)) {
          let text = null;
          try {
            text = await readTextFile(`${home()}/.claude/sessions/${info.foreground.pid}.json`);
          } catch {
            text = null; // no sessions file: no session, not an error
          }
          const s = text ? parseSession(text) : null;
          if (s) sessions[String(info.foreground.pid)] = s;
          const act = text ? parseActivity(text) : null;
          if (act) acts[String(info.foreground.pid)] = act;
        }
      }
      if (this.acting) return;
      const res = next(this.snapshot, { rows, gets, sessions }, this.bootId, Date.now());
      this.snapshot = res.snapshot;
      this.lost = res.lost;
      await this.save();
      let st = null;
      try {
        st = await readTextFile(this.settingsFile);
      } catch {
        st = null; // no settings file: hibernate off
      }
      this.settings = parseSettings(st);
      this.autoResume = parseAutoResume(st);
      if (rows.length && !this.acting) {
        await this.pruneHib(rows);
        if (this.settings.enabled && !this.acting) await this.hibernatePass(rows, gets, sessions, acts, cx);
      }
    } catch {
      return; // skip the tick
    } finally {
      this.busy = false;
      cx.notify();
    }
    if (!this.autoResume) return; // off: the card still offers Resume all, nothing is typed on its own
    const fresh = this.visible().filter((l) => !this.tried.has(l.address + l.sessionId));
    if (fresh.length && !this.acting) { // resumeAll returns at once while something else acts: do not mark them tried then
      for (const l of fresh) this.tried.add(l.address + l.sessionId);
      await this.resumeAll(cx); // auto-resume, no prompt; failures stay on the card
    }
  }

  // Drop hibernated entries whose terminal is gone or no longer live.
  async pruneHib(rows) {
    let changed = false;
    for (const a of Object.keys(this.hib.entries)) {
      const r = rows.find((x) => x.address === a);
      if (!r || r.state !== "live") {
        delete this.hib.entries[a];
        changed = true;
      }
    }
    if (!changed) return;
    try {
      await this.saveHib();
    } catch {
      // the next tick retries the write
    }
  }

  async hibernatePass(rows, gets, sessions, acts, cx) {
    const focusedTab = focused()?.tab;
    const live = Object.keys(gets).filter((a) => rows.some((r) => r.address === a && r.state === "live"));
    // The focus id and the herdr.tab label must be the same id, else nothing is hibernated.
    if (!focusedTab || !live.some((a) => gets[a].labels?.["herdr.tab"] === focusedTab)) return;
    const { idleMinutes } = this.settings;
    for (const addr of live) {
      if (this.acting) return;
      const info = gets[addr];
      if (!isClaude(info) || info.foreground.pid === info.pid) continue;
      const key = String(info.foreground.pid);
      const s = sessions[key];
      const act = acts[key];
      if (!s || !act || this.refused.has(act.sessionId)) continue;
      const session = { ...s, ...act };
      const tab = info.labels?.["herdr.tab"];
      const input = {
        settings: this.settings,
        row: rows.find((r) => r.address === addr),
        info,
        session,
        focusedTab,
        lastFocusedAt: this.seenAt.get(tab) ?? this.startedAt,
        now: Date.now(),
        children: [],
        subagentRecent: false,
      };
      if (blocker(input) !== null) continue; // cheap pre-check; ps and find only for candidates
      try {
        const ps = await exec("ps", ["--ppid", key, "-o", "args="]);
        // procps exits 1 with no output when there are no children
        const none = ps.code === 1 && !ps.stdout.trim() && !ps.stderr.trim();
        input.children = ps.code === 0 || none ? ps.stdout : null;
        const dir = `${home()}/.claude/projects/${projectDir(s.cwd)}`;
        const f = await exec("sh", ["-c",
          'test -f "$1/$3.jsonl" || exit 3; test -d "$1/$3/subagents" || exit 0; find "$1/$3/subagents" -maxdepth 1 -name "agent-*.jsonl" -mmin "-$2" -print -quit',
          "sh", dir, String(idleMinutes), act.sessionId]);
        input.subagentRecent = f.code === 0 ? f.stdout.trim() !== "" : null; // failure or no transcript: unknown, blocks
        input.now = Date.now();
        if (blocker(input) !== null) continue;
      } catch {
        continue;
      }
      await this.hibernate(addr, info, session, cx);
    }
  }

  async hibernate(addr, info, session, cx) {
    if (this.acting) return;
    this.acting = true;
    const where = info.labels?.where || addr;
    let wrote = false;
    try {
      const fgPid = info.foreground.pid;
      const tab = info.labels["herdr.tab"];
      let text = null;
      try {
        text = await readTextFile(`${home()}/.claude/sessions/${fgPid}.json`);
      } catch {
        text = null;
      }
      const act = text ? parseActivity(text) : null;
      if (!act || act.sessionId !== session.sessionId || act.status !== "idle") return;
      if (focused()?.tab === tab) return;
      this.hib.entries[addr] = {
        sessionId: session.sessionId,
        cwd: session.cwd,
        where,
        space: info.labels["herdr.space"],
        tab,
        at: Date.now(),
      };
      await this.saveHib();
      wrote = true;
      const k = await exec("kill", ["-TERM", String(fgPid)]);
      if (k.code !== 0) throw new Error(k.stderr);
      await this.dropEntries([addr]);
      await exec("sleep", ["3"]);
      const g = await hc(["get", addr, "--json"]);
      if (g.code !== 0) throw new Error(g.stderr);
      if (isClaude(JSON.parse(g.stdout))) {
        // kill returned 0 but Claude ignored SIGTERM: undo
        delete this.hib.entries[addr];
        this.refused.add(session.sessionId);
        await this.saveHib();
        notify({ title: `Claude did not exit in ${where}`, level: "error" });
      }
    } catch {
      notify({ title: `Could not hibernate ${where}`, level: "error" });
      if (wrote) {
        delete this.hib.entries[addr];
        await this.saveHib().catch(() => {});
      }
    } finally {
      this.acting = false;
      cx.notify();
    }
  }

  // 1 s timer: remembers when each tab was last seen focused and wakes hibernated sessions of the focused tab.
  async watchFocus(cx) {
    const f = focused();
    if (!f?.tab) return;
    this.seenAt.set(f.tab, Date.now());
    if (this.acting || Date.now() < this.wakeRetryAt) return;
    if (wakeTargets(this.hib, f.tab).length) await this.wake(f.tab, cx);
  }

  async wake(tab, cx) {
    if (this.acting) return;
    this.acting = true;
    let kept = false;
    let changed = false;
    try {
      for (const addr of wakeTargets(this.hib, tab)) {
        const e = this.hib.entries[addr];
        const label = e.where || addr;
        const drop = () => {
          delete this.hib.entries[addr];
          changed = true;
        };
        try {
          const g = await hc(["get", addr, "--json"]);
          if (g.code !== 0) {
            drop();
            continue;
          }
          const info = JSON.parse(g.stdout);
          if (info.state !== "live") {
            drop();
            continue;
          }
          if (isClaude(info)) {
            // still exiting for EXIT_MS after the stop, else already running again
            if (Date.now() - e.at < EXIT_MS) kept = true;
            else drop();
            continue;
          }
          if (!canSend(info)) {
            kept = true; // busy shell: try again later
            continue;
          }
          let ok = false;
          if (e.cwd) {
            const t = await exec("test", ["-s", `${home()}/.claude/projects/${projectDir(e.cwd)}/${e.sessionId}.jsonl`]);
            ok = t.code === 0;
          }
          if (!ok) {
            notify({ title: `Nothing to resume in ${label}`, level: "warning" });
            drop();
            continue;
          }
          const s = await hc(["send", addr, resumeLine(e, isNu(info) ? "nu" : "")]);
          if (s.code !== 0) throw new Error(s.stderr);
          drop();
        } catch {
          notify({ title: `Could not resume ${label}`, level: "error" });
          kept = true;
        }
      }
      if (changed) await this.saveHib().catch(() => {});
    } finally {
      if (kept) this.wakeRetryAt = Date.now() + WAKE_RETRY_MS;
      this.acting = false;
      cx.notify();
    }
  }

  visible() {
    const now = Date.now();
    for (const [a, until] of this.resumed) if (until <= now) this.resumed.delete(a);
    return this.lost.filter((l) => !this.resumed.has(l.address));
  }

  async dropEntries(addrs) {
    for (const a of addrs) delete this.snapshot.sessions[a];
    this.lost = this.lost.filter((l) => !addrs.includes(l.address));
    try {
      await this.save();
    } catch {
      // the next tick retries the write
    }
  }

  async dismiss(cx) {
    if (this.acting) return;
    this.acting = true;
    try {
      await this.dropEntries(this.visible().map((l) => l.address));
    } finally {
      this.acting = false;
      cx.notify();
    }
  }

  async resumeAll(cx) {
    if (this.acting) return;
    this.acting = true;
    let done = 0;
    try {
      for (const l of this.visible()) {
        const label = l.where || l.address;
        if (!l.cwd) {
          notify({ title: `No folder recorded for ${label}`, level: "warning" });
          continue;
        }
        try {
          // Right before typing: still an idle shell?
          const g = await hc(["get", l.address, "--json"]);
          if (g.code !== 0) throw new Error(g.stderr);
          const info = JSON.parse(g.stdout);
          if (!canSend(info)) continue;
          const dir = `${home()}/.claude/projects/${projectDir(l.cwd)}`;
          const t = await exec("test", ["-s", `${dir}/${l.sessionId}.jsonl`]);
          if (t.code !== 0) {
            notify({ title: `Nothing to resume in ${label}`, level: "warning" });
            await this.dropEntries([l.address]);
            continue;
          }
          if (!this.lost.some((x) => x.address === l.address)) continue; // dismissed meanwhile
          const s = await hc(["send", l.address, resumeLine(l, isNu(info) ? "nu" : "")]);
          if (s.code !== 0) throw new Error(s.stderr);
          this.resumed.set(l.address, Date.now() + HIDE_MS);
          done++;
        } catch {
          notify({ title: `Could not resume ${label}`, level: "error" });
        }
        cx.notify();
      }
      if (done) notify({ title: `Resumed ${done}`, level: "success" });
    } finally {
      this.acting = false;
      cx.notify();
    }
  }

  render(cx) {
    const rows = this.visible();
    if (!rows.length) return div();
    const t = theme();
    const stop = (_e, c) => c.stop_propagation();
    const btn = (id, label, fn, primary) =>
      div().id(id).px(9).py(3).rounded(5).text_size(11.5).font_medium().border_1()
        .border_color(primary ? t.solid : t.border).bg(primary ? t.solid : t.raised)
        .text_color(primary ? t.solid_foreground : t.foreground)
        .cursor_pointer().hover((s) => s.opacity(0.85))
        .on_mouse_down("left", stop)
        .on_click((_e, c) => { c.stop_propagation(); fn(c); })
        .child(label);
    const card = v_flex().id("session-restore").gap(6).p(10).rounded(8).border_1().border_color(t.border).bg(t.popover)
      .child(div().text_size(12).font_semibold().text_color(t.foreground)
        .child(`${rows.length} Claude session${rows.length === 1 ? " was" : "s were"} stopped by a restart`));
    for (const l of rows) {
      card.child(div().text_size(11.5).text_color(t.muted).child(l.where || l.address));
    }
    card.child(h_flex().gap(6).justify_end()
      .child(btn("sr-dismiss", "Dismiss", (c) => void c.spawn((c2) => this.dismiss(c2)), false))
      .child(btn("sr-resume", "Resume all", (c) => void c.spawn((c2) => this.resumeAll(c2)), true)));
    return div().p(12).child(card);
  }
}
