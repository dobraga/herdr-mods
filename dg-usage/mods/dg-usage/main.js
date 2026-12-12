// dg-usage: the Usage page, the `usage` view of dg-nav's main-area stack.
// Top: plan limits with pace (Claude from the status bar's shared("usage.data"); Antigravity from `agy usage --json`).
// Below: token usage and estimated cost from Claude's session logs, through usage-scan.py (Claude only: the other
// providers have no readable token data on this machine and show "n/a").
// The scanner and agy run when the view is shown, then every 10 minutes while it stays shown, never more often
// (dg-nav does not pause a hidden view, so the timers check shared("nav.view") themselves).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, appHome, checking, exec, hc, home, readTextFile, shared, spaces, theme } from "herdr";
import { PERIODS, GROUPS, filterPeriod, filterProvider, groupBy, totals, dailyBars, naProviders, providerLabel, fmtTokens, fmtCost } from "./ledger.js";
import { parseAgyUsage, windowLabel } from "./agy-limits.js";
import { WINDOW_MS, paceOf, paceLevel } from "./pace.js";

const EVERY_MS = 10 * 60 * 1000;
const SCAN_TIMEOUT_MS = 180000; // the first, cold scan reads 30 days of logs (about 7-10 s); keep a wide margin
const AGY_TIMEOUT_MS = 25000;
const BAR_W = 320;

function ago(ts) {
  if (!ts) return "never";
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`;
}

function untilText(iso) {
  const ms = Date.parse(iso ?? "") - Date.now();
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return "resets soon";
  const mins = Math.floor(ms / 60000);
  const h = Math.floor(mins / 60);
  const d = Math.floor(h / 24);
  return `resets in ${d > 0 ? `${d}d ${h % 24}h` : h > 0 ? `${h}h ${String(mins % 60).padStart(2, "0")}m` : `${Math.max(1, mins)}m`}`;
}

export default class Usage extends View {
  init(_props, cx) {
    this.period = "7d";
    this.group = "space";
    this.provider = "all";
    this.ledger = null;
    this.scanAt = 0;
    this.scanning = false;
    this.scanError = null;
    this.agy = { rows: null, okAt: 0, error: null, missing: false };
    this.agyAt = 0; // last agy start
    this.agyBusy = false;
    this.names = {};
    this.wasShown = false;
    if (checking()) return;
    cx.timer.every(2000, (cx) => this.tick(cx));
    cx.timer.every(60000, (cx) => { if (this.shown()) cx.notify(); }); // reset times and "ago" labels
  }

  shown() {
    return shared("nav.view")?.id === "usage";
  }

  // Runs the scanner and agy when the view becomes shown and every 10 minutes while it stays shown.
  tick(cx) {
    const shown = this.shown();
    const appeared = shown && !this.wasShown;
    this.wasShown = shown;
    if (!shown) return;
    if (Date.now() - this.scanAt >= EVERY_MS) this.refresh(cx, false);
    else if (appeared) cx.notify();
  }

  // Refresh (force) rescans at once; agy still runs at most every 10 minutes (it costs a few seconds and a request).
  refresh(cx, force) {
    this.scanAt = Date.now(); // also when it fails: a failing scan is retried after 10 minutes, not every tick
    cx.spawn(async (cx) => { await this.scan(force); cx.notify(); });
    if (Date.now() - this.agyAt >= EVERY_MS) {
      this.agyAt = Date.now();
      cx.spawn(async (cx) => { await this.loadAgy(); cx.notify(); });
    }
    cx.spawn(async (cx) => { await this.loadNames(); cx.notify(); });
    cx.notify();
  }

  async scan(force) {
    if (this.scanning) { if (force) this.rescan = true; return; } // a Refresh during a scan runs again when it ends
    this.scanning = true;
    try {
      // 60 s, not 600: the 10-minute tick must not get back a ledger stamped a moment under 10 minutes ago.
      // A ledger that young (another copy of the scanner, e.g. dg-skills) is reused as is.
      const args = ["-I", `${appHome()}/mods/dg-usage/usage-scan.py`, "--max-age", force ? "0" : "60"];
      const res = await exec("python3", args, { timeout: SCAN_TIMEOUT_MS });
      if (res.code !== 0) throw new Error(res.stderr.trim().split("\n").pop() || `exit ${res.code}`);
      this.ledger = JSON.parse(res.stdout);
      this.scanError = null;
    } catch (e) {
      this.scanError = String(e?.message ?? e);
    } finally {
      this.scanning = false;
    }
    if (this.rescan) { this.rescan = false; await this.scan(true); }
  }

  async loadAgy() {
    if (this.agyBusy) return;
    this.agyBusy = true;
    try {
      const res = await exec("agy", ["usage", "--json"], { timeout: AGY_TIMEOUT_MS });
      if (res.code === 127) { this.agy = { ...this.agy, missing: true, error: null }; return; }
      const rows = res.code === 0 ? parseAgyUsage(res.stdout) : null;
      if (rows) this.agy = { rows, okAt: Date.now(), error: null, missing: false };
      else this.agy = { ...this.agy, error: res.code === 0 ? "unreadable answer" : `agy exited ${res.code}` };
    } catch (e) {
      const msg = String(e?.message ?? e);
      if (/not found|ENOENT|no such file/i.test(msg)) this.agy = { ...this.agy, missing: true, error: null };
      else this.agy = { ...this.agy, error: /timed? ?out/i.test(msg) ? "timed out" : msg };
    } finally {
      this.agyBusy = false;
    }
  }

  // Live Claude sessions are named after their terminal's title: terminal -> foreground pid -> ~/.claude/sessions/<pid>.json.
  async loadNames() {
    const names = {};
    const live = agents().filter((a) => a.program?.key === "claude" || /claude/i.test(a.app ?? "")).slice(0, 24);
    for (const a of live) {
      try {
        const g = await hc(["get", a.address, "--json"]);
        if (g.code !== 0) continue;
        const pid = JSON.parse(g.stdout)?.foreground?.pid;
        if (!pid) continue;
        const text = await readTextFile(`${home()}/.claude/sessions/${pid}.json`);
        const sid = text ? JSON.parse(text)?.sessionId : null;
        if (sid) names[sid] = a.pane_name || a.title || sid.slice(0, 8);
      } catch {
        // a terminal that went away or has no session file keeps the id-based name
      }
    }
    this.names = names;
  }

  render(_cx) {
    const t = theme();
    const settings = shared("usage.settings") ?? {};
    const view = filterProvider(filterPeriod(this.ledger, this.period, new Date()), this.provider);
    return v_flex().id("usage-scroll").size_full().overflow_y_scroll().bg(t.background).text_color(t.foreground).text_size(13)
      .child(v_flex().p(16).gap(14).max_w(1100)
        .child(this.toolbar(t))
        .when(Boolean(this.scanError), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(`Scan failed: ${this.scanError}`)))
        .child(this.limits(t, settings))
        .child(this.totalsRow(t, view))
        .child(this.bars(t))
        .child(this.table(t, view))
        .when(Boolean(this.ledger?.source), (el) => el.child(this.sourceLine(t))));
  }

  sourceLine(t) {
    const { projects, files, scanner } = this.ledger.source;
    const h = home();
    const path = h && projects.startsWith(h) ? `~${projects.slice(h.length)}` : projects;
    const at = new Date(this.ledger.generatedAt);
    const hhmm = Number.isNaN(at.getTime()) ? "?" : `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
    return div().text_size(11).text_color(t.dim).child(`Read ${path} · ${files} files · scanned ${hhmm} · scanner ${scanner}`);
  }

  toolbar(t) {
    const providers = ["all", ...Object.keys(this.ledger?.providers ?? { claude: 1 })];
    const status = this.scanning ? "Scanning…" : `Scanned ${ago(this.scanAt && this.ledger ? this.scanAt : 0)}`;
    return h_flex().gap(10).items_center().flex_wrap()
      .child(div().text_size(16).font_semibold().mr(6).child("Usage"))
      .child(label(t, "Period"))
      .child(segmented(t, "period", PERIODS, this.period, (v, c) => { this.period = v; c.notify(); }))
      .child(label(t, "Group by"))
      .child(segmented(t, "group", GROUPS, this.group, (v, c) => { this.group = v; c.notify(); }))
      .child(label(t, "Provider"))
      .child(segmented(t, "provider", providers.map((p) => ({ value: p, label: p === "all" ? "All" : providerLabel(p) })), this.provider, (v, c) => { this.provider = v; c.notify(); }))
      .child(div().flex_1())
      .child(div().text_size(11).text_color(t.dim).child(status))
      .child(div().id("usage-refresh").px(8).py(3).rounded(6).border_1().border_color(t.border).text_size(11.5).text_color(t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, c) => this.refresh(c, true))
        .child("Refresh"));
  }

  limits(t, settings) {
    const cl = shared("usage.data")?.claude;
    const box = v_flex().p(12).gap(8).rounded(10).border_1().border_color(t.border).bg(t.surface ?? t.raised)
      .child(h_flex().gap(6).items_center()
        .child(div().font_semibold().child("Plan limits"))
        .child(div().text_size(11).text_color(t.dim).child("(pace tick = expected use now)")));
    const lim = (id, name, pct, reset, windowMs) => limitRow(t, settings, id, name, pct, reset, windowMs);
    box.child(div().text_size(12).font_semibold().text_color(t.muted).child("Claude"));
    if (cl?.fiveHour || cl?.sevenDay) {
      if (cl.fiveHour) box.child(lim("cl-5h", "Claude · 5h", Number(cl.fiveHour.utilization ?? 0), cl.fiveHour.resets_at, WINDOW_MS["5h"]));
      if (cl.sevenDay) box.child(lim("cl-7d", "Claude · 7d", Number(cl.sevenDay.utilization ?? 0), cl.sevenDay.resets_at, WINDOW_MS["7d"]));
    } else {
      box.child(note(t, cl?.error ? `n/a (${cl.error})` : "n/a (the status bar has not fetched Claude usage yet)"));
    }
    const agyHead = h_flex().gap(6).items_center().pt(4)
      .child(div().text_size(12).font_semibold().text_color(t.muted).child("Antigravity"))
      .when(Boolean(this.agy.error) && Boolean(this.agy.rows), (el) => el.child(div().text_size(10.5).text_color(t.blocked).child(`stale: ${this.agy.error} · data from ${ago(this.agy.okAt)}`)));
    box.child(agyHead);
    if (this.agy.missing) box.child(note(t, "n/a (agy is not installed)"));
    else if (this.agy.rows?.length) {
      this.agy.rows.forEach((r, i) => {
        box.child(r.disabled
          ? note(t, `${r.group} · ${windowLabel(r.window)}: disabled`)
          : lim(`agy-${i}`, `${r.group} · ${windowLabel(r.window)}`, r.pctUsed, r.resetsAt, WINDOW_MS[r.window]));
      });
    } else box.child(note(t, this.agy.error ? `n/a (${this.agy.error})` : this.agyBusy ? "Reading agy usage…" : "n/a"));
    return box;
  }

  totalsRow(t, view) {
    const s = totals(view);
    const cell = (name, value) => v_flex().flex_1().p(10).gap(2).rounded(8).border_1().border_color(t.border)
      .child(div().text_size(11).text_color(t.dim).child(name))
      .child(div().text_size(15).font_semibold().child(value));
    return h_flex().gap(8)
      .child(cell("input", fmtTokens(s.in)))
      .child(cell("output", fmtTokens(s.out)))
      .child(cell("cache read", fmtTokens(s.cacheRead)))
      .child(cell("cache write", fmtTokens(s.cacheWrite)))
      .child(cell(s.partial ? "est. cost (some models unpriced)" : "est. cost", fmtCost(s.cost)));
  }

  // 30 daily bars (always the last 30 days, the provider filter applied): height by est. cost, else by tokens.
  bars(t) {
    const data = dailyBars(filterProvider(this.ledger, this.provider), new Date());
    const byCost = data.some((d) => d.cost > 0);
    const val = (d) => (byCost ? d.cost ?? 0 : d.tokens);
    const max = Math.max(...data.map(val), 0) || 1;
    return v_flex().gap(4)
      .child(div().text_size(11).text_color(t.dim).child(`Last 30 days · ${byCost ? "est. cost" : "tokens"} per day`))
      .child(h_flex().h(64).gap(3).items_end()
        .children(data.map((d, i) => div().id(`day-${i}`).w(14).flex_none().rounded(2)
          .h(Math.max(2, Math.round((60 * val(d)) / max)))
          .bg(val(d) > 0 ? t.accent : t.raised)
          .tooltip(`${d.date}: ${fmtTokens(d.tokens)} tok · ${fmtCost(d.cost)}${d.partial && d.cost != null ? "+" : ""}`))));
  }

  table(t, view) {
    const skills = this.group === "skill";
    const ctx = { spaces: spaces(), home: home(), names: this.names };
    const rows = groupBy(view, this.group, ctx);
    const na = naProviders(this.ledger).filter((p) => this.provider === "all" || this.provider === p.provider);
    const cols = skills ? ["Provider", "Skill", "Loads", "~Tokens", "Est. cost"] : ["Provider", "Name", "Input", "Output", "Est. cost"];
    const line = (id, cells, { head = false } = {}) => h_flex().id(id).h(28).px(8).gap(8).items_center().border_b(1).border_color(t.border)
      .text_size(head ? 11 : 12.5).text_color(head ? t.dim : t.foreground)
      .child(div().w(100).flex_none().truncate().child(cells[0]))
      .child(div().flex_1().min_w(0).truncate().child(cells[1]))
      .children(cells.slice(2).map((c) => div().w(96).flex_none().text_right().child(c)));
    const out = v_flex().rounded(10).border_1().border_color(t.border).overflow_hidden()
      .child(line("usage-head", cols, { head: true }));
    rows.forEach((r, i) => out.child(line(`row-${i}`, skills
      ? [providerLabel(r.provider), r.label, String(r.loads), fmtTokens(r.tokensEst), fmtCost(r.cost)]
      : [providerLabel(r.provider), r.label, fmtTokens(r.in), fmtTokens(r.out), r.partial && r.cost != null ? `${fmtCost(r.cost)}+` : fmtCost(r.cost)])));
    if (!rows.length && !na.length) out.child(div().p(10).text_size(12).text_color(t.dim).child(this.ledger ? "No usage in this period." : this.scanning ? "Reading the logs…" : "No data yet."));
    na.forEach((p) => out.child(h_flex().id(`na-${p.provider}`).h(28).px(8).gap(8).items_center().border_b(1).border_color(t.border).text_size(12.5)
      .child(div().w(100).flex_none().child(p.label))
      .child(div().flex_1().text_color(t.dim).child(`n/a (${p.reason})${p.provider === "antigravity" ? " · plan limits above" : ""}`))));
    return out;
  }
}

function limitRow(t, settings, id, name, pct, reset, windowMs) {
  const used = Math.max(0, Math.min(100, Number(pct) || 0));
  const pace = paceOf(reset, windowMs);
  const level = paceLevel(used, pace, { colorMode: settings.colorMode ?? "pace", warn: settings.warn ?? 60, critical: settings.critical ?? 90 });
  const color = level === "critical" ? t.ansi1 : level === "warn" ? t.blocked : t.ansi2;
  const parts = [`${Math.round(used)}%`, pace != null ? `pace ${pace}%` : null, untilText(reset) || null].filter(Boolean);
  return h_flex().id(id).gap(10).items_center().text_size(12)
    .child(div().w(240).flex_none().truncate().child(name))
    .child(div().w(BAR_W).h(6).flex_none().rounded(3).bg(t.raised).relative().overflow_hidden()
      .child(div().h_full().w(Math.round((BAR_W * used) / 100)).bg(color).rounded(3))
      .when(pace != null && settings.showPace !== false, (el) => el.child(div().absolute().top(0).h_full().w(2).left(Math.round(((BAR_W - 2) * pace) / 100)).bg(t.foreground).opacity(0.7))))
    .child(div().text_size(11).text_color(t.muted).child(parts.join(" · ")));
}

const label = (t, text) => div().text_size(11).text_color(t.dim).child(text);
const note = (t, text) => div().text_size(11.5).text_color(t.dim).child(text);

function segmented(t, id, options, value, pick) {
  return h_flex().flex_none().p(2).gap(2).rounded(7).bg(t.background).border_1().border_color(t.border)
    .children(options.map((o) => {
      const on = o.value === value;
      return div().id(`${id}-${o.value}`).h(22).px(8).flex().items_center().rounded(5).text_size(11.5).cursor_pointer()
        .bg(on ? t.raised : t.background).text_color(on ? t.foreground : t.muted)
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, c) => pick(o.value, c))
        .child(o.label);
    }));
}
