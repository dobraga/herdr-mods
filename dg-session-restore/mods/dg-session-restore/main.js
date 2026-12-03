// Offers one click to resume the Claude sessions a restart stopped. Herdr itself restores
// spaces, tabs and shells; this mod only remembers which kept terminal ran which Claude
// session (snapshot.json) and, after a restart, types `claude --resume <id>` into the shell.
// A floating block (bottom, end): it renders nothing unless a session was lost.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { appHome, checking, exec, hc, home, notify, readTextFile, theme, writeTextFile } from "herdr";
import { next, isClaude, canSend, candidates, parseSession, projectDir, resumeLine } from "./restore.js";

const TICK_MS = 15000;
const HIDE_MS = 60000; // a resumed row stays hidden until Claude shows as the foreground program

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
    if (checking()) return;
    this.ready = this.load();
    cx.timer.after(2000, (c) => void this.tick(c));
    cx.timer.every(TICK_MS, (c) => void this.tick(c));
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
      if (o && o.version === 1 && o.sessions && typeof o.sessions === "object") this.snapshot = o;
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
        }
      }
      if (this.acting) return;
      const res = next(this.snapshot, { rows, gets, sessions }, this.bootId, Date.now());
      this.snapshot = res.snapshot;
      this.lost = res.lost;
      await this.save();
    } catch {
      return; // skip the tick
    } finally {
      this.busy = false;
      cx.notify();
    }
    const fresh = this.visible().filter((l) => !this.tried.has(l.address + l.sessionId));
    if (fresh.length) {
      for (const l of fresh) this.tried.add(l.address + l.sessionId);
      await this.resumeAll(cx); // auto-resume, no prompt; failures stay on the card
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
          const s = await hc(["send", l.address, resumeLine(l)]);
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
      .child(btn("sr-dismiss", "Dismiss", (c) => void this.dismiss(c), false))
      .child(btn("sr-resume", "Resume all", (c) => void this.resumeAll(c), true)));
    return div().p(12).child(card);
  }
}
