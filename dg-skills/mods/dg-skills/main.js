// Skills: inventory of the skills, MCP servers and plugins configured for the active space, tagged project / global / plugin,
// plus a Maintenance section for the global skills (state, pin, archive, restore, weekly check, doctor).
// The mod itself never edits files: it lists and reads (see scan.js), and every change runs `skill_usage.py`, `herdr-tasks`
// or, for the plugin Enable/Disable button, the official `claude plugin enable|disable --scope ...` (see toggles.js).
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Input, InputState, ScrollHandle } from "gpui-base";
import { spaces, panes, focused, exec, theme, run, shared, setShared, home, appHome, readTextFile, checking } from "herdr";
import { TOOLS, SCAN_SCRIPT, buildSpecs, flattenSpecs, parseRecords, pluginSpecs, buildInventory, parseMcpList, sortRows, SCOPE_CHIPS, scopeMatches } from "./scan.js";
import { annotate, toggleClick, toggleExpired, pluginToggleArgs, toggleSuccessText, parseToggleResult, TOGGLE_DISARM_MS, MCP_HINT, MCP_COPY, PROJECT_SCOPE_HINT, SCOPE_LABEL } from "./toggles.js";
import { sh, tasksOn } from "./machine-io.js";
import { parseReport, parseDoctor, parsePrune, parseLog, matchSkill, badge, actions, archiveClick, passesFilter, maintenanceView, consolidateOutcome } from "./usage.js";

function location() {
  const space = spaces().find((s) => s.active), live = focused();
  // With no terminal in the shown space, focused() can still report the previous space's pane: ignore it.
  const f = live && space && live.space !== space.id ? null : live;
  const allPanes = panes();
  const pane = f?.pane ? allPanes.find((p) => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  const spaceTabIds = new Set((space?.tabs ?? []).map((t) => t.id));
  const fallbackCwd = allPanes.find((p) => spaceTabIds.has(p.tab) && p.cwd)?.cwd;
  return { cwd: pane?.cwd || f?.cwd || fallbackCwd || space?.folder, on, space: space?.id };
}
const key = () => JSON.stringify(location());

async function scan(cwd, on) {
  const exe = (specs) => exec("sh", ["-c", SCAN_SCRIPT, "loadout", ...flattenSpecs(specs)], { cwd: cwd || undefined, on });
  const base = await exe(buildSpecs(cwd));
  if (base.code !== 0 && !base.stdout) throw new Error(base.stderr || "scan failed");
  const records = parseRecords(base.stdout);
  const extra = pluginSpecs(records, cwd);
  const plugin = extra.length ? parseRecords((await exe(extra)).stdout) : [];
  const inv = annotate(buildInventory(records, cwd, plugin), records, cwd);
  return inv;
}

// Same behaviour as the Files tab: reuse a tab already showing the file, else the preview slot, else a new tab.
function openFileTab({ spaceId, path, root, on, name }) {
  if (!spaceId || !root || !path) return;
  const slots = { ...(shared("file-view.slots") ?? {}) };
  const allSpaces = spaces();
  const spaceTabIds = new Set((allSpaces.find((s) => s.id === spaceId)?.tabs ?? []).map((t) => t.id));
  const liveFileTabs = new Set(panes().filter((p) => p.mod === "dg-file-view").map((p) => p.tab));
  const now = Date.now();
  const live = (s) => s.spaceId === spaceId && s.tabId && spaceTabIds.has(s.tabId) && liveFileTabs.has(s.tabId);
  const normOn = on ?? null;
  const existing = Object.values(slots).find((s) => live(s) && s.root === root && s.path === path && s.kind === "file" && (s.on ?? null) === normOn);
  if (existing) return void run("tab.select", { id: existing.tabId });
  const previewSlot = Object.values(slots).find((s) => live(s) && s.preview);
  if (previewSlot) {
    Object.assign(previewSlot, { kind: "file", path, root, on: normOn, name, preview: true, updatedAt: now });
    setShared("file-view.slots", slots);
    run("tab.rename", { id: previewSlot.tabId, name });
    return void run("tab.select", { id: previewSlot.tabId });
  }
  const slotId = `fv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = { spaceId, tabId: null, kind: "file", path, root, on: normOn, name, preview: true, updatedAt: now };
  slots[slotId] = entry;
  setShared("file-view.slots", slots);
  run("tab.new", { name, space: spaceId, mod: "dg-file-view", props: { slotId, ...entry, beforeTabs: [...spaceTabIds] } });
}

const TABS = [
  { id: "skills", title: "Skills" },
  { id: "mcps", title: "MCPs" },
  { id: "plugins", title: "Plugins" },
];
const CONN_TTL = 5 * 60 * 1000;

// Same lookup as dg-tasks and dg-inbox: PATH first, then the link install.sh makes.
async function locateTasks() {
  try { if ((await exec("herdr-tasks", ["version"])).code === 0) return "herdr-tasks"; } catch {}
  return `${home()}/.local/bin/herdr-tasks`;
}

const tryJson = (t) => { try { return JSON.parse(t); } catch { return null; } };
const firstLine = (t) => String(t ?? "").trim().split("\n")[0];

// Same lookup as herdr-tasks: PATH first, then the link the Claude installer makes.
async function locateClaude() {
  try { if ((await exec("claude", ["--version"])).code === 0) return "claude"; } catch {}
  return `${home()}/.local/bin/claude`;
}

export default class Skills extends View {
  init(_props, cx) {
    this.inv = { tools: [], skills: [], mcps: [], plugins: [] };
    this.tab = "skills";
    this.conn = { list: [], at: 0, loading: false, error: null, showUnused: false, key: null };
    this.context = null;
    this.loading = false;
    this.error = null;
    this.scope = "all";
    this.tool = "all";
    this.expanded = new Set();
    this.copied = null;
    this.filter = "";
    this.input = InputState.new({ placeholder: "Filter skills and MCP servers…" });
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value().trim().toLowerCase();
      cx.notify();
    });
    // Maintenance (global skills only, on the active space's machine). `exists` stays null until the first check for the script.
    this.py = `${home()}/.claude/hooks/skill_usage.py`;
    this.maint = { exists: null, report: null, doctor: null, log: [], error: null, loading: false, again: false, busy: null, msg: null };
    this.maintOpen = false;
    this.stateFilter = "";
    this.confirming = null;
    this.archivedOpen = true;
    this.maintMachine = null;
    this.em = new WeakMap();
    this.scroll = ScrollHandle.new();
    this.scrollMaint = false;
    this.rescan = false;
    // Plugin Enable/Disable (on the active space's machine): `tog` is the armed confirm (toggles.js), `togBusy` the id being toggled, `togMsg` the last result.
    this.tog = null;
    this.togBusy = null;
    this.togMsg = null;
    // A click in the Inbox sets this key before this view may even exist: honour a request that is still fresh, ignore an old one.
    const req = shared("loadout.tab");
    this.tabSeq = req && typeof req.seq === "number" && Date.now() - req.seq > 15000 ? req.seq : null;
    this.refresh(cx, true, true);
    this.refreshMaint(cx);
    if (!checking()) this.syncTasks();
    cx.timer.every(30000, (cx) => { this.refresh(cx, true); this.refreshMaint(cx); });
  }

  // Keep the tasks this mod owns up to date, so a `git pull` takes effect on the next start. Idempotent, fail-open.
  async syncTasks() {
    try {
      const file = `${appHome()}/mods/dg-skills/tasks.json`;
      if ((await exec("test", ["-f", file])).code !== 0) return;
      this.bin = this.bin ?? (await locateTasks());
      await exec(this.bin, ["own", "dg-skills", file], { timeout: 20000 });
    } catch {}
  }

  // report + doctor + the log, read-only and never blocking. A request that arrives while one is running runs again after it.
  refreshMaint(cx) {
    const m = this.maint;
    if (m.loading) { m.again = true; return; }
    const on = location().on;
    if (on !== this.maintMachine) { m.report = null; m.doctor = null; m.log = []; m.error = null; m.exists = null; this.maintMachine = on; }
    m.loading = true;
    cx.spawn(async (cx) => {
      try {
        m.exists = (await (on ? sh(exec, on, '[ -f "$HOME/.claude/hooks/skill_usage.py" ]') : exec("test", ["-f", this.py])).catch(() => ({ code: 1 }))).code === 0;
        if (location().on !== on) return;
        if (!m.exists) { m.report = null; m.doctor = null; m.log = []; m.error = null; return; }
        const [rep, doc] = await Promise.all([
          this.pyOn(on, ["report", "--json", "--evals"], { timeout: 20000 }),
          this.pyOn(on, ["doctor", "--json"], { timeout: 20000 }).catch(() => null),
        ]);
        if (location().on !== on) return;
        const report = parseReport(rep.stdout);
        if (!report.ok) throw new Error(firstLine(rep.stderr) || firstLine(rep.stdout) || "report failed");
        const log = parseLog((await readTextFile(`${report.skillsDir}/.maintenance.log`, { on }).catch(() => "")) ?? "");
        if (location().on !== on) return;
        m.report = report;
        m.doctor = parseDoctor(doc?.stdout ?? "");
        m.log = log;
        m.error = null;
        this.em = new WeakMap();
      } catch (e) {
        m.error = firstLine(String(e?.message ?? e));
      } finally {
        m.loading = false;
        cx.notify();
        if (m.again) { m.again = false; this.refreshMaint(cx); }
      }
    });
  }

  flash(cx, text, bad = false) {
    const m = this.maint;
    m.msg = text;
    m.msgBad = bad;
    if (text) cx.timer.after(8000, (cx) => { if (m.msg === text) { m.msg = null; cx.notify(); } });
  }

  // One maintenance action at a time. `fn` resolves with the message to show (or null); the data is refreshed afterwards.
  act(cx, label, fn) {
    const m = this.maint;
    if (m.busy) return;
    m.busy = label;
    m.msg = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try { const r = await fn(cx); if (r && typeof r === "object") this.flash(cx, r.text, r.bad); else this.flash(cx, r); } catch (e) { this.flash(cx, firstLine(String(e?.message ?? e))); } finally { m.busy = null; cx.notify(); }
      this.refreshMaint(cx);
      if (this.loading) this.rescan = true; else this.refresh(cx, true);
    });
  }

  // skill_usage.py with --json: resolves { json, error }. Failures print {"error": ...} and exit 1.
  pyOn(on, args, opts) { return on ? sh(exec, on, 'exec "$HOME/.claude/hooks/skill_usage.py" "$@"', args, opts) : exec(this.py, args, opts); }

  async skillCmd(args) {
    const r = await this.pyOn(location().on, [...args, "--json"], { timeout: 60000 });
    const json = tryJson(r.stdout);
    const error = json?.error ?? (r.code !== 0 ? firstLine(r.stderr) || firstLine(r.stdout) || `exit ${r.code}` : null);
    return { json, error, stdout: r.stdout };
  }

  pinToggle(entry, cx) {
    const verb = actions(entry).pin.run;
    this.confirming = null;
    this.act(cx, `${verb} ${entry.name}`, async () => {
      const r = await this.skillCmd([verb, entry.name]);
      return r.error ? `${entry.name}: ${r.error}` : `${verb === "pin" ? "Pinned" : "Unpinned"} ${entry.name}.`;
    });
  }

  archive(entry, cx) {
    const r = archiveClick(entry, this.confirming);
    this.confirming = r.confirming;
    if (r.confirming) cx.timer.after(5000, (cx) => { if (this.confirming === r.confirming) { this.confirming = null; cx.notify(); } });
    if (r.run) {
      this.act(cx, `archive ${r.run}`, async () => {
        const res = await this.skillCmd(["prune", "--apply", r.run, "--reason", "dg-skills"]);
        if (res.error) return `${r.run}: ${res.error}`;
        const p = parsePrune(res.json);
        if (p.moved.length) return `Archived ${r.run}. Restore it from ARCHIVED.`;
        return p.skipped[0] ? `${p.skipped[0].name}: ${p.skipped[0].why}` : `${r.run}: nothing archived`;
      });
    }
    cx.notify();
  }

  restore(row, cx) {
    this.act(cx, `restore ${row.name}`, async () => {
      const r = await this.skillCmd(["restore", row.restoreId]);
      return r.error ? `${row.name}: ${r.error}` : `Restored ${row.name}.`;
    });
  }

  setAutoArchive(on, cx) {
    this.act(cx, "auto-archive", async () => {
      const r = await this.skillCmd(["config", "auto_archive", on ? "on" : "off"]);
      return r.error ? `auto-archive: ${r.error}` : `Auto-archive ${on ? "on" : "off"}.`;
    });
  }

  consolidate(cx) {
    this.act(cx, "consolidation", async (cx) => {
      const on = location().on;
      if (!on) this.bin = this.bin ?? (await locateTasks());
      const tasks = (args, opts) => on ? tasksOn(exec, on, args, opts) : exec(this.bin, args, opts);
      const since = Date.now();
      const r = await tasks(["run", "dg-skills.consolidate"], { timeout: 20000 });
      if (r.code !== 0) return `Could not start it: ${firstLine(r.stderr) || firstLine(r.stdout) || `exit ${r.code}`}`;
      // Exit 0 only means the run was started; ask the history what became of it.
      let out = consolidateOutcome([], since);
      for (let i = 0; i < 4; i++) {
        await cx.sleep(1500);
        const h = await tasks(["history", "--json", "--task", "dg-skills.consolidate", "--limit", "1"], { timeout: 10000 });
        out = consolidateOutcome(tryJson(h.stdout) ?? [], since);
        if (out.state === "failed" || out.state === "done") break;
      }
      return { text: out.message, bad: out.bad };
    });
  }

  // Arm / change scope / confirm / cancel the plugin toggle. The armed state disarms itself after TOGGLE_DISARM_MS.
  toggleEvent(ev, cx) {
    const r = toggleClick(this.tog, ev, Date.now());
    this.tog = r.state;
    if (r.state) cx.timer.after(TOGGLE_DISARM_MS + 50, (cx) => { if (toggleExpired(this.tog)) { this.tog = null; cx.notify(); } });
    if (r.run) this.runToggle(r.run, cx);
    cx.notify();
  }

  // One toggle at a time (not act(): that one is maintenance-only). Only spawns the official CLI; the mod writes nothing.
  runToggle({ id, enable, scope }, cx) {
    if (this.togBusy || !this.context?.cwd) return;
    const cwd = this.context.cwd;
    this.togBusy = id;
    this.togMsg = null;
    cx.notify();
    cx.spawn(async (cx) => {
      let msg;
      try {
        const on = location().on;
        const r = on
          ? await sh(exec, on, 'b=$(command -v claude 2>/dev/null) || b="$HOME/.local/bin/claude"; exec "$b" "$@"', pluginToggleArgs(id, enable, scope), { cwd, timeout: 60000 })
          : await exec((this.claudeBin = this.claudeBin ?? (await locateClaude())), pluginToggleArgs(id, enable, scope), { cwd, timeout: 60000 });
        const res = parseToggleResult(r.stdout, r.code, id, r.stderr);
        msg = res.ok ? { ok: true, text: toggleSuccessText(id, enable, scope) } : { ok: false, text: res.message };
      } catch (e) {
        msg = { ok: false, text: `${id}: ${firstLine(String(e?.message ?? e))}` };
      } finally {
        this.togBusy = null;
      }
      this.togMsg = msg;
      cx.timer.after(12000, (cx) => { if (this.togMsg === msg) { this.togMsg = null; cx.notify(); } });
      cx.notify();
      if (msg.ok) {
        this.conn.at = 0; // forces the connector refresh in refresh() below
        if (this.loading) this.rescan = true; else this.refresh(cx, true);
      }
    });
  }

  // The report entry of a scanned skill row (null for non-global rows or when maintenance is unavailable).
  entryOf(r) {
    if (r.kind !== "skill" || !this.maint.report?.ok) return null;
    if (!this.em.has(r)) this.em.set(r, matchSkill(r, this.maint.report, home()));
    return this.em.get(r);
  }

  get maintOn() { return this.maint.exists === true; }

  refresh(cx, force = false, manual = false) {
    const loc = location();
    const next = JSON.stringify(loc);
    if (!force && next === this.context?.key) return;
    if (this.loading) return;
    this.em = new WeakMap();
    this.context = { key: next, ...loc };
    if (!loc.cwd) { this.error = "No folder in active space"; this.inv = { tools: [], skills: [], mcps: [], plugins: [] }; cx.notify(); return; }
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        const inv = await scan(loc.cwd, loc.on);
        if (this.context?.key === next) { this.inv = inv; this.error = null; }
        this.fetchConnectors(cx, loc.on, manual);
      } catch (e) {
        this.error = String(e?.message ?? e);
      } finally {
        this.loading = false;
        cx.notify();
        if (this.rescan) { this.rescan = false; this.refresh(cx, true); }
      }
    });
  }

  // `claude mcp list` takes ~16 s: run it after the file scan, cached per machine, never blocking the tabs.
  fetchConnectors(cx, on, force) {
    const c = this.conn;
    const k = on ?? "";
    if (c.loading) return;
    if (!force && c.key === k && Date.now() - c.at < CONN_TTL) return;
    if (!this.inv.tools.some((t) => t.id === "claude")) { c.list = []; c.error = null; return; }
    c.loading = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("sh", ["-c", "command -v claude >/dev/null 2>&1 && timeout 45 claude mcp list 2>&1"], { on });
        const list = parseMcpList(r.stdout);
        if (!list.length && r.code !== 0) throw new Error((r.stdout || r.stderr || "claude mcp list failed").trim().split("\n").pop());
        c.list = list; c.error = null; c.at = Date.now(); c.key = k;
      } catch (e) {
        c.error = String(e?.message ?? e);
      } finally {
        c.loading = false;
        cx.notify();
      }
    });
  }

  visible(rows) {
    return rows.filter((r) => {
      if (this.stateFilter && r.kind === "skill" && this.maintOn && !passesFilter(this.entryOf(r), this.stateFilter)) return false;
      if (this.tool !== "all" && !r.tools.has(this.tool)) return false;
      if (!scopeMatches(r, this.scope)) return false;
      if (!this.filter) return true;
      return `${r.name} ${r.description ?? ""} ${r.target ?? ""} ${r.label ?? ""}`.toLowerCase().includes(this.filter);
    });
  }

  copy(text, id, cx) {
    cx.write_to_clipboard(text);
    this.copied = id;
    cx.notify();
    cx.timer.after(1200, (cx) => { if (this.copied === id) { this.copied = null; cx.notify(); } });
  }

  chip(t, id, label, active, onClick) {
    return div().id(id).h(22).px(8).flex().items_center().rounded(5).cursor_pointer().text_size(11.5)
      .bg(active ? t.selected : t.chrome).text_color(active ? t.foreground : t.muted)
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(onClick).child(label);
  }

  badge(t, scope, label) {
    const color = scope === "project" || scope === "local" ? t.ansi2 : scope === "plugin" ? (t.ansi5 ?? t.accent) : (t.ansi4 ?? t.accent);
    const text = scope === "plugin" ? `plugin${label ? `: ${label}` : ""}` : scope === "local" ? "project (local)" : label === "builtin" ? "builtin" : scope;
    return div().px(6).h(16).flex().items_center().flex_none().rounded(4).bg(`${color}26`).text_color(color).text_size(10.5).child(text);
  }

  disabledBadge(t) {
    return div().px(6).h(16).flex().items_center().flex_none().rounded(4).bg(`${t.ansi1}26`).text_color(t.ansi1).text_size(10.5).child("disabled");
  }

  stateColor(t, state) {
    return state === "active" ? t.ansi2 : state === "stale" ? (t.ansi3 ?? t.muted) : state === "archive" ? t.ansi1 : state === "pinned" ? (t.ansi4 ?? t.accent) : (t.ansi5 ?? t.accent);
  }

  stateBadge(t, b) {
    const color = this.stateColor(t, b.state);
    return div().px(6).h(16).flex().items_center().flex_none().rounded(4).bg(`${color}26`).text_color(color).text_size(10.5).child(b.text);
  }

  row(t, r, i, section) {
    const id = `${section}-${r.scope}-${r.label}-${r.name}-${i}`;
    const open = this.expanded.has(id);
    const toolNames = [...r.tools].map((x) => TOOLS.find((tt) => tt.id === x)?.title ?? x);
    const paths = r.kind === "skill" ? r.paths : r.sources.map((s) => s.path);
    const loc = this.context ?? {};
    const btn = (bid, label, onClick) =>
      div().id(`${id}-${bid}`).h(22).px(8).flex().items_center().rounded(5).cursor_pointer().text_size(11.5).bg(t.raised).text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(onClick).child(label);
    const skill = r.kind === "skill";
    const off = Boolean(r.pluginOff || r.off);
    const why = r.why || "plugin disabled";
    const entry = this.entryOf(r);
    const bd = entry ? badge(entry) : null;
    const sb = bd && bd.state !== "active" ? bd : null; // "active" is the default: no badge, the uses line stays
    const act = entry ? actions(entry, this.confirming) : null;
    const busy = Boolean(this.maint.busy);
    const toggle = (cx) => { open ? this.expanded.delete(id) : this.expanded.add(id); cx.notify(); };
    const openSkill = () => {
      const p = `${paths[0]}/SKILL.md`;
      const slash = p.lastIndexOf("/");
      openFileTab({ spaceId: loc.space, root: p.slice(0, slash) || "/", path: p.slice(slash + 1), on: loc.on, name: p.slice(slash + 1) });
    };
    // A skill opens its SKILL.md in the file viewer (Markdown preview); the small ⓘ shows its paths and Copy path.
    // An MCP server has no document to open, so a click expands its details.
    return v_flex().id(id).w_full().px(8).py(6).rounded(6).gap(3).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => (skill ? openSkill() : toggle(cx)))
      .child(
        h_flex().gap(6).items_center().min_w(0)
          .child(div().flex_1().min_w(0).truncate().font_medium().text_size(12.5).when(off, (el) => el.text_color(t.dim)).child(r.name))
          .child(
            // right-aligned cluster: tools text first, then the badges (scope, disabled, state) flush right, then info
            h_flex().gap(6).items_center().flex_none()
              .child(div().flex_none().text_size(10.5).text_color(t.dim).child(toolNames.join(" · ")))
              .child(this.badge(t, r.scope, r.label))
              .when(off, (el) => el.child(this.disabledBadge(t)))
              .when(Boolean(sb), (el) => el.child(this.stateBadge(t, sb)))
              .when(skill, (el) => el.child(div().id(`${id}-info`).flex_none().w(18).h(18).flex().items_center().justify_center().rounded(4).text_size(11).text_color(open ? t.foreground : t.dim)
                .hover((s) => s.bg(t.raised).text_color(t.foreground))
                .on_click((_e, cx) => { cx.stop_propagation(); toggle(cx); }).child("ⓘ"))),
          ),
      )
      .child(
        div().when(!open, (e) => e.truncate()).text_size(11.5).text_color(t.dim)
          .child(r.kind === "skill" ? r.description || "No description" : `${r.transport} · ${r.target}`),
      )
      .when(off, (el) => el.child(div().text_size(10.5).text_color(t.dim).child(why)))
      .when(Boolean(bd), (el) => el.child(div().text_size(10.5).text_color(t.dim).child(bd.tip)))
      .when(open, (el) =>
        el.child(
          v_flex().gap(4).pt(4)
            .when(r.kind === "mcp" && (r.envKeys.length > 0 || r.headerKeys.length > 0), (e) =>
              e.child(div().text_size(11).text_color(t.dim).child(
                `${r.envKeys.length ? `env: ${r.envKeys.join(", ")}` : ""}${r.envKeys.length && r.headerKeys.length ? " · " : ""}${r.headerKeys.length ? `headers: ${r.headerKeys.join(", ")}` : ""} (values hidden)`,
              )),
            )
            .children(paths.map((p) => div().text_size(11).text_color(t.muted).child(p)))
            .children((r.links ?? []).map((l) => div().text_size(11).text_color(t.dim).child(`→ ${l}`)))
            .when(r.kind === "mcp" && r.tools.has("claude"), (e) =>
              e.child(div().text_size(11).text_color(t.dim).child(MCP_HINT))
                .child(h_flex().gap(6).child(btn("mcp-copy", this.copied === `${id}-mcp` ? "Copied" : `Copy ${MCP_COPY}`, (_e, cx) => { cx.stop_propagation(); this.copy(MCP_COPY, `${id}-mcp`, cx); }))))
            .child(
              h_flex().gap(6).pt(2)
                .child(btn("copy", this.copied === id ? "Copied" : "Copy path", (_e, cx) => { cx.stop_propagation(); this.copy(paths[0], id, cx); }))
                .child(btn("open", "Open", (_e, cx) => {
                  cx.stop_propagation();
                  const p = r.kind === "skill" ? `${paths[0]}/SKILL.md` : paths[0];
                  const slash = p.lastIndexOf("/");
                  openFileTab({ spaceId: loc.space, root: p.slice(0, slash) || "/", path: p.slice(slash + 1), on: loc.on, name: p.slice(slash + 1) });
                })),
            )
            .when(Boolean(act), (e) => {
              const off = (bid, label) => div().id(`${id}-${bid}`).h(22).px(8).flex().items_center().rounded(5).text_size(11.5).bg(t.raised).text_color(t.dim)
                .on_click((_e, cx) => cx.stop_propagation()).child(label);
              const armed = act.archive.confirm;
              return e.child(
                h_flex().gap(6).items_center().flex_wrap()
                  .child(btn("pin", act.pin.label, (_e, cx) => { cx.stop_propagation(); if (!busy) this.pinToggle(entry, cx); }))
                  .child(act.archive.enabled
                    ? div().id(`${id}-archive`).h(22).px(8).flex().items_center().rounded(5).cursor_pointer().text_size(11.5)
                      .bg(armed ? `${t.ansi1}26` : t.raised).text_color(armed ? t.ansi1 : t.muted)
                      .hover((s) => s.bg(t.hover).text_color(armed ? t.ansi1 : t.foreground))
                      .on_click((_e, cx) => { cx.stop_propagation(); if (!busy) this.archive(entry, cx); }).child(act.archive.label)
                    : off("archive", "Archive"))
                  .when(Boolean(act.archive.reason), (x) => x.child(div().text_size(11).text_color(t.dim).child(act.archive.reason)))
                  .when(armed, (x) => x.child(div().text_size(11).text_color(t.dim).child("moves it to ARCHIVED; click again to confirm"))),
              );
            }),
        ),
      );
  }

  section(t, id, title, rows) {
    const sorted = sortRows(rows, (r) => this.entryOf(r)?.state); // project/local, personal global, plugin, builtin last; inside: pinned, scheduled, rest, each A-Z
    const el = v_flex().w_full().gap(2);
    sorted.forEach((r, i) => el.child(this.row(t, r, i, id)));
    if (!sorted.length) el.child(div().px(8).py(4).text_size(12).text_color(t.dim).child("None found"));
    return el;
  }

  // MAINTENANCE: one line when collapsed (state counts that filter the list, last weekly check, auto-archive, doctor dot);
  // expanded adds the doctor rows, the auto-archive switch, "Propose consolidation" and the last log lines.
  maintenance(t, view) {
    const m = this.maint;
    const open = this.maintOpen;
    const doc = view.doctor;
    const dotColor = doc.dot === "pass" ? t.ansi2 : doc.dot === "warn" ? (t.ansi3 ?? t.muted) : doc.dot === "fail" ? t.ansi1 : t.dim;
    const small = (text) => div().flex_none().text_size(11).text_color(t.dim).child(text);
    const btn = (id, label, onClick, on = false) =>
      div().id(id).h(22).px(8).flex().items_center().rounded(5).cursor_pointer().text_size(11.5).bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(onClick).child(label);
    const label = (text) => div().pt(6).text_size(10.5).font_semibold().text_color(t.dim).child(text);
    const el = v_flex().id("lo-maint").w_full().gap(4).p(8).mb(8).rounded(6).bg(t.chrome).border(1).border_color(t.border)
      .child(
        h_flex().gap(8).items_center().flex_wrap()
          .child(div().id("lo-maint-toggle").flex_none().h(20).flex().items_center().gap(4).cursor_pointer().text_size(11).font_semibold().text_color(t.muted)
            .hover((s) => s.text_color(t.foreground))
            .on_click((_e, cx) => { this.maintOpen = !this.maintOpen; cx.notify(); })
            .child(div().w(10).child(open ? "▾" : "▸")).child("MAINTENANCE"))
          .when(view.available, (h) => h
            .children(view.counts.filter((c) => c.count > 0).map((c) =>
              this.chip(t, `lo-state-${c.key}`, `${c.count} ${c.label}`, this.stateFilter === c.key, (_e, cx) => { this.stateFilter = this.stateFilter === c.key ? "" : c.key; cx.notify(); })))
            .child(small(view.lastCheckText))
            .child(small(view.autoArchiveText))
            .child(h_flex().gap(4).items_center().flex_none()
              .child(div().w(8).h(8).rounded(4).bg(dotColor))
              .child(small(doc.text))))
          .when(Boolean(m.loading || m.busy), (h) => h.child(small("…"))),
      );
    if (m.msg) el.child(div().text_size(11.5).text_color(m.msgBad ? t.ansi1 : t.muted).child(m.msg));
    if (m.error) el.child(div().text_size(11.5).text_color(t.dim).child(`Maintenance data unavailable: ${m.error}`));
    if (!open) return el;
    if (view.available) {
      const busy = Boolean(m.busy);
      el.child(label("DOCTOR"));
      if (!doc.rows.length) el.child(div().text_size(11.5).text_color(t.dim).child("No doctor data."));
      doc.rows.forEach((r) => {
        const c = r.status === "pass" ? t.ansi2 : r.status === "warn" ? (t.ansi3 ?? t.muted) : t.ansi1;
        el.child(v_flex().gap(1)
          .child(h_flex().gap(6).items_center()
            .child(div().flex_none().w(8).h(8).rounded(4).bg(c))
            .child(div().flex_none().text_size(11.5).font_medium().child(r.id))
            .child(div().min_w(0).text_size(11.5).text_color(t.dim).child(r.detail)))
          .when(Boolean(r.fix), (x) => x.child(div().pl(14).text_size(11).text_color(t.muted).child(`fix: ${r.fix}`))));
      });
      el.child(label("ACTIONS"))
        .child(h_flex().gap(6).items_center().flex_wrap()
          .child(btn("lo-auto", `Auto-archive: ${view.autoArchive ? "on" : "off"}`, (_e, cx) => { if (!busy) this.setAutoArchive(!view.autoArchive, cx); }, view.autoArchive))
          .child(btn("lo-consolidate", "Propose consolidation", (_e, cx) => { if (!busy) this.consolidate(cx); }))
          .child(btn("lo-maint-refresh", "Refresh", (_e, cx) => this.refreshMaint(cx))))
        .child(div().text_size(11).text_color(t.dim).child(
          `The weekly check ${view.autoArchive ? `archives skills unused for ${m.report.archiveDays} days` : "only lists them"} (never pinned or scheduled ones). Consolidation runs claude limited to Read/Grep/Glob and changes nothing.`))
        .child(label("RECENT ACTIVITY"));
      if (!view.log.length) el.child(div().text_size(11.5).text_color(t.dim).child("No activity yet."));
      view.log.forEach((l) => el.child(div().text_size(11).text_color(t.muted).child(l)));
    }
    return el;
  }

  // ARCHIVED (n): skills moved to <skills_dir>/.trash, newest first, each with Restore.
  archived(t, view) {
    const q = this.filter;
    const rows = view.archived.rows.filter((r) => !q || r.name.toLowerCase().includes(q));
    if (!rows.length) return null;
    const busy = Boolean(this.maint.busy);
    const el = v_flex().w_full().gap(2)
      .child(h_flex().id("lo-archived-toggle").h(24).mt(8).px(8).gap(6).items_center().rounded(6).cursor_pointer().text_size(11).font_semibold().text_color(t.dim)
        .hover((s) => s.bg(t.hover)).on_click((_e, cx) => { this.archivedOpen = !this.archivedOpen; cx.notify(); })
        .child(div().w(10).child(this.archivedOpen ? "▾" : "▸")).child(q ? `ARCHIVED (${rows.length} of ${view.archived.rows.length})` : view.archived.title));
    if (this.archivedOpen) {
      rows.forEach((r, i) => el.child(h_flex().id(`lo-arch-${i}`).w_full().px(8).py(4).gap(6).items_center().min_w(0)
        .child(div().truncate().text_size(12.5).text_color(t.muted).child(r.name))
        .child(div().flex_1())
        .child(div().flex_none().text_size(10.5).text_color(t.dim).child(`archived ${r.age}`))
        .child(div().id(`lo-arch-${i}-restore`).h(22).px(8).flex().items_center().flex_none().rounded(5).cursor_pointer().text_size(11.5).bg(t.raised).text_color(t.muted)
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click((_e, cx) => { if (!busy) this.restore(r, cx); }).child("Restore"))));
    }
    return el;
  }

  // Enable/Disable of one plugin: the first click arms (scope chips + Confirm), the next click runs `claude plugin ... --scope`.
  toggleControls(t, p, id) {
    const enable = p.enabled === false;
    const pid = p.state.id;
    const armed = this.tog && this.tog.id === pid && !toggleExpired(this.tog) ? this.tog : null;
    const busy = Boolean(this.togBusy);
    const stop = (fn) => (_e, cx) => { cx.stop_propagation(); fn(cx); };
    const word = enable ? "enable" : "disable";
    const v = p.state.values ?? {};
    const mark = (x) => (x === true ? "on" : x === false ? "off" : "unset");
    const el = v_flex().gap(4)
      .child(div().text_size(11).text_color(t.dim).child(`settings: user ${mark(v.user)} · project ${mark(v.project)} · local ${mark(v.local)}`));
    if (!armed) {
      return el.child(h_flex().gap(6).items_center()
        .child(this.chip(t, `${id}-toggle`, this.togBusy === pid ? "…" : `${enable ? "Enable" : "Disable"}…`, false,
          stop((cx) => { if (!busy) this.toggleEvent({ type: "open", id: pid, enable, choices: p.choices, scope: p.defaultScope }, cx); }))));
    }
    const tint = enable ? t.ansi2 : t.ansi1;
    return el
      .child(h_flex().gap(4).flex_wrap().items_center()
        .children(armed.choices.map((s) => this.chip(t, `${id}-sc-${s}`, SCOPE_LABEL[s] ?? s, armed.scope === s, stop((cx) => this.toggleEvent({ type: "scope", scope: s }, cx))))))
      .child(h_flex().gap(6).items_center().flex_wrap()
        .child(div().id(`${id}-confirm`).h(22).px(8).flex().items_center().rounded(5).cursor_pointer().text_size(11.5).bg(`${tint}26`).text_color(tint)
          .hover((s) => s.bg(t.hover)).on_click(stop((cx) => { if (!busy) this.toggleEvent({ type: "confirm" }, cx); })).child(`Confirm ${word} at ${armed.scope}`))
        .child(this.chip(t, `${id}-cancel`, "Cancel", false, stop((cx) => this.toggleEvent({ type: "cancel" }, cx))))
        .when(armed.scope === "project", (x) => x.child(div().text_size(11).text_color(t.dim).child(PROJECT_SCOPE_HINT))));
  }

  pluginRow(t, p, i) {
    const id = `plugin-${p.name}-${i}`;
    const open = this.expanded.has(id);
    const loc = this.context ?? {};
    const btn = (bid, label, onClick) =>
      div().id(`${id}-${bid}`).h(22).px(8).flex().items_center().rounded(5).cursor_pointer().text_size(11.5).bg(t.raised).text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(onClick).child(label);
    const off = p.enabled === false;
    const canToggle = Boolean(p.state?.id) && Boolean(p.choices?.length);
    const show = (tab, cx) => { cx.stop_propagation(); this.filter = p.name.toLowerCase(); this.input.set_value(p.name); this.scope = "plugin"; this.tab = tab; cx.notify(); };
    return v_flex().id(id).w_full().px(8).py(6).rounded(6).gap(3).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { open ? this.expanded.delete(id) : this.expanded.add(id); cx.notify(); })
      .child(h_flex().gap(6).items_center().min_w(0)
        .child(div().truncate().font_medium().text_size(12.5).when(off, (el) => el.text_color(t.dim)).child(p.name))
        .child(this.badge(t, "plugin", p.version || ""))
        .when(off, (el) => el.child(this.disabledBadge(t)))
        .child(div().flex_1())
        .child(div().flex_none().text_size(10.5).text_color(t.dim).child(`${p.skills} skills · ${p.mcps} MCPs`)))
      .child(div().text_size(11.5).text_color(t.dim).child(`${p.marketplace} · ${p.scope}${off ? ` · disabled${p.state?.winner ? ` in ${p.state.winner} settings` : ""}` : ""}`))
      .when(open, (el) => el.child(v_flex().gap(4).pt(4)
        .child(div().text_size(11).text_color(t.muted).child(p.path))
        .when(canToggle, (e) => e.child(this.toggleControls(t, p, id)))
        .child(h_flex().gap(6).pt(2)
          .child(btn("skills", "Show skills", (_e, cx) => show("skills", cx)))
          .child(btn("mcps", "Show MCPs", (_e, cx) => show("mcps", cx)))
          .child(btn("copy", this.copied === id ? "Copied" : "Copy path", (_e, cx) => { cx.stop_propagation(); this.copy(p.path, id, cx); })))));
  }

  connectors(t) {
    const c = this.conn;
    const q = this.filter;
    const all = c.list.filter((x) => !q || `${x.name} ${x.url}`.toLowerCase().includes(q));
    const used = all.filter((x) => x.status !== "auth");
    const unused = all.filter((x) => x.status === "auth");
    const dot = (st) => div().flex_none().w(8).h(8).rounded(4).bg(st === "connected" ? t.ansi2 : st === "auth" ? (t.ansi3 ?? t.muted) : st === "disabled" ? t.dim : t.ansi1);
    const row = (x) => h_flex().gap(8).px(8).py(4).items_center().min_w(0)
      .child(dot(x.status))
      .child(div().truncate().text_size(12.5).when(x.status === "disabled", (el) => el.text_color(t.dim)).child(x.name))
      .child(div().flex_1())
      .child(div().flex_none().text_size(10.5).text_color(t.dim).child(x.status === "auth" ? "needs sign-in" : x.status === "failed" ? "failed" : x.status === "disabled" ? "disabled" : "connected"));
    const el = v_flex().w_full().gap(2)
      .child(div().px(8).pt(14).pb(4).text_size(11).font_semibold().text_color(t.dim)
        .child(`CLAUDE.AI CONNECTORS (${all.length})${c.loading ? " · checking…" : ""}`));
    if (c.error) el.child(div().px(8).py(4).text_size(11.5).text_color(t.ansi1).child(`Connector status unavailable: ${c.error}`));
    used.forEach((x) => el.child(row(x)));
    if (unused.length) {
      el.child(h_flex().id("lo-conn-unused").h(24).px(8).gap(6).items_center().rounded(6).cursor_pointer().text_size(11.5).text_color(t.muted)
        .hover((s) => s.bg(t.hover)).on_click((_e, cx) => { c.showUnused = !c.showUnused; cx.notify(); })
        .child(div().w(10).child(c.showUnused || q ? "▾" : "▸")).child(`Needs sign-in (${unused.length})`));
      if (c.showUnused || q) unused.forEach((x) => el.child(row(x)));
    }
    if (!all.length && !c.loading && !c.error) el.child(div().px(8).py(4).text_size(12).text_color(t.dim).child("None found"));
    return el;
  }

  render(cx) {
    const t = theme();
    if (key() !== this.context?.key) this.refresh(cx);
    // The Inbox asks for Skills > Maintenance through shared("loadout.tab") = { tab, section, seq }; a new seq is a new request.
    const req = shared("loadout.tab");
    if (req && typeof req === "object" && req.seq !== this.tabSeq) {
      this.tabSeq = req.seq;
      if (req.tab === "skills") {
        this.tab = "skills";
        if (req.section === "maintenance") { this.maintOpen = true; this.scrollMaint = true; this.refreshMaint(cx); }
      }
    }
    const mview = this.maintOn ? maintenanceView({ report: this.maint.report, doctor: this.maint.doctor, log: this.maint.log }) : null;
    const skills = this.visible(this.inv.skills);
    const mcps = this.visible(this.inv.mcps);
    const q = this.filter;
    const plugins = (this.inv.plugins ?? []).filter((p) => !q || `${p.name} ${p.marketplace}`.toLowerCase().includes(q));
    const counts = { skills: skills.length, mcps: mcps.length + this.conn.list.length, plugins: plugins.length };
    const folder = this.context?.cwd?.split(/[\\/]/).pop() ?? "";
    const body = [];
    if (this.error) body.push(div().p(8).text_size(12).text_color(t.ansi1).child(this.error));
    if (!this.error && this.loading && !this.inv.skills.length && !this.inv.mcps.length) body.push(div().p(8).text_size(12).text_color(t.dim).child("Scanning…"));
    if (this.tab === "skills") {
      if (mview) {
        if (this.scrollMaint) { this.scrollMaint = false; this.scroll.scroll_to_item(body.length); }
        body.push(this.maintenance(t, mview));
      }
      body.push(this.section(t, "skills", "Skills", skills));
      const arch = mview && !this.stateFilter ? this.archived(t, mview) : null;
      if (arch) body.push(arch);
    }
    if (this.tab === "mcps") body.push(this.section(t, "mcps", "MCP servers", mcps), this.connectors(t));
    if (this.tab === "plugins") {
      if (this.togBusy) body.push(div().px(8).py(4).text_size(11.5).text_color(t.dim).child(`Running claude plugin on ${this.togBusy}…`));
      if (this.togMsg) body.push(div().px(8).py(4).text_size(11.5).text_color(this.togMsg.ok ? t.muted : t.ansi1).child(this.togMsg.text));
      body.push(v_flex().w_full().gap(2).children(plugins.map((p, i) => this.pluginRow(t, p, i)))
        .when(!plugins.length, (e) => e.child(div().px(8).py(4).text_size(12).text_color(t.dim).child("None found"))));
    }
    return v_flex().id("loadout").size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background)
      .border_1().border_color(t.border).text_color(t.foreground).text_size(13)
      .child(
        h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
          .child(div().font_semibold().child("Skills"))
          .child(div().flex_1().min_w(0).truncate().text_right().text_size(12).text_color(t.dim).child(folder))
          .child(this.chip(t, "lo-refresh", this.loading || this.conn.loading ? "…" : "↻", false, (_e, cx) => this.refresh(cx, true, true))),
      )
      .child(
        v_flex().flex_none().px(10).py(8).gap(6).border_b(1).border_color(t.border)
          .child(div().h(26).px(8).flex().items_center().rounded(6).bg(t.chrome).border(1).border_color(t.border)
            .child(Input.new(this.input).w_full().h_full().text_size(12).text_color(t.foreground)))
          // Scope chips come from scan.js (All / Project / Global / Plugin / "Builtin"), filtered by scopeMatches in visible().
          .child(h_flex().gap(4).flex_wrap().children(SCOPE_CHIPS.map((s) => this.chip(t, `lo-scope-${s.id}`, s.title, this.scope === s.id, (_e, cx) => { this.scope = s.id; cx.notify(); }))))
          .when(this.inv.tools.length > 1, (el) =>
            el.child(h_flex().gap(4).flex_wrap().children([{ id: "all", title: "All tools" }, ...this.inv.tools].map((x) =>
              this.chip(t, `lo-tool-${x.id}`, x.title, this.tool === x.id, (_e, cx) => { this.tool = x.id; cx.notify(); })))),
          ),
      )
      .child(
        h_flex().flex_none().px(10).pt(6).gap(4).border_b(1).border_color(t.border)
          .children(TABS.map((x) => div().id(`lo-tab-${x.id}`).h(26).px(10).flex().items_center().cursor_pointer().text_size(12)
            .border_b(2).border_color(this.tab === x.id ? t.accent : t.background)
            .text_color(this.tab === x.id ? t.foreground : t.muted)
            .hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => { this.tab = x.id; cx.notify(); })
            .child(`${x.title} ${counts[x.id]}`))),
      )
      .child(
        v_flex().id("loadout-body").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).p(6).children(body),
      );
  }
}
