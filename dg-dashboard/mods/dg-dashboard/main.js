// Dashboard: the `dashboard` view. One card per agent the person chose: a title, the agent's last
// answer (a Markdown file it writes, shown as plain text) and a request; "Ask update" types the
// request into the agent's terminal with `hc send`, which refuses an agent that is waiting for you.
//
// Files: ~/.config/herdr-app/data/dashboard/cards.json (the cards) and cards/<id>.md (each body,
// written by the agent). The cards folder is watched only while the view is shown: a 1 s ticker
// reads shared("nav.view") (set by dg-nav) and starts or cancels the watch; without dg-nav the view
// counts as shown. The model and the send's meaning live in cards.js (tested with bun).

import { View, div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import * as fs from "fs/promises";
import { agents, appHome, checking, hc, notify, readTextFile, shared, theme, watchFolder, writeTextFile } from "herdr";
import {
  parseCards, serializeCards, addCard, seedCards, agentsWithoutCard, moveCard, resizeCard, removeCard, setRequest,
  markAsked, sizeOf, gridColumns, packGrid, bodyPreview, askUpdate, NO_ANSWER,
} from "./cards.js";

const VIEW = "dashboard";
const PAD = 14;
const GAP = 10;
const ROW_PX = 330; // one grid row: room for the 12 body lines of a 1x1 card
const RETRY_MS = 10_000; // a rejected watch falls back to re-reading on this delay

const stop = (_e, cx) => cx.stop_propagation();

function since(ms) {
  const m = Math.floor(Math.max(0, Date.now() - ms) / 60_000);
  return m < 1 ? "now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
}

export default class Dashboard extends View {
  init(_props, cx) {
    this.cards = [];
    this.bodies = new Map(); // card id -> preview text
    this.status = new Map(); // card id -> { sending, error }
    this.width = 0;
    this.picking = false; // the "+ Card" agent list is open
    this.editing = null; // card id whose request is in the composer strip
    this.error = null;
    // The one composer strip: InputState.new cannot run in render, so it is made here.
    this.input = InputState.new({ placeholder: "What should the agent report on this card?" });
    this.input.on("submit", (_e, cx) => this.saveRequest(cx));
    if (checking()) return;
    this.dir = `${appHome()}/data/dashboard`;
    this.file = `${this.dir}/cards.json`;
    this.cardsDir = `${this.dir}/cards`;
    this.text = null; // the store as last read or written: the expected content of the next write
    this.saving = Promise.resolve();
    this.active = false;
    this.gen = 0;
    this.watch = null;
    this.loaded = false;
    this.seeded = false;
    this.agentSig = "";
    this.ticks = 0;
    cx.timer.every(1000, (cx) => this.tick(cx));
    this.tick(cx);
  }

  bodyPath(id) { return `${this.cardsDir}/${id}.md`; }

  isShown() {
    const v = shared("nav.view");
    return !v?.id || v.id === VIEW;
  }

  // Hidden: only this read runs. Shown: start the watch once, seed when still empty, redraw when the agents change.
  tick(cx) {
    const shown = this.isShown();
    if (shown && !this.active) this.start(cx);
    else if (!shown && this.active) this.pause();
    if (!shown) return;
    if (this.loaded && !this.seeded && this.cards.length === 0) {
      const list = agents();
      if (list.length) { this.seeded = true; this.mutate(cx, seedCards(list, Date.now())); }
    }
    const sig = agents().map((a) => `${a.address}:${a.status}`).join(",");
    if (sig !== this.agentSig || ++this.ticks % 30 === 0) { this.agentSig = sig; cx.notify(); }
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
        await this.loadBodies(); // idle watches may be reclaimed: read again every time a watch ends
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

  async load() {
    await this.saving; // a queued write lands before the store is read again
    await fs.mkdir(this.cardsDir, { recursive: true }).catch(() => {});
    this.text = await readTextFile(this.file).catch(() => null);
    this.cards = parseCards(this.text);
    if (this.cards.length) this.seeded = true;
    else if (!this.seeded) {
      const list = agents();
      if (list.length) { this.seeded = true; this.cards = seedCards(list, Date.now()); this.queueSave(this.cards); }
    }
    this.loaded = true;
    await this.loadBodies();
  }

  async loadBodies() {
    const entries = await Promise.all(this.cards.map(async (c) =>
      [c.id, bodyPreview(await readTextFile(this.bodyPath(c.id)).catch(() => null))]));
    this.bodies = new Map(entries);
  }

  // Saves run one after another, so each write's expected text is the previous one's.
  queueSave(cards) {
    const text = serializeCards(cards);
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
    if (next === this.cards) return;
    this.cards = next;
    cx.notify();
    cx.spawn(async (cx) => { await this.queueSave(next); await this.loadBodies(); cx.notify(); });
  }

  add(agent, cx) {
    this.picking = false;
    this.mutate(cx, addCard(this.cards, agent, Date.now()));
  }

  remove(id, cx) {
    if (this.editing === id) this.editing = null;
    this.status.delete(id);
    this.mutate(cx, removeCard(this.cards, id));
    cx.spawn(() => fs.unlink(this.bodyPath(id)).catch(() => {}));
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
    this.mutate(cx, setRequest(this.cards, id, this.input.value()));
    cx.notify();
  }

  cancelEdit(cx) {
    this.editing = null;
    this.input.blur();
    cx.notify();
  }

  // The click's cx ends at the first await, so the send runs in a task of its own.
  ask(id, cx) {
    const card = this.cards.find((c) => c.id === id);
    if (!card || this.status.get(id)?.sending) return;
    const list = agents();
    this.status.set(id, { sending: true, error: null });
    cx.notify();
    cx.spawn(async (cx) => {
      const res = await askUpdate(card, this.bodyPath(id), list, (terminal, prompt) => hc(["send", terminal, prompt]));
      this.status.set(id, { sending: false, error: res.ok ? null : res.error });
      if (res.ok) {
        this.cards = markAsked(this.cards, id, Date.now());
        await this.queueSave(this.cards);
      }
      cx.notify();
    });
  }

  render() {
    const t = theme();
    const list = checking() ? [] : agents();
    const byAddress = new Map(list.map((a) => [a.address, a]));
    const free = agentsWithoutCard(list, this.cards);

    const button = (id, label, onClick, { accent = false, off = false, tip = null } = {}) =>
      h_flex().id(id).h(26).px(10).flex_none().items_center().justify_center().rounded(7).text_size(12).font_medium()
        .border_1().border_color(accent ? t.accent : t.border).bg(t.raised).text_color(accent ? t.accent : t.foreground)
        .when(Boolean(tip), (el) => el.tooltip(tip))
        .on_mouse_down("left", stop)
        .when(off, (el) => el.opacity(0.45))
        .when(!off, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
        .child(label);

    const mini = (id, label, tip, onClick, { on = false, off = false } = {}) =>
      div().id(id).h(20).min_w(20).px(4).flex_none().flex().items_center().justify_center().rounded(5).text_size(11)
        .tooltip(tip)
        .bg(on ? t.selected : t.raised).text_color(off ? t.dim : on ? t.foreground : t.muted)
        .border_1().border_color(on ? t.accent : t.border)
        .on_mouse_down("left", stop)
        .when(!off, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
        .child(label);

    const header = h_flex().h(46).flex_none().px(PAD).gap(8).items_center().border_b(1).border_color(t.border)
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(14).font_semibold().child("Dashboard"))
        .child(div().truncate().text_size(11).text_color(t.dim)
          .child(`${this.cards.length} card${this.cards.length === 1 ? "" : "s"} · ask an agent for an update`)))
      .child(button("dash-add", "+ Card", (cx) => { this.picking = !this.picking; cx.notify(); }, { tip: "Add a card for an agent" }));

    const picker = this.picking
      ? v_flex().flex_none().mx(PAD).mt(10).p(4).gap(1).rounded(8).border_1().border_color(t.border).bg(t.popover)
        .when(free.length === 0, (el) => el.child(div().px(8).py(6).text_size(12).text_color(t.dim)
          .child(list.length ? "Every agent has a card." : "No agent is running.")))
        .children(free.map((a) => h_flex().id(`dash-pick-${a.address}`).h(28).px(8).gap(8).items_center().rounded(6)
          .cursor_pointer().hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => this.add(a, cx))
          .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(a.title || a.address))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(`${a.space_name ?? ""} · ${a.status}`))))
      : null;

    const card = (c, box) => {
      const live = byAddress.get(c.terminal);
      const st = this.status.get(c.id) ?? {};
      const size = sizeOf(c);
      const body = this.bodies.get(c.id) ?? NO_ANSWER;
      const metaText = !live ? "agent gone"
        : st.sending ? "Sending…"
          : st.error ? st.error
            : [live.status, c.askedAt ? `asked ${since(c.askedAt)}` : null].filter(Boolean).join(" · ");
      const metaColor = !live || st.error ? t.ansi1 : t.dim;
      const editing = this.editing === c.id;
      return v_flex().id(`card-${c.id}`).absolute().left(box.x).top(box.y).w(box.w).h(box.h)
        .p(10).gap(6).rounded(9).overflow_hidden().border_1().border_color(editing ? t.accent : t.border).bg(t.surface ?? t.raised)
        .child(h_flex().flex_none().gap(3).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(c.title || c.terminal))
          .child(mini(`left-${c.id}`, "◀", "Move left", (cx) => this.mutate(cx, moveCard(this.cards, c.id, -1))))
          .child(mini(`right-${c.id}`, "▶", "Move right", (cx) => this.mutate(cx, moveCard(this.cards, c.id, 1))))
          .children(["S", "M", "L"].map((s) => mini(`size-${s}-${c.id}`, s, s === "S" ? "Small (1×1)" : s === "M" ? "Wide (2×1)" : "Large (2×2)",
            (cx) => this.mutate(cx, resizeCard(this.cards, c.id, s)), { on: size === s })))
          .child(mini(`remove-${c.id}`, "×", "Remove the card", (cx) => this.remove(c.id, cx))))
        .child(div().flex_none().truncate().text_size(11).text_color(metaColor).child(metaText))
        .child(v_flex().flex_1().min_h(0).overflow_hidden().text_size(12)
          .text_color(body === NO_ANSWER ? t.dim : t.foreground)
          .children(body.split("\n").map((line, i) => div().id(`body-${c.id}-${i}`).min_h(16).child(line || " "))))
        .child(h_flex().id(`req-${c.id}`).flex_none().h(28).px(8).items_center().rounded(7).border_1()
          .border_color(editing ? t.accent : t.input).bg(t.background).cursor_pointer().tooltip("Edit the request")
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.edit(c, cx); })
          .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(c.request)))
        .child(h_flex().flex_none().child(button(`ask-${c.id}`, st.sending ? "Sending…" : "Ask update", (cx) => this.ask(c.id, cx),
          { accent: true, off: !live || st.sending, tip: live ? "Type the request into the agent's terminal" : "The agent is gone" })));
    };

    const inner = Math.max(0, this.width - 2 * PAD);
    const cols = gridColumns(inner);
    const cw = inner > 0 ? Math.floor((inner - GAP * (cols - 1)) / cols) : 320;
    const { cells, rows } = packGrid(this.cards, cols);
    const byId = new Map(this.cards.map((c) => [c.id, c]));
    const grid = this.cards.length
      ? div().relative().w_full().h(rows * ROW_PX + Math.max(0, rows - 1) * GAP)
        .children(cells.map((cell) => card(byId.get(cell.id), {
          x: cell.col * (cw + GAP), y: cell.row * (ROW_PX + GAP),
          w: cell.cols * cw + (cell.cols - 1) * GAP, h: cell.rows * ROW_PX + (cell.rows - 1) * GAP,
        })))
      : v_flex().w_full().py(28).gap(6).items_center()
        .child(div().text_size(13).font_semibold().child("No cards yet"))
        .child(div().text_size(12).text_color(t.dim).child("Use + Card to add one for a running agent."));

    const editingCard = this.editing ? byId.get(this.editing) : null;
    const composer = editingCard
      ? h_flex().flex_none().h(46).px(PAD).gap(8).items_center().border_t(1).border_color(t.border).bg(t.chrome ?? t.background)
        .on_key_down((e, cx) => { if (e.key === "escape") { cx.stop_propagation(); this.cancelEdit(cx); } })
        .child(div().flex_none().max_w(200).truncate().text_size(12).text_color(t.muted).child(`Request · ${editingCard.title || editingCard.terminal}`))
        .child(h_flex().flex_1().min_w(0).h(30).px(8).items_center().rounded(7).border_1().border_color(t.accent).bg(t.background)
          .child(Input.new(this.input).w_full().text_size(12.5).text_color(t.foreground)))
        .child(button("dash-req-cancel", "Cancel", (cx) => this.cancelEdit(cx)))
        .child(button("dash-req-save", "Save", (cx) => this.saveRequest(cx), { accent: true }))
      : null;

    return v_flex().id("dash-root").size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13)
      .on_size_change((size, cx) => {
        if (Math.round(size.width) !== Math.round(this.width)) { this.width = size.width; cx.notify(); }
      })
      .child(header)
      .when(Boolean(picker), (el) => el.child(picker))
      .when(Boolean(this.error), (el) => el.child(div().flex_none().px(PAD).pt(8).text_size(12).text_color(t.ansi1).child(this.error)))
      .child(div().id("dash-scroll").flex_1().min_h(0).overflow_y_scrollbar().p(PAD).child(grid))
      .when(Boolean(composer), (el) => el.child(composer));
  }
}
