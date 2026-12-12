// Dashboard: the `dashboard` view. One live card per running agent, most urgent first, then side cards (Inbox,
// Tasks, PRs, Usage) and a summary strip under the header. A card follows its agent by space and label (D1), shows
// its state, branch, PR, diff size, the last line of its screen and the agent's last answer (else the Markdown the
// agent wrote, the card's extra). An expanded card shows the conversation read from the screen and a message box
// (the composer): Enter types the text into the agent's terminal with `hc send`; "Ask update" does the same with the
// card's request. `hc send` refuses an agent that is waiting for you, and nothing here forces it.
//
// Files: ~/.config/herdr-app/data/dashboard/dashboard.json (the cards; cards.json of the old version is read once when
// it is missing) and cards/<id>.md (each extra, written by the agent). While the view is shown a 1 s ticker binds the
// agents to the cards, reads the screen of an agent whose state changed (hc read) and the diff size of its folder
// (git diff --shortstat); the cards folder is watched only then. Shown or not comes from shared("nav.view") (set by
// dg-nav); without dg-nav the view counts as shown. The model, the parsers and the send's meaning live in cards.js
// chat.js and live.js (tested with bun).

import { View, div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, TextView } from "gpui-base";
import * as fs from "fs/promises";
import { agents, appHome, checking, exec as hostExec, hc, notify, panes, readTextFile, settings, shared, spaces, theme, watchFolder, writeTextFile } from "herdr";
import { WC, header, iconButton, tag, meta, button, style, surface } from "./look.js";
import { limited, isBusy } from "./exec-limit.js";
import {
  parseStore, serializeStore, bindCards, orderCards, layoutRows, toggleExpanded, setRequest, markAsked, gridColumns,
  askUpdate, sendMessage, sendArgs, STATE_LABEL, NO_ANSWER,
} from "./cards.js";
import { parseChat, lastResponse } from "./chat.js";
import { lastLine, parseShortstat, prFor, forgeOf, taskCounts, usageOf, prRows, summary } from "./live.js";

const exec = limited(hostExec, { max: 2 }); // git calls
const screen = limited((_c, args) => hc(args), { max: 2 }); // hc read calls, called as ("hc", ["read", "--lines", N, address], { on })

const VIEW = "dashboard";
const PAD = 14;
const GAP = 10;
const RETRY_MS = 10_000; // a rejected watch falls back to re-reading on this delay
const SCREEN_MS = 10_000; // a changed `seq` re-reads the screen at most this often
const DIFF_MS = 30_000; // the diff size of a folder is read again after this long
const SIDE_ROWS = 5;
const EXTRA_MAX = 20_000; // characters of the Markdown extra drawn
const HISTORY_LINES = 300; // history lines read above the screen, for the conversation
const MAX_COMPOSERS = 8; // message boxes (InputStates) made in init, lent to expanded cards
const SHOWN_MESSAGES = 20; // newest messages drawn on an expanded card

const stop = (_e, cx) => cx.stop_propagation();
const onOf = (machine) => (typeof machine === "string" && machine ? machine : null);

function span(ms) {
  if (!Number.isFinite(ms)) return "";
  const m = Math.floor(Math.max(0, Date.now() - ms) / 60_000);
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
}

export default class Dashboard extends View {
  init(_props, cx) {
    this.saved = []; // the stored cards
    this.bound = []; // [{ card, agent }] in urgency order, as of the last tick
    this.extras = new Map(); // card id -> the Markdown the agent wrote
    this.status = new Map(); // card id -> { sending, error }
    this.live = new Map(); // card id -> { status, seq, readAt, reading, line, chat }
    this.diffs = new Map(); // `${on}\0${folder}` -> { sig, at, running, stat }
    this.width = 0;
    this.editing = null; // card id whose request is in the composer strip
    this.error = null;
    // The one composer strip: InputState.new cannot run in render, so it is made here.
    this.input = InputState.new({ placeholder: "What should the agent report on this card?" });
    this.input.on("submit", (_e, cx) => this.saveRequest(cx));
    // The message boxes: a pool, because InputState.new cannot run in render or after an await, and a card saved as expanded gets no click.
    this.pool = Array.from({ length: MAX_COMPOSERS }, (_, i) => {
      const s = InputState.new({ placeholder: "Message the agent (Enter sends)" });
      s.on("submit", (_e, cx) => this.sendFrom(i, cx));
      return s;
    });
    this.slots = new Map(); // card id -> index in the pool
    if (checking()) return;
    this.offSleep = exec.useSleep((ms) => cx.sleep(ms));
    this.offScreenSleep = screen.useSleep((ms) => cx.sleep(ms));
    this.dir = `${appHome()}/data/dashboard`;
    this.file = `${this.dir}/dashboard.json`;
    this.oldFile = `${this.dir}/cards.json`; // version 1, read once, never written again
    this.cardsDir = `${this.dir}/cards`;
    this.text = null; // the store as last read or written: the expected content of the next write
    this.saving = Promise.resolve();
    this.active = false;
    this.gen = 0;
    this.watch = null;
    this.loaded = false;
    this.sig = "";
    this.ticks = 0;
    cx.timer.every(1000, (cx) => this.tick(cx));
    this.tick(cx);
  }

  close() {
    this.offSleep?.();
    this.offScreenSleep?.();
  }

  bodyPath(id) { return `${this.cardsDir}/${id}.md`; }

  isShown() {
    const v = shared("nav.view");
    return !v?.id || v.id === VIEW;
  }

  // The strip's and the side cards' data, from the shared keys other mods publish. null where a key is missing, stale or of another machine.
  model(now) {
    const machine = shared("space-folders.machine") ?? "";
    const forge = forgeOf(shared("forge.state"), machine);
    const tasks = shared("tasks.runs");
    const usage = usageOf(shared("usage.data"), now, machine);
    const inbox = shared("inbox.count");
    const prs = forge ? shared("prs.count") : null;
    const alerts = shared("agents.alerts");
    return {
      summary: summary({ agents: checking() ? null : agents(), tasks, prs, inbox, usage, now }),
      alerts: Array.isArray(alerts?.cards) ? alerts.cards.slice(0, SIDE_ROWS) : [],
      inbox,
      tasks: taskCounts(tasks, now),
      prs: forge ? prRows(forge, SIDE_ROWS) : [],
      usage,
    };
  }

  // Hidden: only this read runs. Shown: start the watch once, bind the agents to the cards, read what changed, redraw on a change.
  tick(cx) {
    const shown = this.isShown();
    if (shown && !this.active) this.start(cx);
    else if (!shown && this.active) this.pause();
    if (!shown || !this.loaded) return;
    const now = Date.now();
    const r = bindCards(this.saved, agents(), now);
    this.saved = r.saved;
    if (r.changed) {
      this.queueSave(this.saved);
      if (r.dropped.length) cx.spawn(() => Promise.all(r.dropped.map((id) => fs.unlink(this.bodyPath(id)).catch(() => {}))));
    }
    this.bound = orderCards(r.bound);
    this.lend();
    this.poll(cx, now);
    const sig = JSON.stringify([this.bound.map((b) => [b.card.id, b.agent.status, b.card.spaceName, b.card.label]), [...this.slots], this.model(now), this.error]);
    if (sig !== this.sig || ++this.ticks % 30 === 0) { this.sig = sig; cx.notify(); }
  }

  // A slot whose card is gone or collapsed is freed (and its box cleared); each expanded card without one takes the lowest free index.
  lend() {
    const open = new Set(this.bound.filter((b) => b.card.expanded).map((b) => b.card.id));
    for (const [id, i] of [...this.slots]) {
      if (open.has(id)) continue;
      this.slots.delete(id);
      this.pool[i].set_value("");
    }
    const used = new Set(this.slots.values());
    for (const b of this.bound) {
      if (!b.card.expanded || this.slots.has(b.card.id)) continue;
      const free = this.pool.findIndex((_p, i) => !used.has(i));
      if (free < 0) break;
      used.add(free);
      this.slots.set(b.card.id, free);
    }
  }

  // The agent's space machine ("" = local) and the folder and branch of its own pane.
  where(agent, paneById) {
    const pane = paneById.get(agent.pane);
    return { machine: spaces().find((s) => s.id === agent.space)?.machine ?? "", cwd: pane?.cwd ?? null, branch: pane?.branch ?? null };
  }

  // Screens: when the agent's status changed, or its `seq` changed and the last read is 10 s old. Diffs: per (machine, folder),
  // when a bound agent's status changed or the last diff is 30 s old.
  poll(cx, now) {
    const paneById = new Map(panes().map((p) => [p.pane, p]));
    const alive = new Set();
    const folders = new Map(); // key -> { on, cwd, sig }
    for (const { card, agent } of this.bound) {
      alive.add(card.id);
      let l = this.live.get(card.id);
      if (!l) this.live.set(card.id, (l = {}));
      const { machine, cwd } = this.where(agent, paneById);
      const on = onOf(machine);
      if (!l.reading && (l.status !== agent.status || (l.seq !== agent.seq && now - (l.readAt ?? 0) >= SCREEN_MS))) {
        this.readScreen(l, agent, on, cx);
      }
      if (cwd) {
        const key = `${on ?? ""}\u0000${cwd}`;
        const f = folders.get(key) ?? { on, cwd, sig: "" };
        f.sig += `${agent.address}:${agent.status};`;
        folders.set(key, f);
      }
    }
    for (const id of [...this.live.keys()]) if (!alive.has(id)) this.live.delete(id);
    for (const [key, f] of folders) {
      let d = this.diffs.get(key);
      if (!d) this.diffs.set(key, (d = {}));
      if (!d.running && (d.sig !== f.sig || now - (d.at ?? 0) >= DIFF_MS)) this.readDiff(d, f, cx);
    }
    for (const key of [...this.diffs.keys()]) if (!folders.has(key)) this.diffs.delete(key);
  }

  // A busy error keeps the old value and tries again on the next tick.
  readScreen(l, agent, on, cx) {
    l.reading = true;
    l.status = agent.status;
    l.seq = agent.seq;
    cx.spawn(async (cx) => {
      try {
        const r = await screen("hc", ["read", "--lines", String(HISTORY_LINES), agent.address], { on });
        if (r?.code === 0) {
          l.line = lastLine(r.stdout);
          l.chat = parseChat(r.stdout);
        }
      } catch (e) {
        if (isBusy(e)) l.status = null;
      }
      l.reading = false;
      l.readAt = Date.now();
      cx.notify();
    });
  }

  readDiff(d, f, cx) {
    d.running = true;
    d.sig = f.sig;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("git", ["--no-optional-locks", "diff", "--shortstat", "HEAD"], { cwd: f.cwd, on: f.on });
        d.stat = r?.code === 0 ? parseShortstat(r.stdout) : null;
        d.at = Date.now();
      } catch (e) {
        if (isBusy(e)) d.sig = null;
        else { d.stat = null; d.at = Date.now(); }
      }
      d.running = false;
      cx.notify();
    });
  }

  start(cx) {
    this.active = true;
    const gen = ++this.gen;
    const live = () => this.active && this.gen === gen;
    cx.spawn(async (cx) => {
      await this.load();
      cx.notify();
      while (live()) {
        const w = watchFolder(this.cardsDir);
        this.watch = w;
        try {
          await w;
        } catch {
          await cx.sleep(RETRY_MS);
        }
        if (this.watch === w) this.watch = null;
        if (!live()) break;
        await this.loadExtras(); // idle watches may be reclaimed: read again every time a watch ends
        cx.notify();
      }
    });
  }

  pause() {
    this.active = false;
    this.gen++;
    this.watch?.cancel();
    this.watch = null;
  }

  // dashboard.json; when it is missing, the old cards.json, migrated and saved as the new file.
  async load() {
    await this.saving; // a queued write lands before the store is read again
    await fs.mkdir(this.cardsDir, { recursive: true }).catch(() => {});
    this.text = await readTextFile(this.file).catch(() => null);
    const old = this.text == null ? await readTextFile(this.oldFile).catch(() => null) : null;
    this.saved = parseStore(this.text ?? old).cards;
    if (old != null && this.saved.length) this.queueSave(this.saved);
    this.loaded = true;
    await this.loadExtras();
  }

  async loadExtras() {
    const entries = await Promise.all(this.saved.map(async (c) => [c.id, await readTextFile(this.bodyPath(c.id)).catch(() => null)]));
    this.extras = new Map(entries);
  }

  // Saves run one after another, so each write's expected text is the previous one's.
  queueSave(cards) {
    const text = serializeStore(cards);
    this.saving = this.saving.then(() => this.write(text));
    return this.saving;
  }

  // When another window changed the file meanwhile, read it again and retry once (this change wins).
  async write(text) {
    try {
      await fs.mkdir(this.dir, { recursive: true });
      try {
        await writeTextFile(this.file, text, this.text);
      } catch {
        await writeTextFile(this.file, text, await readTextFile(this.file).catch(() => null));
      }
      this.text = text;
      this.error = null;
    } catch (e) {
      this.error = `Dashboard not saved: ${String(e?.message ?? e).slice(0, 160)}`;
      notify({ title: "Dashboard not saved", body: String(e?.message ?? e), level: "warning" });
    }
  }

  mutate(cx, next) {
    if (next === this.saved) return;
    this.saved = next;
    cx.notify();
    cx.spawn(async (cx) => { await this.queueSave(next); await this.loadExtras(); cx.notify(); });
  }

  toggle(id, cx) {
    const open = toggleExpanded(this.saved.filter((c) => c.expanded).map((c) => c.id), id);
    const l = this.live.get(id);
    if (l) l.status = null; // read again at once, so the conversation is there
    this.mutate(cx, this.saved.map((c) => (c.id === id ? { ...c, expanded: open.includes(id) } : c)));
  }

  edit(card, cx) {
    this.editing = card.id;
    this.input.set_value(card.request);
    this.input.focus();
    cx.notify();
  }

  saveRequest(cx) {
    if (!this.editing) return;
    const id = this.editing;
    this.editing = null;
    this.input.blur();
    this.mutate(cx, setRequest(this.saved, id, this.input.value()));
    cx.notify();
  }

  cancelEdit(cx) {
    this.editing = null;
    this.input.blur();
    cx.notify();
  }

  titleOf(card) { return [card.spaceName, card.label].filter(Boolean).join(" · ") || card.id; }

  // The click's cx ends at the first await, so the send runs in a task of its own.
  ask(id, cx) {
    const card = this.saved.find((c) => c.id === id);
    if (!card || this.status.get(id)?.sending) return;
    const address = this.bound.find((b) => b.card.id === id)?.agent.address ?? null;
    this.status.set(id, { sending: true, error: null });
    cx.notify();
    cx.spawn(async (cx) => {
      const res = await askUpdate({ ...card, title: this.titleOf(card) }, this.bodyPath(id), address, (terminal, text) => hc(sendArgs(terminal, text)));
      this.status.set(id, { sending: false, error: res.ok ? null : res.error });
      if (res.ok) {
        this.saved = markAsked(this.saved, id, Date.now());
        await this.queueSave(this.saved);
      }
      cx.notify();
    });
  }

  // Enter in the box of pool slot i: send its text to the card's agent. The text stays on an error; a refusal shows in the meta line.
  sendFrom(i, cx) {
    const id = [...this.slots].find(([, j]) => j === i)?.[0];
    if (!id || this.status.get(id)?.sending) return;
    const address = this.bound.find((b) => b.card.id === id)?.agent.address ?? null;
    this.status.set(id, { sending: true, error: null });
    cx.notify();
    cx.spawn(async (cx) => {
      const res = await sendMessage(address, this.pool[i].value(), (terminal, text) => hc(sendArgs(terminal, text)));
      this.status.set(id, res.error == null ? { sending: false, error: null } : { sending: false, error: res.error });
      if (res.ok) {
        if (this.slots.get(id) === i) this.pool[i].set_value("");
        const l = this.live.get(id);
        if (l) l.status = null;
      }
      cx.notify();
    });
  }

  render() {
    const t = theme();
    const s = style();
    const now = Date.now();
    const m = this.model(now);
    const byId = new Map(this.saved.map((c) => [c.id, c]));
    const font = settings()?.font_family ?? "JetBrains Mono";
    const stateColor = { blocked: t.ansi1, done: t.ansi3, working: t.accent, idle: t.dim };
    const ciColor = { success: t.ansi2, failure: t.ansi1, pending: t.ansi3 };
    const forge = checking() ? null : shared("forge.state");
    const stat = (v) => (v == null ? "—" : String(v));

    const frame = (id, accent = false) => v_flex().id(id).p(10).gap(6).min_w(0).overflow_hidden().rounded(s.r(9))
      .border_1().border_color(accent ? t.accent : t.border).bg(t.surface ?? t.raised);

    // ---- strip ----
    const sum = m.summary;
    const chip = (label, v, color) => tag(t, `${label} ${stat(v)}`, v ? color : t.muted);
    const strip = h_flex().flex_none().flex_wrap().px(PAD).py(8).gap(6).items_center().border_b(1).border_color(t.border)
      .child(chip("Blocked", sum.blocked, t.ansi1))
      .child(chip("Waiting", sum.waiting, t.ansi3))
      .child(chip("Working", sum.working, t.accent))
      .child(chip("Idle", sum.idle, t.muted))
      .child(chip("Failing tasks", sum.failing, t.ansi1))
      .child(chip("Approvals", sum.approvals, t.ansi3))
      .child(chip("PRs", sum.prs, t.ansi3))
      .child(chip("Inbox", sum.inbox, t.ansi3))
      .child(tag(t, `Usage ${sum.usage == null ? "—" : `${Math.round(sum.usage)}%`}`, sum.usage >= 80 ? t.ansi1 : t.muted));

    // ---- agent card ----
    // One div per line, monospace: an empty line is a space (no mod relies on \n inside a div).
    const rowsOf = (text, size, color) => text.split("\n").map((ln) => div().text_size(size).text_color(color).font_family(font).child(ln === "" ? " " : ln));
    const conversation = (id, chat) => {
      const msgs = chat?.messages ?? [];
      if (!msgs.length) return v_flex().flex_none().gap(2).children(rowsOf(chat?.tail ?? "", 11.5, t.dim));
      const shown = msgs.slice(-SHOWN_MESSAGES);
      return v_flex().id(`chat-${id}`).flex_none().gap(6)
        .when(msgs.length > shown.length, (el) => el.child(div().text_size(11).text_color(t.dim).child(`${msgs.length - shown.length} earlier messages`)))
        .children(shown.map((m) => m.role === "you"
          ? v_flex().bg(t.background).rounded(s.r(7)).px(8).py(4).gap(2)
            .child(div().text_size(11).text_color(t.muted).child("You"))
            .children(rowsOf(m.text, 12, t.foreground))
          : m.role === "tool"
            ? div().truncate().text_size(11).text_color(t.dim).font_family(font).child(m.text)
            : v_flex().children(rowsOf(m.text, 12, t.foreground))));
    };
    const agentCard = (b, w) => {
      const c = byId.get(b.card.id) ?? b.card;
      const a = b.agent;
      const l = this.live.get(c.id) ?? {};
      const st = this.status.get(c.id) ?? {};
      const open = c.expanded;
      const editing = this.editing === c.id;
      const pane = panes().find((p) => p.pane === a.pane);
      const machine = spaces().find((x) => x.id === a.space)?.machine ?? "";
      const state = forgeOf(forge, machine);
      const pr = state ? prFor(state.prs, pane?.branch, pane?.cwd) : null;
      const diff = this.diffs.get(`${onOf(machine) ?? ""}\u0000${pane?.cwd}`)?.stat;
      const extra = this.extras.get(c.id);
      const hasExtra = typeof extra === "string" && extra.trim() !== "";
      const answer = lastResponse(l.chat?.messages ?? []);
      const slot = this.slots.get(c.id);
      const metaText = st.sending ? "Sending…" : st.error ? st.error
        : [STATE_LABEL[a.status] ?? a.status, span(a.since), open && c.askedAt ? `asked ${span(c.askedAt)} ago` : null].filter(Boolean).join(" · ");
      const tags = [];
      if (pane?.branch) tags.push(meta(t, WC + "git-branch.svg", pane.branch));
      if (pr) tags.push(tag(t, `#${pr.number}`, ciColor[pr.ciState] ?? t.muted));
      if (diff && diff.files > 0) tags.push(div().flex_none().text_size(11).text_color(t.muted).child(`+${diff.add} −${diff.del} · ${diff.files} file${diff.files === 1 ? "" : "s"}`));
      return frame(`card-${c.id}`, editing).w(w)
        .child(h_flex().flex_none().gap(8).items_center()
          .child(div().size(8).flex_none().rounded_full().bg(stateColor[a.status] ?? t.dim))
          .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(this.titleOf(c)))
          .child(iconButton(t, `expand-${c.id}`, WC + (open ? "chevron-down.svg" : "chevron-right.svg"), open ? "Collapse" : "Expand", (cx) => this.toggle(c.id, cx))))
        .child(div().flex_none().truncate().text_size(11).text_color(st.error ? t.ansi1 : t.dim).child(metaText))
        .when(tags.length > 0, (el) => el.child(h_flex().flex_none().flex_wrap().gap(4).items_center().children(tags)))
        .when(Boolean(l.line), (el) => el.child(div().flex_none().truncate().text_size(11).text_color(t.dim).font_family(font).child(l.line)))
        .when(!open && answer !== "", (el) => el.child(div().flex_none().max_h(96).overflow_hidden().children(rowsOf(answer, 11.5, t.foreground))))
        .when(open, (el) => el.child(conversation(c.id, l.chat)))
        .when(open, (el) => el.child(slot == null
          ? div().flex_none().text_size(11).text_color(t.dim).child("Collapse another card to message this one")
          : h_flex().id(`msg-${c.id}`).flex_none().h(s.field).px(8).items_center().rounded(s.r(7)).border_1()
            .border_color(st.sending ? t.accent : t.input).bg(t.background)
            .on_mouse_down("left", stop)
            .on_key_down((e, cx) => { if (e.key === "escape") { this.pool[slot].set_value(""); this.pool[slot].blur(); cx.stop_propagation(); } })
            .child(Input.new(this.pool[slot]).w_full().text_size(12.5).text_color(t.foreground))))
        .when((open || answer === "") && hasExtra, (el) => el.child(div().flex_none().when(!open, (e) => e.max_h(96).overflow_hidden())
          .child(TextView.markdown(`md-${c.id}`, extra.slice(0, EXTRA_MAX)).text_size(12).text_color(t.foreground))))
        .when(open && !hasExtra, (el) => el.child(div().flex_none().text_size(12).text_color(t.dim).child(NO_ANSWER)))
        .when(open, (el) => el
          .child(h_flex().id(`req-${c.id}`).flex_none().h(s.field).px(8).items_center().rounded(s.r(7)).border_1()
            .border_color(editing ? t.accent : t.input).bg(t.background).cursor_pointer().tooltip("Edit the request")
            .on_mouse_down("left", stop)
            .on_click((_e, cx) => { cx.stop_propagation(); this.edit(c, cx); })
            .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(c.request)))
          .child(h_flex().flex_none().child(button(t, `ask-${c.id}`, st.sending ? "Sending…" : "Ask update", (cx) => this.ask(c.id, cx),
            { kind: "accent", off: st.sending, tip: "Type the request into the agent's terminal" }))));
    };

    // ---- side cards ----
    const line = (id, left, right, color = t.dim) => h_flex().id(id).flex_none().gap(8).items_center()
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).child(left))
      .when(Boolean(right), (el) => el.child(div().flex_none().text_size(10.5).text_color(color).child(right)));
    const side = (id, title, count, rows, w) => frame(`side-${id}`).w(w)
      .child(h_flex().flex_none().gap(6).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(title))
        .when(count != null, (el) => el.child(tag(t, String(count), count > 0 ? t.ansi3 : t.muted))))
      .children(rows);
    const sides = [];
    if (m.inbox && (m.inbox.needsYou > 0 || m.alerts.length)) {
      sides.push((w) => side("inbox", "Inbox", m.inbox.needsYou, m.alerts.map((a, i) => line(`in-${i}`, a.text ?? "", a.sub ?? "")), w));
    }
    if (m.tasks && m.tasks.rows.length) {
      const tone = { failed: t.ansi1, waiting: t.ansi3, running: t.accent };
      sides.push((w) => side("tasks", "Tasks", m.tasks.failing + m.tasks.waiting + m.tasks.running,
        m.tasks.rows.map((r, i) => line(`tk-${i}`, r.name, r.status, tone[r.status])), w));
    }
    if (m.prs.length) {
      sides.push((w) => side("prs", "Pull requests", m.prs.length, m.prs.map((p, i) => line(`pr-${i}`, `${p.repoShort} #${p.number} ${p.title}`, p.reason)), w));
    }
    if (m.usage) {
      const pct = (v) => (v == null ? "—" : `${Math.round(v)}%`);
      sides.push((w) => side("usage", "Usage", null, [line("us-5h", "Claude 5h", pct(m.usage.fiveHour)), line("us-7d", "Claude 7d", pct(m.usage.sevenDay))], w));
    }

    // ---- grid: urgency order, then the side cards; an expanded card has a row of its own ----
    const inner = this.width > 0 ? Math.max(0, this.width - 2 * PAD) : 0;
    const cols = gridColumns(inner);
    const cw = inner > 0 ? Math.floor((inner - GAP * (cols - 1)) / cols) : 320;
    const items = new Map();
    for (const b of this.bound) items.set(b.card.id, (w) => agentCard(b, w));
    sides.forEach((make, i) => items.set(`side-${i}`, make));
    const expanded = this.saved.filter((c) => c.expanded).map((c) => c.id);
    const rows = layoutRows([...items.keys()], cols, expanded);
    const grid = rows.length
      ? v_flex().w_full().gap(GAP).children(rows.map((ids, i) => h_flex().id(`row-${i}`).w_full().gap(GAP).items_start()
        .children(ids.map((id) => items.get(id)(ids.length === 1 && expanded.includes(id) ? Math.max(cw, inner) : cw)))))
      : v_flex().w_full().py(28).gap(6).items_center()
        .child(div().text_size(13).font_semibold().child("No agents running"))
        .child(div().text_size(12).text_color(t.dim).child("A card appears for every agent you start."));

    const editingCard = this.editing ? byId.get(this.editing) : null;
    const composer = editingCard
      ? h_flex().flex_none().h(s.headerH).px(PAD).gap(8).items_center().border_t(1).border_color(t.border).bg(t.chrome ?? t.background)
        .on_key_down((e, cx) => { if (e.key === "escape") { cx.stop_propagation(); this.cancelEdit(cx); } })
        .child(div().flex_none().max_w(200).truncate().text_size(12).text_color(t.muted).child(`Request · ${this.titleOf(editingCard)}`))
        .child(h_flex().flex_1().min_w(0).h(s.field).px(8).items_center().rounded(s.r(7)).border_1().border_color(t.accent).bg(t.background)
          .child(Input.new(this.input).w_full().text_size(12.5).text_color(t.foreground)))
        .child(button(t, "dash-req-cancel", "Cancel", (cx) => this.cancelEdit(cx)))
        .child(button(t, "dash-req-save", "Save", (cx) => this.saveRequest(cx), { kind: "accent" }))
      : null;

    const n = this.bound.length;
    return v_flex().id("dash-root").size_full().min_h(0).bg(surface(t)).text_color(t.foreground).text_size(13)
      .on_size_change((size, cx) => {
        if (Math.round(size.width) !== Math.round(this.width)) { this.width = size.width; cx.notify(); }
      })
      .child(header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard", subtitle: `${n} agent${n === 1 ? "" : "s"} · most urgent first` }))
      .child(strip)
      .when(Boolean(this.error), (el) => el.child(div().flex_none().px(PAD).pt(8).text_size(12).text_color(t.ansi1).child(this.error)))
      .child(div().id("dash-scroll").flex_1().min_h(0).overflow_y_scrollbar().p(PAD).child(grid))
      .when(Boolean(composer), (el) => el.child(composer));
  }
}
