// Dashboard: the `dashboard` view, a chat app. Projects (one per Herdr space with a running agent, most urgent first) on
// the left, each with its agents, the last answer, the time in the current state and an unread count; the selected
// agent's conversation on the right (read from its screen: bubbles, Markdown answers, folded tool lines) and a message
// box. A summary strip sits under the header. A card follows its agent by space and label (D1). Enter types the text
// into the agent's terminal with `hc send`, which refuses an agent that is waiting for you; nothing here forces it.
//
// Files: ~/.config/herdr-app/data/dashboard/dashboard.json (the cards; cards.json of the old version is read once when
// it is missing). While the view is shown a 1 s ticker binds the agents to the cards, reads the screen of an agent
// whose state changed (hc read; the selected one every 2 s while it changes) and the diff size of its folder
// (git diff --shortstat). Shown or not comes from shared("nav.view") (set by dg-nav); without dg-nav the view counts as
// shown. The model, the parsers and the send's meaning live in cards.js, chat.js and live.js (tested with bun).

import { View, div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, TextView, ScrollHandle } from "gpui-base";
import * as fs from "fs/promises";
import { agents, appHome, checking, exec as hostExec, hc, notify, panes, readTextFile, settings, shared, spaces, theme, writeTextFile } from "herdr";
import { WC, header, tag, meta, button, style, surface } from "./look.js";
import { limited, isBusy } from "./exec-limit.js";
import {
  parseStore, serializeStore, bindCards, orderCards, groupProjects, unreadCount, markSeen,
  sendMessage, sendArgs, STATE_LABEL, WAITING,
} from "./cards.js";
import { parseChat, lastResponse, chatItems } from "./chat.js";
import { lastLine, parseShortstat, prFor, forgeOf, usageOf, summary } from "./live.js";

const exec = limited(hostExec, { max: 2 }); // git calls
const screen = limited((_c, args) => hc(args), { max: 2 }); // hc read calls, called as ("hc", ["read", "--lines", N, address], { on })

const VIEW = "dashboard";
const PAD = 14;
const SIDEBAR_W = 280;
const SCREEN_MS = 10_000; // a changed `seq` re-reads the screen at most this often
const SELECTED_MS = 2_000; // ... and for the selected agent, this often
const DIFF_MS = 30_000; // the diff size of a folder is read again after this long
const HISTORY_LINES = 300; // history lines read above the screen, for the conversation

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
    this.status = new Map(); // card id -> { sending, error }
    this.live = new Map(); // card id -> { status, seq, readAt, reading, line, chat }
    this.diffs = new Map(); // `${on}\0${folder}` -> { sig, at, running, stat }
    this.width = 0;
    this.error = null;
    // The one message box and the thread's scroll handle: neither can be made in render or after an await, so they are made here.
    this.input = InputState.new({ placeholder: "Message the agent (Enter sends)" });
    this.input.on("submit", (_e, cx) => this.send(cx));
    this.input.on("change", (_e, cx) => this.typed(cx));
    this.threadScroll = ScrollHandle.new();
    this.scrollKey = ""; // what the thread showed when it last scrolled; "" asks for a scroll to the end
    this.selected = null; // card id of the open thread, in memory only
    this.drafts = new Map(); // card id -> the box's text while another thread is open
    this.openTools = new Set(); // `${card id}\0${first tool line}` of the tool groups the person opened
    this.programmatic = ""; // the text this view last put in the box itself
    if (checking()) return;
    this.offSleep = exec.useSleep((ms) => cx.sleep(ms));
    this.offScreenSleep = screen.useSleep((ms) => cx.sleep(ms));
    this.dir = `${appHome()}/data/dashboard`;
    this.file = `${this.dir}/dashboard.json`;
    this.oldFile = `${this.dir}/cards.json`; // version 1, read once, never written again
    this.text = null; // the store as last read or written: the expected content of the next write
    this.saving = Promise.resolve();
    this.active = false;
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

  isShown() {
    const v = shared("nav.view");
    return !v?.id || v.id === VIEW;
  }

  // The strip's data, from the shared keys other mods publish. null where a key is missing, stale or of another machine.
  model(now) {
    const machine = shared("space-folders.machine") ?? "";
    const forge = forgeOf(shared("forge.state"), machine);
    const tasks = shared("tasks.runs");
    const usage = usageOf(shared("usage.data"), now, machine);
    const inbox = shared("inbox.count");
    const prs = forge ? shared("prs.count") : null;
    return { summary: summary({ agents: checking() ? null : agents(), tasks, prs, inbox, usage, now }) };
  }

  // Hidden: only this read runs. Shown: load the store once, bind the agents to the cards, keep a thread open, read what
  // changed, mark the answers seen, redraw on a change.
  tick(cx) {
    const shown = this.isShown();
    if (shown && !this.active) this.start(cx);
    else if (!shown && this.active) this.pause();
    if (!shown || !this.loaded) return;
    const now = Date.now();
    const r = bindCards(this.saved, agents(), now);
    this.saved = r.saved;
    if (r.changed) this.queueSave(this.saved);
    this.bound = orderCards(r.bound);
    if (!this.bound.some((b) => b.card.id === this.selected)) this.select(groupProjects(this.bound)[0]?.agents[0].card.id ?? null, cx);
    this.poll(cx, now);
    this.markSeenCards();
    const sig = JSON.stringify([this.bound.map((b) => [b.card.id, b.agent.status, b.card.spaceName, b.card.label, b.card.seen]), this.selected, this.model(now), this.error]);
    if (sig !== this.sig || ++this.ticks % 30 === 0) { this.sig = sig; cx.notify(); }
  }

  // D4: a card with no baseline takes its last answer as one (not while the agent works: that answer is partial); the open
  // thread's card takes its current last answer. All marks of a tick are saved at once.
  markSeenCards() {
    let cards = this.saved;
    for (const { card, agent } of this.bound) {
      const chat = this.live.get(card.id)?.chat;
      if (!chat) continue;
      if ((card.seen == null && agent.status !== "working") || card.id === this.selected) cards = markSeen(cards, card.id, lastResponse(chat.messages));
    }
    if (cards === this.saved) return;
    this.saved = cards;
    const byId = new Map(cards.map((c) => [c.id, c]));
    this.bound = this.bound.map((b) => ({ ...b, card: byId.get(b.card.id) ?? b.card }));
    this.queueSave(cards);
  }

  // Open the thread of card `id` (null: none). The box's text is kept as a draft under the old id; the new card's screen is read at once.
  select(id, cx) {
    if (id === this.selected) return;
    if (this.selected) {
      const text = this.input.value();
      if (text) this.drafts.set(this.selected, text);
      else this.drafts.delete(this.selected);
    }
    this.selected = id;
    this.setBox(this.drafts.get(id) ?? "");
    const l = id ? this.live.get(id) : null;
    if (l) l.status = null;
    this.scrollKey = "";
    cx.notify();
  }

  setBox(text) {
    this.programmatic = text;
    this.input.set_value(text);
  }

  // A keystroke clears the open card's last send error (a text this view put in the box itself is not a keystroke).
  typed(cx) {
    if (this.input.value() === this.programmatic) return;
    const st = this.status.get(this.selected);
    if (!st?.error) return;
    this.status.set(this.selected, { ...st, error: null });
    cx.notify();
  }

  // The send runs in a task of its own: the click's cx ends at the first await. The text stays on an error.
  send(cx) {
    const id = this.selected;
    if (!id || this.status.get(id)?.sending) return;
    const text = this.input.value();
    const address = this.bound.find((b) => b.card.id === id)?.agent.address ?? null;
    this.status.set(id, { sending: true, error: null });
    cx.notify();
    cx.spawn(async (cx) => {
      const res = await sendMessage(address, text, (terminal, body) => hc(sendArgs(terminal, body)));
      this.status.set(id, { sending: false, error: res.error ?? null });
      if (res.ok) {
        this.drafts.delete(id);
        if (this.selected === id) this.setBox("");
        const l = this.live.get(id);
        if (l) l.status = null;
      }
      cx.notify();
    });
  }

  titleOf(card) { return [card.spaceName, card.label].filter(Boolean).join(" · ") || card.id; }

  // The agent's space machine ("" = local) and the folder and branch of its own pane.
  where(agent, paneById) {
    const pane = paneById.get(agent.pane);
    return { machine: spaces().find((s) => s.id === agent.space)?.machine ?? "", cwd: pane?.cwd ?? null, branch: pane?.branch ?? null };
  }

  // Screens: when the agent's status changed, or its `seq` changed and the last read is 2 s old (selected) or 10 s old.
  // Diffs: per (machine, folder), when a bound agent's status changed or the last diff is 30 s old.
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
      const every = card.id === this.selected ? SELECTED_MS : SCREEN_MS;
      if (!l.reading && (l.status !== agent.status || (l.seq !== agent.seq && now - (l.readAt ?? 0) >= every))) {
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

  // The store is read once per time the view is shown; the cards come from the agents, so nothing else is watched.
  start(cx) {
    this.active = true;
    cx.spawn(async (cx) => {
      await this.load();
      cx.notify();
    });
  }

  pause() {
    this.active = false;
  }

  // dashboard.json; when it is missing, the old cards.json, migrated and saved as the new file.
  async load() {
    await this.saving; // a queued write lands before the store is read again
    this.text = await readTextFile(this.file).catch(() => null);
    const old = this.text == null ? await readTextFile(this.oldFile).catch(() => null) : null;
    this.saved = parseStore(this.text ?? old).cards;
    if (old != null && this.saved.length) this.queueSave(this.saved);
    this.loaded = true;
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

  render() {
    const t = theme();
    const s = style();
    const now = Date.now();
    const m = this.model(now);
    const font = settings()?.font_family ?? "JetBrains Mono";
    const stateColor = { blocked: t.ansi1, done: t.ansi3, working: t.accent, idle: t.dim };
    const ciColor = { success: t.ansi2, failure: t.ansi1, pending: t.ansi3 };
    const forge = checking() ? null : shared("forge.state");
    const stat = (v) => (v == null ? "—" : String(v));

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

    const n = this.bound.length;
    const projects = groupProjects(this.bound);
    const head = header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard", subtitle: `${n} agent${n === 1 ? "" : "s"} · ${projects.length} project${projects.length === 1 ? "" : "s"}` });
    const root = v_flex().id("dash-root").size_full().min_h(0).bg(surface(t)).text_color(t.foreground).text_size(13)
      .on_size_change((size, cx) => {
        if (Math.round(size.width) !== Math.round(this.width)) { this.width = size.width; cx.notify(); }
      })
      .child(head)
      .child(strip)
      .when(Boolean(this.error), (el) => el.child(div().flex_none().px(PAD).pt(8).text_size(12).text_color(t.ansi1).child(this.error)));
    if (!n) {
      return root.child(v_flex().w_full().py(28).gap(6).items_center()
        .child(div().text_size(13).font_semibold().child("No agents running"))
        .child(div().text_size(12).text_color(t.dim).child("A row appears for every agent you start.")));
    }

    // ---- sidebar: projects, and under a project with several agents one row per agent ----
    const unreadOf = (b) => unreadCount(this.live.get(b.card.id)?.chat?.messages, b.card.seen);
    const badge = (count) => h_flex().flex_none().min_w(16).h(16).px(5).items_center().justify_center().rounded_full().bg(t.accent)
      .text_color(t.background).text_size(10).font_semibold().child(String(count));
    const previewOf = (b) => {
      const l = this.live.get(b.card.id) ?? {};
      const first = lastResponse(l.chat?.messages ?? []).split("\n")[0].trim();
      return first || l.line || STATE_LABEL[b.agent.status] || String(b.agent.status ?? "");
    };
    const row = (id, on, onClick) => h_flex().id(id).w_full().flex_none().gap(8).items_center().px(10).py(7).rounded(s.r(8)).cursor_pointer()
      .when(on, (el) => el.bg(t.selected)).when(!on, (el) => el.hover((h) => h.bg(t.hover)))
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); });
    const dot = (status) => div().size(8).flex_none().rounded_full().bg(stateColor[status] ?? t.dim);
    const sidebarRows = [];
    for (const p of projects) {
      const first = p.agents[0];
      const total = p.agents.reduce((sumN, b) => sumN + unreadOf(b), 0);
      const one = p.agents.length === 1;
      sidebarRows.push(row(`proj-${p.space}`, one && first.card.id === this.selected, (cx) => this.select(first.card.id, cx))
        .child(div().size(32).flex_none().flex().items_center().justify_center().rounded_full().bg(t.raised).border_1().border_color(t.border)
          .text_size(14).font_semibold().child(p.name.slice(0, 1).toUpperCase() || "?"))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(h_flex().gap(6).items_center()
            .child(dot(first.agent.status))
            .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(p.name))
            .child(div().flex_none().text_size(10.5).text_color(t.dim).child(span(p.latest.agent.since))))
          .child(h_flex().gap(6).items_center()
            .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.muted).child(previewOf(p.latest)))
            .when(total > 0, (el) => el.child(badge(total))))));
      if (!one) {
        for (const b of p.agents) {
          const count = unreadOf(b);
          sidebarRows.push(row(`agent-${b.card.id}`, b.card.id === this.selected, (cx) => this.select(b.card.id, cx)).pl(28)
            .child(dot(b.agent.status))
            .child(div().flex_1().min_w(0).truncate().text_size(12).child(b.card.label || "agent"))
            .child(div().flex_none().text_size(10.5).text_color(t.dim).child(span(b.agent.since)))
            .when(count > 0, (el) => el.child(badge(count))));
        }
      }
    }
    const sidebar = v_flex().id("dash-sidebar").w(SIDEBAR_W).flex_none().h_full().min_h(0).overflow_y_scrollbar()
      .border_r(1).border_color(t.border).p(6).gap(2).children(sidebarRows);

    // ---- thread ----
    const sel = this.bound.find((b) => b.card.id === this.selected) ?? this.bound[0];
    const c = sel.card;
    const a = sel.agent;
    const l = this.live.get(c.id) ?? {};
    const st = this.status.get(c.id) ?? {};
    const pane = panes().find((p) => p.pane === a.pane);
    const machine = spaces().find((x) => x.id === a.space)?.machine ?? "";
    const state = forgeOf(forge, machine);
    const pr = state ? prFor(state.prs, pane?.branch, pane?.cwd) : null;
    const diff = this.diffs.get(`${onOf(machine) ?? ""}\u0000${pane?.cwd}`)?.stat;
    const metaText = st.sending ? "Sending…" : st.error ? st.error : [STATE_LABEL[a.status] ?? a.status, span(a.since)].filter(Boolean).join(" · ");
    const tags = [];
    if (pane?.branch) tags.push(meta(t, WC + "git-branch.svg", pane.branch));
    if (pr) tags.push(tag(t, `#${pr.number}`, ciColor[pr.ciState] ?? t.muted));
    if (diff && diff.files > 0) tags.push(div().flex_none().text_size(11).text_color(t.muted).child(`+${diff.add} −${diff.del} · ${diff.files} file${diff.files === 1 ? "" : "s"}`));
    const threadHead = h_flex().flex_none().px(PAD).py(8).gap(8).items_center().border_b(1).border_color(t.border)
      .child(dot(a.status))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(div().truncate().text_size(13).font_semibold().child(this.titleOf(c)))
        .child(div().truncate().text_size(11).text_color(st.error ? t.ansi1 : t.dim).child(metaText)))
      .when(tags.length > 0, (el) => el.child(h_flex().flex_none().flex_wrap().gap(4).items_center().children(tags)));
    const bannerText = st.error ?? (a.status === "blocked" ? `${WAITING} — answer it in its terminal` : null);
    const banner = bannerText ? div().flex_none().px(PAD).pt(8).text_size(12).text_color(st.error ? t.ansi1 : t.ansi3).child(bannerText) : null;

    // One div per line: an empty line is a space (no mod relies on \n inside a div).
    const rowsOf = (text, size, color, mono) => text.split("\n").map((ln) => {
      const d = div().text_size(size).text_color(color).child(ln === "" ? " " : ln);
      return mono ? d.font_family(font) : d;
    });
    const items = chatItems(l.chat?.messages);
    const bubbleW = Math.max(240, Math.floor((this.width - SIDEBAR_W - 2 * PAD) * 0.8));
    const children = items.map((it, i) => {
      if (it.kind === "you") {
        return h_flex().w_full().flex_none().justify_end()
          .child(v_flex().max_w(bubbleW).bg(t.selected).rounded(s.r(12)).px(10).py(6).children(rowsOf(it.text, 12.5, t.foreground, false)));
      }
      if (it.kind === "agent") {
        return h_flex().w_full().flex_none().justify_start()
          .child(v_flex().max_w(bubbleW).bg(t.raised).border_1().border_color(t.border).rounded(s.r(12)).px(10).py(6)
            .child(TextView.markdown(`md-${c.id}-${i}`, it.text).selectable(true).text_size(12.5).text_color(t.foreground)));
      }
      const key = `${c.id}\u0000${it.lines[0]}`;
      const open = this.openTools.has(key);
      const count = it.lines.length;
      return v_flex().id(`tools-${i}`).w_full().flex_none().gap(2).cursor_pointer()
        .on_click((_e, cx) => { if (this.openTools.has(key)) this.openTools.delete(key); else this.openTools.add(key); cx.notify(); })
        .child(div().truncate().text_size(11).text_color(t.dim).font_family(font).child(`${open ? "▾" : "▸"} ${count} tool call${count === 1 ? "" : "s"} · ${it.lines[0]}`))
        .when(open, (el) => el.children(it.lines.map((ln) => div().truncate().pl(12).text_size(11).text_color(t.dim).font_family(font).child(ln))));
    });
    if (!children.length) children.push(v_flex().flex_none().gap(2).children(rowsOf(l.chat ? l.chat.tail : "Reading the screen…", 11.5, t.dim, true)));

    // Stick to the end: scroll when the thread changed and the person was at its end, or the selection changed.
    const last = items[items.length - 1];
    const key = `${c.id}\u0000${items.length}\u0000${last ? (last.text ?? last.lines.join("\n")).length : 0}`;
    if (key !== this.scrollKey) {
      const p = this.threadScroll;
      const atEnd = p.offset().y + p.viewport_size().height >= p.content_size().height - 1;
      if (this.scrollKey === "" || atEnd) p.scroll_to_item(children.length - 1);
      this.scrollKey = key;
    }
    const messages = v_flex().id("dash-thread").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.threadScroll)
      .px(PAD).py(10).gap(8).children(children);

    const composer = h_flex().flex_none().px(PAD).py(8).gap(8).items_center().border_t(1).border_color(t.border)
      .child(h_flex().id("dash-box").flex_1().min_w(0).h(s.field).px(8).items_center().rounded(s.r(7)).border_1()
        .border_color(st.sending ? t.accent : t.input).bg(t.background)
        .on_mouse_down("left", stop)
        .on_key_down((e, cx) => { if (e.key === "escape") { this.setBox(""); this.input.blur(); cx.stop_propagation(); } })
        .child(Input.new(this.input).w_full().text_size(12.5).text_color(t.foreground)))
      .child(button(t, "dash-send", st.sending ? "Sending…" : "Send", (cx) => this.send(cx), { kind: "accent", off: st.sending }));

    const thread = v_flex().id("dash-thread-pane").flex_1().min_w(0).h_full().min_h(0)
      .child(threadHead)
      .when(Boolean(banner), (el) => el.child(banner))
      .child(messages)
      .child(composer);

    return root.child(h_flex().id("dash-body").flex_1().min_h(0).w_full().child(sidebar).child(thread));
  }
}
