// dg-usage: the Usage page, the `usage` view of dg-nav's main-area stack. Layout from docs/mockups/usage-all-agents.html
// (Decision 11 of docs/tasks/plan-usage-all-agents.md): headlines, window timelines and curves per agent (limits: Claude
// and OpenCode from the status bar's shared("usage.data"), Codex from its logs via the ledger, Antigravity from
// `agy usage --json`), then totals, token/cost per day, token/cost share, the table and the Coverage card, from usage-scan.py's ledger
// (Claude Code, Codex, OpenCode and Antigravity logs).
// The scanner and agy run when the view is shown, then every 10 minutes while it stays shown, never more often
// (dg-nav does not pause a hidden view, so the timers check shared("nav.view") themselves).
// Everything follows shared("space-folders.machine"): scanner, agy, names, spaces and home are those of the chosen
// machine, one state per machine (machine.js slotOf), so a result never shows on another machine.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, appHome, checking, exec, hc, home, readTextFile, shared, spaces, theme } from "herdr";
import { PERIODS, GROUPS, PROVIDER_COLORS, dayKey, filterPeriod, filterProvider, groupBy, totals, dailyByProvider, shareByProvider, unpricedModels, tokenCount, naProviders, providerLabel, spaceOfCwd, fmtTokens, fmtCost } from "./ledger.js";
import { parseAgyUsage } from "./agy-limits.js";
import { limitWindows, pickWindows, verdict, shares, cumulative, areaPoints, dayCount, burningNow, monthSpend, headline, agyModels } from "./windows.js";
import { coverage, opencodeHasLimits } from "./coverage.js";
import { PROVIDER_ORDER, spaceColors, verdictColor, square, dot, grid4, track, windowTicks, axis, yAxis, niceMax, area, columns, shareBar, legend, coverageGrid, hhmm, dayTime } from "./charts.js";
import { onOf, sh, readOn, pythonRunner, agyOn } from "./machine-io.js";
import { slotOf, usageFor, agentsOn, machineLabel } from "./machine.js";

const EVERY_MS = 10 * 60 * 1000;
const SCAN_TIMEOUT_MS = 180000; // the first, cold scan reads 30 days of logs (about 7-10 s); keep a wide margin
const AGY_TIMEOUT_MS = 25000;
const TRACK_W = 1040; // about the track width at the page's max width: a segment gets its label from 40 px
const LIVE_MS = 15 * 60 * 1000;
const ROW_CAP = 60;
const VERDICT_WORD = { dry: "runs dry", tight: "tight", ok: "under pace", unknown: "too early", stale: "stale" };
const HIGHLIGHT = /(\d+d \d+h|\d+h \d+m|\d+m|\d+(?:\.\d+)?%|\$[\d.,]+)/;

function ago(ts) {
  if (!ts) return "never";
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`;
}

// "12:41" today, "yesterday", "3d ago".
function whenText(ms, now) {
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const n = new Date(now);
  const days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  return days <= 0 ? hhmm(d) : days === 1 ? "yesterday" : `${days}d ago`;
}

const spacesSig = (list) => (list ?? []).map((s) => `${s.id}|${s.named === false && s.folder ? "" : s.name}|${s.named ?? ""}|${s.folder}|${s.machine ?? ""}`).join(";");
const clampPct = (x) => Math.max(0, Math.min(100, Number(x) || 0));
const windowName = (w) => (w.key.includes(":budget:") ? w.label : String(w.label).toLowerCase());
const card = (t) => v_flex().p(12).gap(8).rounded(10).border_1().border_color(t.border).bg(t.surface ?? t.raised);
const cardTitle = (t, title, sub) => h_flex().gap(6).items_center()
  .child(div().font_semibold().child(title))
  .when(Boolean(sub), (el) => el.child(div().text_size(11).text_color(t.dim).child(sub)));

export default class Usage extends View {
  init(_props, cx) {
    this.period = "7d";
    this.group = "space";
    this.provider = "all";
    this.slots = {}; // per machine ("" = this computer): ledger, scan and agy state, names, home
    this.seen = onOf(shared("space-folders.machine")) ?? "";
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
    const on = onOf(shared("space-folders.machine"));
    const slot = slotOf(this.slots, on);
    if ((on ?? "") !== this.seen) { this.seen = on ?? ""; this.refresh(cx, false, slot, on); } // a machine switch refreshes once
    else if (Date.now() - slot.scanAt >= EVERY_MS) this.refresh(cx, false, slot, on);
    else if (appeared) cx.notify();
  }

  // Refresh (force) rescans at once; agy still runs at most every 10 minutes (it costs a few seconds and a request).
  // slot and on are captured by the caller: every result lands in the slot of the machine it was started for.
  refresh(cx, force, slot, on) {
    slot.scanAt = Date.now(); // also when it fails: a failing scan is retried after 10 minutes, not every tick
    cx.spawn(async (cx) => { await this.scan(slot, on, force); cx.notify(); });
    if (Date.now() - slot.agyAt >= EVERY_MS) {
      slot.agyAt = Date.now();
      cx.spawn(async (cx) => { await this.loadAgy(slot, on); cx.notify(); });
    }
    cx.spawn(async (cx) => { await this.loadNames(slot, on); cx.notify(); });
    cx.notify();
  }

  async scan(slot, on, force) {
    if (slot.scanning) { if (force) slot.rescan = true; return; } // a Refresh during a scan runs again when it ends
    slot.scanning = true;
    try {
      // 60 s, not 600: the 10-minute tick must not get back a ledger stamped a moment under 10 minutes ago.
      // A ledger that young (another copy of the scanner, e.g. dg-skills) is reused as is.
      let res;
      if (!on) {
        const args = ["-I", `${appHome()}/mods/dg-usage/usage-scan.py`, "--max-age", force ? "0" : "60"];
        res = await exec("python3", args, { timeout: SCAN_TIMEOUT_MS });
      } else {
        // Staged once per machine under ~/.cache/herdr-mods and run there; its cache stays in that machine's home.
        const run = await pythonRunner(exec, readTextFile, on, `${appHome()}/mods/dg-usage/usage-scan.py`, (this.helpers ??= {}));
        res = await run(["--max-age", force ? "0" : "60"], { timeout: SCAN_TIMEOUT_MS });
      }
      if (res.code !== 0) throw new Error((res.stderr ?? "").trim().split("\n").pop() || `exit ${res.code}`);
      slot.ledger = JSON.parse(res.stdout);
      slot.scanError = null;
    } catch (e) {
      slot.scanError = String(e?.message ?? e);
    } finally {
      slot.scanning = false;
    }
    if (slot.rescan) { slot.rescan = false; await this.scan(slot, on, true); }
  }

  // The page keeps its own agy loader (dg-usage works without dg-status-bar) and never reads shared("usage.data").agy.
  async loadAgy(slot, on) {
    if (slot.agyBusy) return;
    slot.agyBusy = true;
    try {
      const res = await agyOn(exec, on, ["usage", "--json"], { timeout: AGY_TIMEOUT_MS });
      if (res.code === 127) { slot.agy = { ...slot.agy, missing: true, error: null }; return; }
      const rows = res.code === 0 ? parseAgyUsage(res.stdout) : null;
      if (rows) slot.agy = { rows, okAt: Date.now(), error: null, missing: false };
      else slot.agy = { ...slot.agy, error: res.code === 0 ? "unreadable answer" : `agy exited ${res.code}` };
    } catch (e) {
      const msg = String(e?.message ?? e);
      if (/not found|ENOENT|no such file/i.test(msg)) slot.agy = { ...slot.agy, missing: true, error: null };
      else slot.agy = { ...slot.agy, error: /timed? ?out/i.test(msg) ? "timed out" : msg };
    } finally {
      slot.agyBusy = false;
    }
  }

  // Live Claude sessions are named after their terminal's title: terminal -> foreground pid -> ~/.claude/sessions/<pid>.json,
  // read on the session's machine. On a remote, its home is read first (spaces with an empty folder start there).
  async loadNames(slot, on) {
    if (on && slot.home == null) {
      try {
        const r = await sh(exec, on, 'printf %s "$HOME"');
        if (r.code === 0) slot.home = String(r.stdout ?? "").trim() || null;
      } catch {
        // stays null: a folder-less remote space matches nothing until a later refresh reads the home
      }
    }
    const names = {};
    const live = agentsOn(agents(), on).filter((a) => a.program?.key === "claude" || /claude/i.test(a.app ?? "")).slice(0, 24);
    for (const a of live) {
      try {
        const g = await hc(["get", a.address, "--json"]);
        if (g.code !== 0) continue;
        const pid = JSON.parse(g.stdout)?.foreground?.pid;
        if (!pid) continue;
        const text = on ? await readOn(exec, on, `.claude/sessions/${pid}.json`) : await readTextFile(`${home()}/.claude/sessions/${pid}.json`);
        const sid = text ? JSON.parse(text)?.sessionId : null;
        if (sid) names[sid] = a.pane_name || a.title || sid.slice(0, 8);
      } catch {
        // a terminal that went away or has no session file keeps the id-based name
      }
    }
    slot.names = names;
  }

  // The limit sections' data. Space splits and curves walk every hour bucket of the ledger, so the result is kept until
  // the machine, its ledger, agy, home, spaces, the status bar's data, the Provider filter or the minute changes (render also runs
  // on clicks). The status bar's data counts only when it was read on the same machine.
  limitModel(now, ctx, slot, on, sig) {
    const raw = shared("usage.data");
    const ud = usageFor(raw ?? {}, on);
    const dropped = Boolean(raw) && ud !== raw;
    const critical = (shared("usage.settings") ?? {}).critical ?? 90;
    const key = [on ?? "", slot.ledger, slot.agy, slot.agyBusy, ctx.home, sig, ud.updatedAt ?? 0, this.provider, critical, Math.floor(now / 60000)];
    if (this.lmKey?.every((k, i) => k === key[i])) return this.lm;
    this.lmKey = key;
    this.lm = this.computeLimits(ud, critical, now, ctx, slot, dropped ? machineLabel(on) : null);
    return this.lm;
  }

  // The period-cut ledger and the table's grouped rows walk every session (~2300 here), and render also runs on every click,
  // so they are kept until the ledger, Period, Provider, Group, the spaces or the day changes.
  pageModel(now, ctx, slot, on, sig) {
    const nowDate = new Date(now);
    const key = [slot.ledger, this.period, this.provider, this.group, slot.names, ctx.home, ctx.machine, sig, on ?? "", dayKey(nowDate)];
    if (this.pmKey?.every((k, i) => k === key[i])) return this.pm;
    const view = filterProvider(filterPeriod(slot.ledger, this.period, nowDate), this.provider);
    const modelRows = groupBy(view, "model");
    const shareSlice = (mode) => {
      const byCost = mode === "cost";
      const models = modelRows
        .map((r) => ({ ...r, weight: byCost ? r.cost ?? 0 : tokenCount(r) }))
        .filter((r) => r.weight > 0)
        .sort((a, b) => b.weight - a.weight || String(a.label).localeCompare(String(b.label)));
      return {
        prov: shareByProvider(view, mode),
        models,
        total: models.reduce((a, r) => a + r.weight, 0),
      };
    };
    this.pmKey = key;
    this.pm = {
      view,
      rows: groupBy(view, this.group, ctx),
      unpriced: unpricedModels(view),
      days: dailyByProvider(slot.ledger, nowDate, 30, this.provider),
      tot: totals(view),
      share: { tokens: shareSlice("tokens"), cost: shareSlice("cost") },
    };
    return this.pm;
  }

  // unread: the label of the machine the status bar has not read yet (its data was for another machine), else null.
  computeLimits(ud, critical, now, ctx, slot, unread) {
    const ledger = slot.ledger;
    const cl = ud.claude;
    const agy = slot.agy;
    const agyOk = (agy.rows ?? []).some((r) => !r.disabled);
    const limits = {
      claude: { ok: Boolean(cl?.fiveHour || cl?.sevenDay), why: cl?.error ? `status bar: ${cl.error}` : unread ? `the status bar has not read ${unread} yet` : undefined },
      codex: { ok: Boolean(ledger?.limits?.codex?.windows?.length) },
      antigravity: { ok: agyOk, why: agy.missing ? "agy is not installed" : agy.error ? `agy: ${agy.error}` : slot.agyBusy ? "reading agy usage…" : "agy usage has not answered yet" },
      opencode: { ok: opencodeHasLimits(ud.opencode) },
    };
    const cov = ledger ? coverage(ledger, limits) : null;
    const show = (a) => this.provider === "all" || this.provider === a;
    const wins = limitWindows({ claude: cl, codex: ledger?.limits?.codex, opencode: ud.opencode, agyRows: agy.rows }, now);
    const rank = (a) => { const i = PROVIDER_ORDER.indexOf(a); return i < 0 ? 99 : i; };
    const rows = pickWindows(wins, now, critical).filter((r) => show(r.agent)).sort((a, b) => rank(a.agent) - rank(b.agent)).map((r) => {
      const models = r.agent === "antigravity" ? agyModels(r.w.group) : undefined;
      const sh = shares(ledger, { provider: r.agent, from: r.w.start, to: Math.min(now, r.w.end), models }, ctx);
      const cols = cumulative(ledger, r.w, ctx, now);
      return { ...r, v: verdict(r.p, critical), sh, cols, pts: areaPoints(cols, r.w, now), dayCols: () => cumulative(ledger, r.w, ctx, now, dayCount(r.w)), burn: burningNow(ledger, r.agent, now, ctx, 1, models) };
    });
    // One color per space across the page: spaces ranked by their summed share in the drawn windows.
    const weight = new Map();
    for (const r of rows) for (const s of r.sh) weight.set(s.space, (weight.get(s.space) ?? 0) + s.share);
    const ranked = [...weight].sort((a, b) => b[1] - a[1]).map(([n]) => n);

    const heads = []; // tone: a verdict, "month" (OpenCode month spend) or "na"
    const ok = (a) => ledger?.providers?.[a]?.status === "ok";
    const agentsShown = [...PROVIDER_ORDER, ...Object.keys(ledger?.providers ?? {}).filter((p) => !PROVIDER_ORDER.includes(p))];
    for (const a of agentsShown) {
      if (!show(a)) continue;
      const r = rows.find((x) => x.agent === a);
      if (r) {
        const groups = a === "antigravity" ? wins.filter((x) => x.agent === a && x.window === r.w.window).map((x) => ({ group: x.group, pct: x.pct })) : undefined;
        heads.push({ agent: a, tone: r.v, ...headline(a, r.w, r.p, { now, critical, groups: groups?.length ? groups : undefined }) });
      } else if (!ok(a)) {
        continue;
      } else if (a === "opencode") {
        heads.push({ agent: a, tone: "month", ...headline(a, null, null, { now, month: monthSpend(ledger, a, now, ctx) }) });
      } else {
        const why = cov?.rows.find((x) => x.provider === a)?.cells.limits.why;
        heads.push({ agent: a, tone: "na", ...headline(a, null, null, { now, reason: why }) });
      }
    }
    return { now, rows, heads, cov, ranked, codexPlan: ledger?.limits?.codex?.plan ?? null };
  }

  stabilizeSpaces() {
    const raw = spaces();
    const sig = spacesSig(raw);
    if (sig !== this.spacesSig) { this.spacesSig = sig; this.stableSpaces = raw; }
    return { spaces: this.stableSpaces, sig };
  }

  render(_cx) {
    const t = theme();
    const now = Date.now();
    const on = onOf(shared("space-folders.machine"));
    const slot = slotOf(this.slots, on);
    const { spaces: spaceList, sig } = this.stabilizeSpaces();
    const ctx = { spaces: spaceList, home: on ? (slot.home ?? "") : home(), machine: on ?? "", names: slot.names };
    const { view, rows, unpriced, days, tot, share } = this.pageModel(now, ctx, slot, on, sig);
    const m = this.limitModel(now, ctx, slot, on, sig);
    const lm = { ...m, colorOf: spaceColors(t, m.ranked) };
    return v_flex().id("usage-scroll").size_full().overflow_y_scroll().bg(t.background).text_color(t.foreground).text_size(13)
      .child(v_flex().p(16).gap(14).max_w(1100)
        .child(this.toolbar(t, slot, on))
        .when(Boolean(slot.scanError), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(`Scan failed on ${machineLabel(on)}: ${slot.scanError}`)))
        .when(lm.heads.length > 0, (el) => el.child(this.headlines(t, lm.heads)))
        .when(lm.rows.length > 0, (el) => el.child(this.timelines(t, lm)))
        .when(lm.rows.length > 0, (el) => el.child(this.curves(t, lm)))
        .child(h_flex().gap(10).items_start()
          .child(this.dailyCard(t, days, "tokens").w("50%").flex_none())
          .child(this.dailyCard(t, days, "cost").flex_1().min_w(0)))
        .child(this.periodBar(t))
        .child(this.totalsRow(t, tot))
        .when(unpriced.length > 0, (el) => el.child(this.unpricedNote(t, unpriced)))
        .child(h_flex().gap(10).items_start()
          .child(this.shareCard(t, share.tokens, slot, "tokens").w("50%").flex_none())
          .child(this.shareCard(t, share.cost, slot, "cost").flex_1().min_w(0)))
        .child(v_flex().gap(6).child(this.groupBar(t)).child(this.table(t, view, rows, now, ctx, slot)))
        .when(Boolean(lm.cov), (el) => el.child(this.coverageCard(t, lm.cov)))
        .when(Boolean(slot.ledger?.source), (el) => el.child(this.sourceLine(t, slot.ledger, ctx))));
  }

  sourceLine(t, ledger, ctx) {
    const { projects, files, scanner } = ledger.source;
    const h = ctx.home;
    const path = h && projects.startsWith(h) ? `~${projects.slice(h.length)}` : projects;
    const at = new Date(ledger.generatedAt);
    const time = Number.isNaN(at.getTime()) ? "?" : hhmm(at);
    return div().text_size(11).text_color(t.dim).child(`Read ${path} · ${files} files · scanned ${time} · scanner ${scanner}`);
  }

  toolbar(t, slot, on) {
    const providers = ["all", ...Object.entries(slot.ledger?.providers ?? { claude: { status: "ok" } }).filter(([, v]) => v.status === "ok").map(([k]) => k)]; // only agents with readable data
    const status = slot.scanning ? "Scanning…" : `Scanned ${ago(slot.scanAt && slot.ledger ? slot.scanAt : 0)}`;
    return h_flex().gap(10).items_center().flex_wrap()
      .child(div().text_size(16).font_semibold().mr(6).child("Usage"))
      .child(label(t, "Provider"))
      .child(segmented(t, "provider", providers.map((p) => ({ value: p, label: p === "all" ? "All" : providerLabel(p), dot: PROVIDER_COLORS[p] })), this.provider, (v, c) => { this.provider = v; c.notify(); }))
      .child(div().flex_1())
      .child(div().text_size(11).text_color(t.dim).child(`on ${machineLabel(on)}`))
      .child(div().text_size(11).text_color(t.dim).child(status))
      .child(div().id("usage-refresh").px(8).py(3).rounded(6).border_1().border_color(t.border).text_size(11.5).text_color(t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, c) => { const m = onOf(shared("space-folders.machine")); this.refresh(c, true, slotOf(this.slots, m), m); }) // the machine at click time
        .child("Refresh"));
  }

  periodBar(t) {
    return h_flex().gap(8).items_center().pt(6).border_t(1).border_color(t.border)
      .child(label(t, "Period"))
      .child(segmented(t, "period", PERIODS, this.period, (v, c) => { this.period = v; c.notify(); }));
  }

  groupBar(t) {
    return h_flex().gap(8).items_center()
      .child(label(t, "Group by"))
      .child(segmented(t, "group", GROUPS, this.group, (v, c) => { this.group = v; c.notify(); }));
  }

  // One verdict line per agent with data, the number in the verdict color.
  headlines(t, heads) {
    return grid4(heads.map((h) => {
      const color = h.tone === "month" ? PROVIDER_COLORS.opencode : h.tone === "na" ? t.dim : verdictColor(t, h.tone);
      const m = HIGHLIGHT.exec(h.text);
      const line = h_flex().flex_wrap().text_size(14).font_semibold();
      if (m) {
        const before = h.text.slice(0, m.index).replace(/ $/, "\u00a0");
        const after = h.text.slice(m.index + m[0].length).replace(/^ /, "\u00a0");
        line.when(Boolean(before), (e) => e.child(div().child(before))).child(div().text_color(color).child(m[0])).when(Boolean(after), (e) => e.child(div().child(after)));
      } else line.child(div().child(h.text));
      return v_flex().gap(2).border_l(2).border_color(color).pl(10).py(2)
        .child(line)
        .when(Boolean(h.sub), (e) => e.child(div().text_size(11).text_color(t.muted).child(h.sub)));
    }));
  }

  // One row per agent: its window, used share by space, the projection box and a tick at now.
  timelines(t, lm) {
    const now = lm.now;
    const box = card(t).gap(14);
    lm.rows.forEach(({ agent, w, p, v, sh }) => {
      const pct = clampPct(w.pct);
      const projected = v === "dry" || v === "tight" || v === "ok" ? Math.min(p.projected, 100) : null;
      const plan = agent === "codex" ? lm.codexPlan : agent === "antigravity" ? w.group : null;
      const segs = sh.map((s) => {
        const width = s.share * pct;
        return { pct: width, color: lm.colorOf(s.space), text: (width / 100) * TRACK_W >= 40 ? `${s.space} ${Math.round(width)}` : "" };
      });
      box.child(v_flex().id(`tl-${agent}`).gap(4)
        .child(h_flex().gap(8).items_center().text_size(12)
          .child(square(PROVIDER_COLORS[agent] ?? t.muted))
          .child(div().font_semibold().child(`${providerLabel(agent)} ${windowName(w)}`))
          .when(Boolean(plan), (e) => e.child(div().text_size(11).text_color(t.dim).child(String(plan))))
          .child(div().flex_1())
          .child(h_flex().gap(10).items_center().text_size(11).text_color(t.muted)
            .child(div().child(VERDICT_WORD[v] ?? v))
            .child(div().text_size(14).font_semibold().text_color(t.foreground).child(`${Math.round(w.pct)}%`))
            .when(projected != null, (e) => e.child(div().text_color(t.dim).child(`· ends at ${Math.round(projected)}%`)))
            .child(div().text_color(t.dim).child(`· resets ${dayTime(w.end)}`))))
        .child(track(t, segs, projected != null ? { from: pct, to: projected, color: verdictColor(t, v) } : null, (now - w.start) / (w.end - w.start)))
        .child(axis(t, windowTicks(w, now))));
    });
    return box;
  }

  // One cumulative curve per agent for the same window, then the spaces burning in the last hour.
  curves(t, lm) {
    return grid4(lm.rows.map(({ agent, w, v, p, pts, dayCols, burn }) => {
      return v_flex().id(`cv-${agent}`).gap(6).p(10).rounded(10).border_1().border_color(t.border).bg(t.surface ?? t.raised)
        .child(h_flex().gap(6).items_center().text_size(12)
          .child(square(PROVIDER_COLORS[agent] ?? t.muted, 8))
          .child(div().font_semibold().truncate().child(`${providerLabel(agent)} ${windowName(w)}`))
          .child(div().flex_1())
          .child(div().text_size(10.5).text_color(t.dim).child("by space")))
        .child(h_flex().gap(4).items_start()
          .child(yAxis(t, [{ text: "100%", frac: 1 }, { text: "50%", frac: 0.5 }]))
          .child(div().flex_1().min_w(0).child(area(t, { pts, dayCols, w, now: lm.now, projected: p.projected, tone: verdictColor(t, v), colorOf: lm.colorOf }))))
        .child(h_flex().gap(4)
          .child(div().flex_none().w(30))
          .child(div().flex_1().min_w(0).child(axis(t, windowTicks(w, lm.now), 9))))
        .child(v_flex().gap(3).text_size(11).text_color(t.muted)
          .child(h_flex().gap(6).items_baseline()
            .child(div().child("Burning now"))
            .child(div().text_size(10.5).text_color(t.dim).child("last hour")))
          .when(!burn.length, (e) => e.child(div().text_color(t.dim).child("quiet")))
          .children(burn.slice(0, 3).map((b) => h_flex().gap(4).items_center().child(dot(lm.colorOf(b.space))).child(b.space))));
    }));
  }

  totalsRow(t, s) {
    const by = (s.reasoningBy ?? []).filter((l) => this.provider === "all" || l === providerLabel(this.provider)); // providers stay in a filtered ledger
    const period = PERIODS.find((p) => p.value === this.period)?.label ?? this.period;
    const cell = (name, value, small, smallColor) => v_flex().flex_1().min_w(0).p(10).gap(2).rounded(8).border_1().border_color(t.border)
      .child(div().text_size(11).text_color(t.dim).child(name))
      .child(div().text_size(15).font_semibold().child(value))
      .when(Boolean(small), (el) => el.child(div().text_size(10.5).text_color(smallColor ?? t.dim).truncate().child(small)));
    return h_flex().gap(8).items_start()
      .child(cell("input", fmtTokens(s.in)))
      .child(cell("output", fmtTokens(s.out)))
      .child(cell("reasoning", fmtTokens(s.reasoning ?? 0), by.length ? by.join(", ") : "not reported", by.length ? t.ansi2 : t.dim))
      .child(cell("cache read", fmtTokens(s.cacheRead)))
      .child(cell("cache write", fmtTokens(s.cacheWrite)))
      .child(cell(`est. cost · ${period}`, fmtCost(s.cost), s.partial ? "some models unpriced" : null));
  }

  // The last 30 days (the provider filter applied), stacked by provider. mode "tokens" counts every agent;
  // mode "cost" keeps only priced models, so an unpriced agent never disappears from the token chart.
  dailyCard(t, days, mode) {
    const byCost = mode === "cost";
    const val = (part) => (part ? (byCost ? part.cost ?? 0 : part.tokens) : 0);
    const fmt = (x) => (byCost ? fmtCost(x) : `${fmtTokens(x)} tok`);
    const fmtAxis = (x) => (x === 0 ? "0" : byCost ? `$${Number.isInteger(x) ? x : x.toFixed(2)}` : fmtTokens(x));
    const seen = new Set(days.flatMap((d) => Object.keys(d.parts).filter((p) => val(d.parts[p]) > 0)));
    const order = [...PROVIDER_ORDER, ...[...seen].filter((p) => !PROVIDER_ORDER.includes(p))].filter((p) => seen.has(p));
    const max = niceMax(Math.max(0, ...days.map((d) => order.reduce((a, p) => a + val(d.parts[p]), 0))));
    const cols = days.map((d, i) => {
      const parts = order.filter((p) => val(d.parts[p]) > 0);
      const total = parts.reduce((a, p) => a + val(d.parts[p]), 0);
      return {
        id: `day-${mode}-${i}`,
        segs: parts.map((p) => ({ color: PROVIDER_COLORS[p] ?? t.muted, frac: val(d.parts[p]) / max })),
        tip: [`${d.date}: ${fmt(total)}`, ...parts.map((p) => `${providerLabel(p)} ${fmt(val(d.parts[p]))}`)].join(" · "),
      };
    });
    const title = byCost ? "Cost per day" : "Tokens per day";
    const sub = byCost ? "last 30 days · priced models only" : "last 30 days · all agents · in + out + cache write";
    return card(t)
      .child(cardTitle(t, title, sub))
      .when(order.length === 0, (el) => el.child(note(t, byCost ? "No priced usage in this period." : "No usage in this period.")))
      .when(order.length > 0, (el) => el
        .child(h_flex().gap(6).items_start()
          .child(yAxis(t, [{ text: fmtAxis(max), frac: 1 }, { text: fmtAxis(max / 2), frac: 0.5 }, { text: "0", frac: 0 }], 96, 56, 10))
          .child(v_flex().flex_1().min_w(0).gap(2)
            .child(div().relative().w_full()
              .child(div().absolute().left(0).w_full().h(1).top(0).bg(t.border))
              .child(div().absolute().left(0).w_full().h(1).top(48).bg(t.border))
              .child(columns(t, cols)))
            .child(axis(t, days.map((d, i) => ({ text: String(d.date).slice(5), frac: i / days.length, now: false })).filter((k, i) => i % 5 === 0 || i === days.length - 1)))))
        .child(legend(t, order.map((p) => ({ color: PROVIDER_COLORS[p] ?? t.muted, label: providerLabel(p) })))));
  }

  // The period split by provider, then the top 6 models, in one mode: "tokens" (all agents) or "cost" (priced only).
  shareCard(t, data, slot, mode) {
    const period = PERIODS.find((p) => p.value === this.period)?.label ?? this.period;
    const byCost = mode === "cost";
    const { prov, models, total } = data;
    const box = card(t)
      .child(cardTitle(t, byCost ? "Cost share" : "Token share", byCost ? `${period} · priced models only` : period))
      .child(shareBar(t, prov.map((r) => ({ color: PROVIDER_COLORS[r.provider] ?? t.muted, share: r.share }))));
    if (!models.length) return box.child(note(t, slot.ledger ? (byCost ? "No priced usage in this period." : "No usage in this period.") : "No data yet."));
    return box.children(models.slice(0, 6).map((r, i) => h_flex().id(`share-${mode}-${i}`).gap(8).items_center().text_size(12)
      .child(square(PROVIDER_COLORS[r.provider] ?? t.muted, 8, 2))
      .child(div().flex_1().min_w(0).truncate().child(r.label))
      .child(div().w(70).flex_none().text_right().text_color(t.muted).child(byCost ? fmtCost(r.weight) : fmtTokens(r.weight)))
      .child(div().w(44).flex_none().text_right().text_color(t.muted).child(total > 0 ? `${Math.round((100 * r.weight) / total)}%` : "–"))));
  }

  // One warning above the charts: cost charts can only price what the price table knows.
  unpricedNote(t, list) {
    const shown = list.slice(0, 4).map((r) => `${providerLabel(r.provider)} ${r.model} (${fmtTokens(r.tokens)} tok)`);
    const more = list.length > 4 ? ` +${list.length - 4} more` : "";
    return div().text_size(11).line_height("16px").text_color(t.ansi1)
      .child(`! ${list.length} unpriced model${list.length === 1 ? "" : "s"}: ${shown.join(", ")}${more} — tokens are counted; cost is unknown.`);
  }

  table(t, view, all, now, ctx, slot) {
    const skills = this.group === "skill";
    const rows = all.slice(0, ROW_CAP); // every row is ~10 elements; an unbounded sessions table outlives the render budget ("interrupted")
    const na = []; // agents without data are listed in the Coverage card, not as empty table rows
    const provCell = (p) => h_flex().gap(6).items_center().child(square(PROVIDER_COLORS[p] ?? t.muted, 8, 3)).child(providerLabel(p));
    const rowProvCell = (r) => r.providers?.length > 1
      ? h_flex().gap(4).items_center().children(r.providers.map((p) => square(PROVIDER_COLORS[p] ?? t.muted, 8, 3))).child(div().text_color(t.muted).child("Mixed"))
      : provCell(r.provider ?? r.providers?.[0]);
    const out = v_flex().rounded(10).border_1().border_color(t.border).overflow_hidden();
    if (skills) {
      const line = (id, cells, { head = false } = {}) => h_flex().id(id).h(28).px(8).gap(8).items_center().border_b(1).border_color(t.border)
        .text_size(head ? 11 : 12.5).text_color(head ? t.dim : t.foreground)
        .child(div().w(104).flex_none().truncate().child(cells[0]))
        .child(div().flex_1().min_w(0).truncate().child(cells[1]))
        .children(cells.slice(2).map((c) => div().w(96).flex_none().text_right().child(c)));
      out.child(line("usage-head", ["Provider", "Skill", "Loads", "~Tokens", "Est. cost"], { head: true }));
      rows.forEach((r, i) => out.child(line(`row-${i}`, [provCell(r.provider), r.label, String(r.loads), fmtTokens(r.tokensEst), fmtCost(r.cost)])));
    } else {
      const line = (id, cells, { head = false } = {}) => h_flex().id(id).h(head ? 26 : 30).px(10).gap(8).items_center().border_b(1).border_color(t.border)
        .text_size(head ? 11 : 12.5).text_color(head ? t.dim : t.foreground)
        .child(div().w(104).flex_none().child(cells[0]))
        .child(h_flex().flex_1().min_w(0).items_center().overflow_hidden().child(cells[1]))
        .child(div().w(120).flex_none().truncate().text_size(head ? 11 : 11.5).text_color(head ? t.dim : t.muted).child(cells[2]))
        .children(cells.slice(3).map((c) => div().w(80).flex_none().text_right().child(c)));
      const nameCell = (r) => {
        if (this.group !== "session") return div().truncate().child(r.label);
        const s = view.sessions?.[r.key];
        const last = Date.parse(r.last ?? "");
        const space = spaceOfCwd(s?.cwd, ctx.spaces, ctx.home, ctx.machine)?.name ?? "Other";
        const live = Number.isFinite(last) && now - last <= LIVE_MS;
        return h_flex().min_w(0).gap(6).items_center()
          .child(div().flex_shrink_1().min_w(0).truncate().child(r.label))
          .when(live, (e) => e.child(div().flex_none().px(5).rounded(8).border_1().border_color(t.ansi2).text_size(10.5).text_color(t.ansi2).child("live")))
          .child(div().flex_none().text_size(11.5).text_color(t.dim).child([space, whenText(last, now)].filter(Boolean).join(" · ")));
      };
      out.child(line("usage-head", ["Provider", "Name", "Model", "Input", "Output", "Cache", "Est. cost"], { head: true }));
      rows.forEach((r, i) => out.child(line(`row-${i}`, [
        rowProvCell(r),
        nameCell(r),
        this.group === "session" ? r.model ?? "" : "",
        fmtTokens(r.in),
        fmtTokens(r.out),
        fmtTokens(r.cacheRead + r.cacheWrite),
        r.partial && r.cost != null ? `${fmtCost(r.cost)}+` : fmtCost(r.cost),
      ])));
    }
    if (all.length > rows.length) out.child(div().id("usage-more").p(10).text_size(11.5).text_color(t.dim).child(`+ ${all.length - rows.length} more rows hidden, shown by cost or recency: pick a shorter Period to see them`));
    if (!rows.length && !na.length) out.child(div().p(10).text_size(12).text_color(t.dim).child(slot.ledger ? "No usage in this period." : slot.scanning ? "Reading the logs…" : "No data yet."));
    na.forEach((p) => out.child(h_flex().id(`na-${p.provider}`).h(28).px(8).gap(8).items_center().border_b(1).border_color(t.border).text_size(12.5)
      .child(div().w(104).flex_none().child(provCell(p.provider)))
      .child(div().flex_1().text_color(t.dim).child(`n/a (${p.reason})`))));
    return out;
  }

  coverageCard(t, cov) {
    return card(t)
      .child(cardTitle(t, "Coverage", "what each agent lets us read on this machine"))
      .child(coverageGrid(t, cov))
      .children(cov.notes.map((n) => note(t, n)))
      .child(div().text_size(11).text_color(t.dim).child("Anything a reader cannot see shows here with the reason, never as a silent zero."));
  }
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
        .when(Boolean(o.dot), (el) => el.child(dot(o.dot).mr(5)))
        .child(o.label);
    }));
}
