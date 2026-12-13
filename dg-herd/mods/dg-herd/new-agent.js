// The new-agent popover (role "new"): pick an agent, a project, a model and an optional first prompt, then Open.
// What runs is decided by launch.js (`launchSpec`): a chat tab when herdr-chat is on, else the agent's TUI in a new tab
// of the project (or in a new space for "Other folder…"). Reads state.json once at open.

import { div, svg, image } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { appHome, checking, closeOverlay, focused, knownAgents, props, readTextFile, run, shared, spaces, theme } from "herdr";
import { WC, button } from "./look.js";
import { launchSpec, modelsOf, norm } from "./launch.js";

const LAST = "herd.lastAgent";
const OTHER = "__other__";
const selOf = (v) => (typeof v === "string" && v ? v : null);
const usable = (a) => a?.installed && a.agent !== false; // the rule of dg-new-tab/mods/dg-new-tab/model.js

export class New {
  constructor(cx) {
    this.cx = cx;
    this.sel = selOf(shared("space-folders.machine"));
    this.agents = [];
    this.agentKey = null;
    this.modelId = null;
    this.stateText = null;
    this.done = false;
    this.loaded = false;
    this.error = null;
    this.prompt = InputState.new({ placeholder: "Optional first message", value: "" });
    this.other = InputState.new({ placeholder: "/path/to/folder", value: "" });
    const f = focused();
    const list = this.spaceList();
    this.spaceId = props()?.space ?? list.find((s) => s.id === f?.space)?.id ?? list.find((s) => s.active)?.id ?? list[0]?.id ?? OTHER;
    if (checking()) return;
    cx.spawn(async (cx) => {
      try { this.stateText = await readTextFile(`${appHome()}/data/herdr-chat/state.json`); } catch { this.stateText = null; }
      try { this.agents = (await knownAgents({ on: this.sel })).filter(usable); } catch { this.agents = []; }
      const last = localStorage.getItem(LAST);
      this.agentKey = (this.agents.find((a) => norm(a.key) === last) ?? this.agents[0])?.key ?? null;
      this.loaded = true;
      cx.notify();
    });
  }

  close() {}

  spaceList() {
    return spaces().filter((s) => this.sel === null || (s.machine ?? "") === this.sel);
  }

  agent() {
    return this.agents.find((a) => a.key === this.agentKey) ?? null;
  }

  spec() {
    const a = this.agent();
    const space = this.spaceId === OTHER ? null : spaces().find((s) => s.id === this.spaceId) ?? null;
    const other = space ? null : this.other.value().trim();
    return launchSpec({
      agentKey: a?.key, agent: a, modelId: this.modelId, prompt: this.prompt.value(),
      spaceId: space ? String(space.id) : "", folder: space?.folder ?? null, otherFolder: other,
      sel: space ? space.machine ?? "" : this.sel ?? "", stateText: this.stateText,
    });
  }

  isChat() {
    return this.agent() !== null && this.spec()[1].mod === "chat";
  }

  open(cx) {
    if (this.done) return;
    const a = this.agent();
    if (!a) { this.error = "No agent installed on this server."; cx.notify(); return; }
    if (this.spaceId === OTHER && !this.other.value().trim()) { this.error = "Type a folder."; cx.notify(); return; }
    this.done = true;
    const [cmd, args] = this.spec();
    localStorage.setItem(LAST, norm(a.key));
    closeOverlay(props().overlay);
    run(cmd, args);
  }

  render() {
    const t = theme();
    const label = (text) => div().text_size(10.5).font_semibold().text_color(t.dim).mt(10).mb(4).child(text);
    const chat = this.isChat();
    const chip = (id, text, on, pick, dim) => h_flex().id(id).h(26).px(9).items_center().rounded(7).text_size(12).cursor_pointer()
      .border_1().border_color(on ? t.accent : t.border).bg(on ? t.selected : t.raised).opacity(dim ? 0.5 : 1)
      .text_color(on ? t.foreground : t.muted).hover((s) => s.bg(t.hover)).on_click((_e, cx) => { pick(); cx.notify(); }).child(text);
    const tile = (a) => {
      const on = a.key === this.agentKey;
      const icon = a.icon ? (a.tint ? svg(a.icon).size(20).flex_none().text_color(t.foreground) : image(a.icon).size(20).flex_none()) : svg(WC + "terminal.svg").size(18).flex_none().text_color(t.muted);
      return v_flex().id(`agent-${a.key}`).w(76).h(58).items_center().justify_center().gap(4).rounded(9).cursor_pointer()
        .border_1().border_color(on ? t.accent : t.border).bg(on ? t.selected : t.raised).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.agentKey = a.key; this.modelId = null; cx.notify(); })
        .child(icon).child(div().max_w(70).truncate().text_size(10.5).text_color(on ? t.foreground : t.muted).child(a.name ?? a.key));
    };
    const frame = (state) => h_flex().h(28).px(8).items_center().rounded(7).border_1().border_color(t.input).bg(t.background)
      .child(Input.new(state).w_full().h_full().text_size(12).text_color(t.foreground));
    const models = modelsOf(this.agentKey ?? "");
    const list = this.spaceList();
    return v_flex().id("new-agent").w_full().min_h(0).p(14).gap(0).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => { if (e.keystroke === "enter") this.open(cx); })
      .child(div().text_size(14).font_semibold().child("New agent"))
      .child(label("AGENT"))
      .child(this.agents.length
        ? h_flex().flex_wrap().gap(6).children(this.agents.map(tile))
        : div().text_size(12).text_color(t.muted).child(this.loaded ? "No agent installed on this server." : "Looking for agents…"))
      .child(label("PROJECT"))
      .child(h_flex().flex_wrap().gap(6)
        .children(list.map((s) => chip(`sp-${s.id}`, s.name ?? s.folder, s.id === this.spaceId, () => { this.spaceId = s.id; })))
        .child(chip("sp-other", "Other folder…", this.spaceId === OTHER, () => { this.spaceId = OTHER; })))
      .when(this.spaceId === OTHER, (el) => el.child(div().mt(6).child(frame(this.other))))
      .child(label("MODEL"))
      .child(h_flex().flex_wrap().gap(6).opacity(chat ? 0.5 : 1)
        .child(chip("md-default", "Agent default", this.modelId === null, () => { if (!chat) this.modelId = null; }, chat))
        .children(models.map(([id, name]) => chip(`md-${id}`, name, this.modelId === id, () => { if (!chat) this.modelId = id; }, chat))))
      .child(label("PROMPT"))
      .child(div().opacity(chat ? 0.5 : 1).child(frame(this.prompt)))
      .when(chat, (el) => el.child(div().mt(6).text_size(11).text_color(t.dim).child("Chat mode: set these in the chat")))
      .when(Boolean(this.error), (el) => el.child(div().mt(6).text_size(11).text_color(t.ansi1).child(this.error)))
      .child(h_flex().mt(14).gap(8).justify_end()
        .child(button(t, "na-cancel", "Cancel", () => closeOverlay(props().overlay)))
        .child(button(t, "na-open", "Open", (cx) => this.open(cx), { kind: "accent" })));
  }
}
