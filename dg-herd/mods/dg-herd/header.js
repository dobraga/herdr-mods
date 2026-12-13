// The centre header (role "header"): a 56 px strip above the tab bar of the Chat layout. It names the active tab of the
// focused space: the agent's icon and state, the space name, the tab name (else the program name) and a line
// `State · age · branch · PR #n · machine`. Its agent is the focused agent when it is in that tab, else the tab's most
// urgent. A 1 s timer redraws when that line changes (the age). Runs no program.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, checking, focused, panes, shared, spaces, theme } from "herdr";
import { WC, style } from "./look.js";
import { forgeOf, prFor } from "./live.js";
import { URGENCY, headerOf } from "./model.js";
import { agentTile } from "./list.js";

const rank = (a) => { const i = URGENCY.indexOf(a?.status); return i < 0 ? URGENCY.length : i; };

export class Header {
  constructor(cx) {
    this.sig = "";
    if (checking()) return;
    cx.timer.every(1000, (cx) => {
      const { agent, ...fields } = this.model();
      const sig = JSON.stringify([agent?.address ?? null, fields]);
      if (sig !== this.sig) { this.sig = sig; cx.notify(); }
    });
  }

  close() {}

  // The header's fields from Herdr's live state: the focused space, its active tab, the agent and its pane, the PR.
  model() {
    const f = focused();
    const all = spaces();
    const space = all.find((x) => x.id === f?.space) ?? all.find((x) => x.active) ?? null;
    if (!space) return headerOf({ now: Date.now() });
    const tab = space.tabs?.find((x) => x.active)?.id ?? f?.tab ?? null;
    const inTab = agents().filter((a) => a.tab === tab);
    const agent = inTab.find((a) => a.focused) ?? [...inTab].sort((x, y) => rank(x) - rank(y))[0] ?? null;
    const pane = agent ? panes().find((p) => p.pane === agent.pane) ?? null : null;
    const machine = space.machine ?? "";
    const pr = pane ? prFor(forgeOf(shared("forge.state"), machine)?.prs ?? [], pane.branch, pane.cwd) : null;
    return { ...headerOf({ agent, space, pane, pr, now: Date.now() }), agent };
  }

  render() {
    const t = theme();
    const s = style();
    const bg = t[s.surface] ?? t.background;
    const root = h_flex().id("herd-header").size_full().px(14).gap(10).items_center().bg(bg).text_color(t.foreground);
    if (checking()) return root;
    const h = this.model();
    const tile = h.agent
      ? agentTile(t, h.agent, 42, 12, bg)
      : div().size(42).flex_none().flex().items_center().justify_center().rounded(s.r(10)).bg(t.raised).border_1().border_color(t.border)
        .child(svg(WC + "terminal.svg").size(18).flex_none().text_color(t.dim));
    return root
      .child(tile)
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().min_w(0).gap(8).items_center()
          .child(div().flex_none().max_w(320).truncate().text_size(14).font_semibold().child(h.title || " "))
          .when(Boolean(h.subtitle), (el) => el.child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.muted).child(h.subtitle))))
        .when(h.meta.length > 0, (el) => el.child(div().truncate().text_size(12).text_color(t.muted).child(h.meta.join(" · ")))));
  }
}
