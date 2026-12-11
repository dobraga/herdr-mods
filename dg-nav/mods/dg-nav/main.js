// Nav: the sidebar block that picks the main area's view (Terminals, Changes, PRs, Tasks, Inbox,
// Dashboard, Usage, Skills). It is the only mod that knows the layout ids of the views: others open
// a view with run("dg-nav.view:<id>") and read the shown one from shared("nav.view") = {id, at}.
//
// Layout it drives: the stack `views` (layout.select) and the hidden column `side` beside the
// terminal pane (layout.show / layout.toggle), and its own block `nav` (layout.resize to fit its rows).
// Sections are the person's: fold, rename, reorder, add, delete; stored in
// ~/.config/herdr-app/data/nav/nav.json. The model logic lives in nav.js (tested in Node).
//
// Copies: the block in the sidebar is the main copy (it owns the command queue and the file);
// right-click menus and the rename dialog are overlay copies of this mod that send their change
// back as a command (run("dg-nav.<op>:<args>")), so one copy writes the file.

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import * as fs from "fs/promises";
import { theme, run, layout, shared, setShared, nextCommand, checking, appHome, readTextFile, writeTextFile, openOverlay, closeOverlay, props, notify } from "herdr";
import { viewInfo, defaults, parseNav, serializeNav, rows, navHeight, viewOfCommand, parseCommand, applyCommand, stepView, inboxBadge, usageCritical } from "./nav.js";

const WC = "mods/workspace-chrome/";
const NARROW = 120; // px: below this the nav shows icons only (labels would clip).

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const stop = (_e, cx) => cx.stop_propagation();
const model = () => shared("nav.model") ?? defaults();

export default class Nav extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.overlay = p.overlay ?? null;
    if (p.sectionMenu) { this.sectionMenu = p.sectionMenu; return; }
    if (p.itemMenu) { this.itemMenu = p.itemMenu; return; }
    if (p.rename !== undefined) {
      const fresh = !p.rename;
      this.renaming = { id: p.rename, after: p.after ?? null, fresh };
      const name = fresh ? "New section" : (model().sections.find((s) => s.id === p.rename)?.name ?? "");
      this.name = InputState.new({ value: name, placeholder: "Section name" });
      this.name.on("submit", () => this.saveRename());
      this.name.set_selected_range({ start: 0, end: name.length });
      this.name.focus();
      if (!checking()) cx.timer.after(300, () => this.name.focus());
      return;
    }
    this.model = model();
    this.narrow = false;
    this.sentPx = null;
    this.dir = `${appHome()}/data/nav`;
    this.file = `${this.dir}/nav.json`;
    this.text = null; // the file as last read or written: the expected content of the next write
    if (checking()) return;
    cx.spawn(async (cx) => {
      this.text = await readTextFile(this.file).catch(() => null);
      this.model = parseNav(this.text);
      setShared("nav.model", this.model);
      cx.notify();
      for (;;) {
        await this.command(String(await nextCommand()));
        cx.notify();
      }
    });
  }

  // The shown view: the stack's pick, which Herdr keeps across restarts (not always the file's default).
  current() {
    return find(layout(), "views")?.active ?? shared("nav.view")?.id ?? "terminals";
  }

  publish(id) {
    if (shared("nav.view")?.id !== id) setShared("nav.view", { id, at: Date.now() });
  }

  select(id) {
    if (!viewInfo(id)) return;
    run("layout.select", { stack: "views", child: id });
    this.publish(id);
  }

  // The split lives on the Terminals view: from another view it goes back to Terminals with the split shown.
  toggleSplit() {
    const side = find(layout(), "side");
    if (!side) return;
    if (this.current() !== "terminals") {
      this.select("terminals");
      if (side.hidden) run("layout.show", { id: "side" });
      return;
    }
    run("layout.toggle", { id: "side" });
  }

  async command(cmd) {
    const view = viewOfCommand(cmd);
    if (view) return this.select(view);
    const { op } = parseCommand(cmd);
    if (op === "toggle-split") return this.toggleSplit();
    if (op === "next-view" || op === "prev-view") return this.select(stepView(this.model, this.current(), op === "next-view" ? 1 : -1));
    const next = applyCommand(this.model, cmd);
    if (!next || next === this.model) return;
    this.model = next;
    setShared("nav.model", next);
    await this.save(serializeNav(next));
  }

  // Expected = the text last read or written; when another window changed the file meanwhile,
  // read it again and retry once (this change wins).
  async save(text) {
    try {
      await fs.mkdir(this.dir, { recursive: true });
      try {
        await writeTextFile(this.file, text, this.text);
      } catch {
        await writeTextFile(this.file, text, await readTextFile(this.file).catch(() => null));
      }
      this.text = text;
    } catch (e) {
      notify({ title: "Nav not saved", body: String(e?.message ?? e), level: "warning" });
    }
  }

  saveRename() {
    const { id, after, fresh } = this.renaming;
    const name = this.name.value().trim();
    if (name) run(fresh ? `dg-nav.add-section:${after}:${name}` : `dg-nav.rename:${id}:${name}`);
    closeOverlay(this.overlay);
  }

  render() {
    const t = theme();
    if (this.sectionMenu) return this.sectionMenuView(t);
    if (this.itemMenu) return this.itemMenuView(t);
    if (this.renaming) return this.renameView(t);

    const m = model();
    const cur = this.current();
    const narrow = this.narrow;
    if (!checking()) {
      this.publish(cur);
      const px = navHeight(m, narrow);
      if (px !== this.sentPx) { this.sentPx = px; run("layout.resize", { id: "nav", px }); }
    }
    const side = find(layout(), "side");
    const splitOn = Boolean(side && !side.hidden);
    const inbox = inboxBadge(shared("inbox.count"));
    const usageHot = usageCritical(shared("status.signals"));

    const header = (r) => h_flex().id(`sec-${r.id}`).h(24).flex_none().px(4).gap(6).items_center().rounded(6)
      .text_size(11.5).font_medium().text_color(t.muted).cursor_pointer().hover((s) => s.text_color(t.foreground))
      .on_mouse_down("left", stop)
      .on_click(() => run(`dg-nav.fold:${r.id}`))
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "dg-nav", kind: "popup", width: 200, height: 172, props: { sectionMenu: r.id } });
      })
      .child(svg(WC + (r.folded ? "chevron-right.svg" : "chevron-down.svg")).size(12).flex_none())
      .child(div().flex_1().min_w(0).truncate().child(r.name))
      .when(r.folded && r.count > 0, (el) => el.child(div().text_size(10.5).text_color(t.dim).child(String(r.count))));

    const item = (r) => {
      const v = viewInfo(r.id);
      const on = r.id === cur;
      const badge = r.id === "inbox" && inbox > 0
        ? (narrow ? div().absolute().top(3).right(3).size(7).rounded(4).bg(t.ansi1)
          : div().px(5).rounded(6).bg(t.ansi1).text_size(10).text_color(t.background).child(String(inbox)))
        : r.id === "usage" && usageHot
          ? div().size(7).rounded(4).bg(t.ansi1).when(narrow, (el) => el.absolute().top(3).right(3))
          : null;
      const split = r.id === "terminals" && !narrow && side
        ? h_flex().id("nav-split").h(20).px(6).gap(4).flex_none().items_center().rounded(5).text_size(10.5)
          .border_1().border_color(splitOn ? t.accent : t.border).bg(splitOn ? t.selected : t.chrome)
          .text_color(splitOn ? t.foreground : t.muted).hover((s) => s.text_color(t.foreground))
          .tooltip("Toggle the Changes split")
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.toggleSplit(); })
          .child(svg(WC + "panel-right.svg").size(11)).child("split")
        : null;
      return h_flex().id(`nav-${r.id}`).h(28).flex_none().gap(8).items_center().rounded(6).cursor_pointer()
        .when(narrow, (el) => el.relative().w(32).justify_center().tooltip(v.label))
        .when(!narrow, (el) => el.px(8))
        .bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
        .hover((s) => s.bg(on ? t.selected : t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop)
        .on_click(() => this.select(r.id))
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          const n = model().sections.length;
          openOverlay({ mod: "dg-nav", kind: "popup", width: 200, height: 44 + 31 * n, props: { itemMenu: r.id } });
        })
        .child(svg(v.icon).size(14).flex_none())
        .when(!narrow, (el) => el.child(div().flex_1().min_w(0).truncate().child(v.label)))
        .when(Boolean(badge), (el) => el.child(badge))
        .when(Boolean(split), (el) => el.child(split));
    };

    return v_flex().id("nav-root").size_full().py(6).px(narrow ? 0 : 8).bg(t.chrome).text_size(13)
      .when(narrow, (el) => el.items_center())
      .on_size_change((size, cx) => {
        const n = size.width < NARROW;
        if (n !== this.narrow) { this.narrow = n; cx.notify(); }
      })
      .children(rows(m, narrow).map((r) => r.kind === "section" ? header(r)
        : r.kind === "item" ? item(r)
          : div().id(r.id).h(9).flex_none().w(20).flex().items_center().child(div().h(1).w_full().bg(t.border))));
  }

  menuItem(t, key, label, enabled, cmd) {
    return div().id(key).h(30).flex_none().px(10).flex().items_center().rounded(6)
      .text_color(enabled ? t.foreground : t.dim)
      .when(enabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click(() => { closeOverlay(this.overlay); cmd(); }))
      .child(label);
  }

  sectionMenuView(t) {
    const id = this.sectionMenu;
    const list = model().sections;
    const i = list.findIndex((s) => s.id === id);
    const dialog = (extra) => openOverlay({ mod: "dg-nav", kind: "dialog", width: 360, props: extra });
    return v_flex().id("nav-section-menu").size_full().p(5).gap(1).bg(t.popover).text_color(t.foreground).text_size(12.5)
      .child(this.menuItem(t, "sec-up", "Move up", i > 0, () => run(`dg-nav.section-up:${id}`)))
      .child(this.menuItem(t, "sec-down", "Move down", i >= 0 && i < list.length - 1, () => run(`dg-nav.section-down:${id}`)))
      .child(this.menuItem(t, "sec-rename", "Rename…", i >= 0, () => dialog({ rename: id })))
      .child(this.menuItem(t, "sec-new", "New section…", true, () => dialog({ rename: "", after: id })))
      .child(this.menuItem(t, "sec-delete", "Delete section", i >= 0 && list.length > 1, () => run(`dg-nav.delete-section:${id}`)));
  }

  itemMenuView(t) {
    const view = this.itemMenu;
    const list = model().sections;
    const here = list.find((s) => s.items.includes(view))?.id;
    return v_flex().id("nav-item-menu").size_full().p(5).gap(1).bg(t.popover).text_color(t.foreground).text_size(12.5)
      .child(div().px(10).pt(4).pb(4).text_size(11).text_color(t.muted).child("Move to section"))
      .children(list.map((s) => this.menuItem(t, `move-${s.id}`, s.id === here ? `${s.name} ✓` : s.name, s.id !== here, () => run(`dg-nav.move-item:${view}:${s.id}`))));
  }

  renameView(t) {
    const { fresh } = this.renaming;
    const button = (key, label, primary, action) => h_flex().id(key).h(32).px(14).flex_none().items_center().rounded(8).border_1()
      .border_color(primary ? t.solid : t.input).bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground)
      .text_size(12.5).font_medium().cursor_pointer().hover((s) => s.opacity(0.88)).on_click(action).child(label);
    return v_flex().id("nav-rename").w_full().p(20).gap(16).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(this.overlay); cx.stop_propagation(); } })
      .child(div().text_size(15).font_semibold().child(fresh ? "New section" : "Rename section"))
      .child(v_flex().gap(6)
        .child(div().text_size(12).font_medium().text_color(t.muted).child("Name"))
        .child(div().h(34).px(10).flex().items_center().rounded(8).border_1().border_color(t.input).bg(t.background)
          .child(Input.new(this.name).w_full().text_size(13).text_color(t.foreground))))
      .child(h_flex().pt(4).gap(8).justify_end()
        .child(button("nav-cancel", "Cancel", false, () => closeOverlay(this.overlay)))
        .child(button("nav-save", fresh ? "Add" : "Save", true, () => this.saveRename())));
  }
}
