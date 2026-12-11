import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run } from "herdr";
import { cfg, usageColor } from "./usage-settings.js";
import { formatReset, paceOf, WINDOW_MS } from "./segments/usage.js";

function formatAge(ts) {
  if (!ts) return "not fetched yet";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 10) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}

function meterRow(id, label, pct, resetIso, t, windowMs) {
  const rawPace = paceOf(resetIso, windowMs);
  const pace = cfg.showPace ? rawPace : null;
  const value = Number(pct ?? 0);
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const color = usageColor(clamped, rawPace, t, t.ansi2);
  const reset = formatReset(resetIso);
  // A member's Go allowance is often below 1%: show one decimal there instead of a flat 0%.
  const shown = value <= 0 ? "0" : value < 0.1 ? "<0.1" : value < 10 ? (Math.round(value * 10) / 10).toFixed(1) : String(clamped);
  return v_flex()
    .id(id)
    .gap(4)
    .child(
      h_flex()
        .items_center()
        .gap(6)
        .text_size(11.5)
        .child(div().flex_1().truncate().text_color(t.foreground).child(label))
        .when(Boolean(reset), (el) => el.child(div().text_size(10.5).text_color(t.dim).child(`resets ${reset}`)))
        .child(div().w(62).text_right().font_medium().text_color(color).child(`${shown}% used`)),
    )
    .child(
      div()
        .h(5)
        .w(310)
        .rounded(3)
        .bg(t.raised)
        .overflow_hidden()
        .relative()
        .child(div().h_full().w(Math.round((310 * clamped) / 100)).bg(color).rounded(3))
        .when(pace !== null, (el) => el.child(div().absolute().top(0).h_full().w(2).left(Math.round((308 * pace) / 100)).bg(t.foreground).opacity(0.7))),
    );
}

// Pure element builder for the usage card; rendered as the content of an anchored Popup.
export function usageCard({ t, data, pinned, loading, onHover, onMove, onRefresh, onDismiss }) {
  const claude = data?.claude;
  const agy = data?.agy;
  const opencode = data?.opencode;
  const stop = (_e, cx) => cx.stop_propagation();

  // Transparent wrapper: its bottom padding lifts the card off the status bar and still counts as "hovered".
  return v_flex().id("usage-card-hit").pb(12).on_hover(onHover).on_mouse_move(onMove).child(card({ t, data, claude, agy, opencode, pinned, loading, onRefresh, onDismiss, stop }));
}

function card({ t, data, claude, agy, opencode, pinned, loading, onRefresh, onDismiss, stop }) {
  return v_flex()
    .id("usage-card")
    .w(356)
    .rounded(10)
    .bg(t.popover)
    .border_1()
    .border_color(t.border)
    .shadow_lg()
    .text_color(t.foreground)
    .text_size(12)
    .child(
      h_flex()
        .h(36)
        .px(12)
        .gap(8)
        .items_center()
        .border_b(1)
        .border_color(t.border)
        .child(div().flex_1().font_semibold().text_size(12.5).child("Subscription Usage"))
        .when(pinned, (el) =>
          el.child(div().px(5).py(1).rounded(4).bg(t.selected).text_size(10).text_color(t.muted).child("pinned")),
        )
        .child(
          div()
            .id("usage-refresh")
            .px(7)
            .py(3)
            .rounded(5)
            .cursor_pointer()
            .text_size(11)
            .text_color(t.muted)
            .hover((s) => s.bg(t.hover).text_color(t.foreground))
            .on_mouse_down("left", stop)
            .on_click(onRefresh)
            .child(loading ? "Refreshing…" : "Refresh"),
        )
        .child(
          div()
            .id("usage-close")
            .p(4)
            .rounded(5)
            .cursor_pointer()
            .text_color(t.dim)
            .hover((s) => s.bg(t.hover).text_color(t.foreground))
            .on_mouse_down("left", stop)
            .on_click(onDismiss)
            .child(svg("mods/pane/close.svg").size(12)),
        ),
    )
    .child(
      v_flex()
        .p(12)
        .gap(12)
        .child(
          v_flex()
            .p(10)
            .gap(8)
            .rounded(8)
            .bg(t.background)
            .border_1()
            .border_color(t.border)
            .child(
              h_flex()
                .items_center()
                .gap(7)
                .child(image("icons/claude.svg").size(14))
                .child(div().flex_1().font_semibold().text_size(12).child("Claude Code"))
                .when(Boolean(claude?.tier), (el) =>
                  el.child(div().px(5).py(1).rounded(4).border_1().border_color(t.border).text_size(10).text_color(t.muted).child(claude.tier)),
                ),
            )
            .when(Boolean(claude?.error) && !claude?.fiveHour, (el) =>
              el.child(div().text_size(11).text_color(t.dim).child(claude.error)),
            )
            .when(Boolean(claude && !claude.error) || Boolean(claude?.fiveHour), (el) =>
              el
                .child(meterRow("cl-5h", "5h session", claude?.fiveHour?.utilization ?? 0, claude?.fiveHour?.resets_at, t, WINDOW_MS["5h"]))
                .child(meterRow("cl-7d", "7d weekly", claude?.sevenDay?.utilization ?? 0, claude?.sevenDay?.resets_at, t, WINDOW_MS["7d"]))
                .when(Boolean(claude?.scoped?.length), (e2) =>
                  e2.children(claude.scoped.map((s, idx) => meterRow(`cl-sc-${idx}`, s.label, s.percent, s.resets_at, t))),
                )
                .when(Boolean(claude?.extra), (e2) =>
                  e2.child(
                    h_flex()
                      .pt(2)
                      .items_center()
                      .text_size(10.5)
                      .text_color(t.dim)
                      .child(div().flex_1().child("Extra usage"))
                      .child(`${claude.extra.used} / ${claude.extra.limit}`),
                  ),
                ),
            ),
        )
        .when(Boolean(agy), (root) => root.child(
          v_flex()
            .p(10)
            .gap(8)
            .rounded(8)
            .bg(t.background)
            .border_1()
            .border_color(t.border)
            .child(
              h_flex()
                .items_center()
                .gap(7)
                .child(image("icons/antigravity.svg").size(14).flex_none())
                .child(div().flex_1().font_semibold().text_size(12).child("Antigravity")),
            )
            .when(Boolean(agy?.error) && !agy?.groups?.length, (el) =>
              el.child(div().text_size(11).text_color(t.dim).child(agy.error)),
            )
            .when(Boolean(agy?.groups?.length), (el) =>
              el.children(
                agy.groups.map((g, gi) =>
                  v_flex()
                    .id(`agy-g-${gi}`)
                    .gap(6)
                    .when(gi > 0, (e2) => e2.pt(4).border_t(1).border_color(t.border))
                    .child(div().text_size(11).font_medium().text_color(t.muted).child(g.name))
                    .children(
                      [...g.buckets]
                        .sort((a, b) => (a.window === "5h" ? -1 : b.window === "5h" ? 1 : 0))
                        .map((b, bi) => {
                          const used = b.usedPct ?? Math.max(0, Math.min(100, 100 - (b.remainingPct ?? 100)));
                          return meterRow(
                            `agy-b-${gi}-${bi}`,
                            b.window === "5h" ? "5h limit" : b.window === "weekly" ? "Weekly limit" : b.window,
                            used,
                            b.resetTime,
                            t,
                            WINDOW_MS[b.window],
                          );
                        }),
                    ),
                ),
              ),
            ),
        ))
        .when(Boolean(opencode), (root) => root.child(
          v_flex()
            .p(10)
            .gap(8)
            .rounded(8)
            .bg(t.background)
            .border_1()
            .border_color(t.border)
            .child(
              h_flex()
                .items_center()
                .gap(7)
                .child(svg("mods/dg-status-bar/icons/opencode.svg").size(13).flex_none().text_color(t.foreground))
                .child(div().flex_1().font_semibold().text_size(12).child("OpenCode"))
                .when(Boolean(opencode?.go), (el) =>
                  el.child(
                    div()
                      .px(5)
                      .py(1)
                      .rounded(4)
                      .border_1()
                      .border_color(t.border)
                      .text_size(10)
                      .text_color(t.muted)
                      .child(opencode?.plan === "go-teams" ? "Go Teams" : opencode?.plan === "go-plus" ? "Go Plus" : "Go"),
                  ),
                ),
            )
            .when(Boolean(opencode?.error) && !opencode?.go && !opencode?.budgets?.length, (el) =>
              el.child(div().text_size(11).text_color(t.dim).child(opencode.error)),
            )
            .when(Boolean(opencode?.go), (el) =>
              el
                .when(Boolean(opencode.go.rolling), (e2) =>
                  e2.child(meterRow("oc-5h", "5h rolling", opencode.go.rolling.percent, opencode.go.rolling.resetsAt, t, WINDOW_MS["5h"])),
                )
                .when(Boolean(opencode.go.weekly), (e2) =>
                  e2.child(meterRow("oc-7d", "Weekly", opencode.go.weekly.percent, opencode.go.weekly.resetsAt, t, WINDOW_MS.weekly)),
                )
                .when(Boolean(opencode.go.monthly), (e2) =>
                  e2.child(meterRow("oc-30d", "Monthly", opencode.go.monthly.percent, opencode.go.monthly.resetsAt, t, WINDOW_MS.monthly)),
                ),
            )
            .when(Boolean(opencode?.budgets?.length), (el) =>
              el.children(
                opencode.budgets.map((b, bi) =>
                  meterRow(`oc-bud-${bi}`, `${b.label} ($${b.spent.toFixed(2)} / $${b.limit.toFixed(2)})`, b.percent, b.resetsAt, t),
                ),
              ),
            ),
        )),
    )
    .child(
      h_flex()
        .px(12)
        .pb(10)
        .items_center()
        .text_size(10.5)
        .text_color(t.dim)
        .child(div().flex_1().child(`Updated ${formatAge(data?.updatedAt)}`))
        .child("Click status bar to pin"),
    )
    .child(
      // The full page (tokens, cost, plan limits) is dg-usage's view, opened through dg-nav.
      h_flex()
        .id("usage-page-link")
        .px(12)
        .py(8)
        .items_center()
        .border_t(1)
        .border_color(t.border)
        .text_size(11.5)
        .text_color(t.muted)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("dg-nav.view:usage");
          onDismiss?.(_e, cx);
        })
        .child(div().flex_1().child("Usage page →")),
    );
}
