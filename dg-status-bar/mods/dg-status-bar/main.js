import { View, div, svg } from "gpui-kit";
import { h_flex, Popup } from "gpui-base";
import * as fs from "fs/promises";
import {
  spaces,
  agents,
  panes,
  terminals,
  focused,
  theme,
  run,
  window,
  keys,
  exec as hostExec,
  readTextFile,
  watchFolder,
  home,
  appHome,
  notify,
  nextCommand,
  shared,
  setShared,
  checking,
} from "herdr";

import { usageCard } from "./usage-card.js";
import { fetchOpencodeUsage } from "./opencode-usage.js";
import { fetchOpencodeContext, opencodeSessionOf } from "./opencode-context.js";
import { cfg, applySettings, usageColor } from "./usage-settings.js";
import { mediaCard } from "./media-card.js";
import { readPlayers, pickActive, signature, sendCommand, pillLabel } from "./media.js";
import { resolveFocusedAgent } from "./agent-focus.js";
import { readStats, readDetail, readDiskBytes, readDiskTop, pushHist, fmtRate, pollDelay, sampleFailed } from "./sysstats.js";
import { sysCard, pillPct, systemItems, ui } from "./sys-card.js";
import { machineOn, machineEnv, agentsOn, forgeStale, forgeFailure } from "./machine-env.js";
import { pythonRunner, readOn } from "./machine-io.js";
import { SEGMENTS, describe } from "./segments/index.js";
import usageSeg from "./segments/usage.js";
import { buildSignals, DISK_SAMPLE_MS } from "./signals.js";
import { limited, isBusy } from "./exec-limit.js";
import { prTotals, prAttention } from "./pr-attention.js";

const exec = limited(hostExec, { max: 3 });

const usageUi = { ...ui, usageColor };

function normalizeRemoteSlug(url) {
  const s = (url ?? "").trim();
  if (!s) return null;
  let host = "";
  let path = "";
  const idx = s.indexOf("://");
  if (idx >= 0) {
    const rest = s.slice(idx + 3);
    const slash = rest.indexOf("/");
    if (slash < 0) return null;
    const hostPart = rest.slice(0, slash);
    host = (hostPart.includes("@") ? hostPart.split("@").pop() : hostPart).split(":")[0].toLowerCase();
    path = rest.slice(slash + 1);
  } else {
    const m = /^(?:[^@]+@)?([^:/]+):(.+)$/.exec(s);
    if (!m) return null;
    host = m[1].toLowerCase();
    path = m[2];
  }
  const provider = host.includes("github") ? "github" : host.includes("bitbucket") ? "bitbucket" : null;
  if (!provider) return null;
  path = path.replace(/^\/+|\/+$/g, "").replace(/\.git$/, "");
  const parts = path.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  return `${provider}:${parts[0].toLowerCase()}/${parts[1].toLowerCase()}`;
}

const CLAUDE_USAGE_URL = "https://api.anthropic.com/api/oauth/usage";

function formatCurrency(minor, currency = "USD", exponent = 2) {
  const val = (Number(minor) || 0) / Math.pow(10, exponent);
  return currency === "USD" ? `$${val.toFixed(2)}` : `${val.toFixed(2)} ${currency}`;
}

async function loadSettings() {
  applySettings(await readTextFile(`${appHome()}/data/workspace-status-usage/settings.json`));
  setShared("usage.settings", { ...cfg });
}

async function readKeychainCredentials() {
  try {
    const res = await exec("security", ["find-generic-password", "-s", "Claude Code-credentials", "-w"], { timeout: 5000 });
    return res.code === 0 ? res.stdout.trim() : null;
  } catch {
    return null;
  }
}

async function readRemote(on, path) {
  const res = await exec("sh", ["-c", `cat ${path}`], { on });
  return res.code === 0 ? res.stdout : null;
}

async function fetchClaudeUsage(on) {
  try {
    const raw = on
      ? await readRemote(on, "~/.claude/.credentials.json")
      : (await readTextFile(`${home()}/.claude/.credentials.json`)) || (await readKeychainCredentials());
    if (!raw) return { error: "No Claude credentials (file or macOS Keychain)" };
    const oauth = JSON.parse(raw)?.claudeAiOauth;
    if (!oauth?.accessToken) return { error: "Not logged in to Claude" };
    if (oauth.expiresAt && Date.now() > oauth.expiresAt) {
      return { error: "Claude OAuth token expired (run claude)", tier: oauth.subscriptionType ?? null };
    }
    const res = await fetch(CLAUDE_USAGE_URL, {
      // a stalled connection must not leave `refreshing` set for ever (no refresh would run again)
      ...(typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(15000) } : {}),
      headers: {
        Authorization: `Bearer ${oauth.accessToken}`,
        "anthropic-beta": "oauth-2025-04-20",
        "User-Agent": "claude-code/2.0",
      },
    });
    if (!res.ok) return { error: `Claude API HTTP ${res.status}`, tier: oauth.subscriptionType ?? null };
    const d = await res.json();
    const scoped = (d.limits ?? [])
      .filter((l) => l.kind === "weekly_scoped")
      .map((l) => ({
        label: `Weekly (${l.scope?.model?.display_name ?? "scoped"})`,
        percent: Number(l.percent ?? 0),
        resets_at: l.resets_at ?? null,
      }));
    const extra = d.spend?.enabled
      ? {
          used: formatCurrency(d.spend.used?.amount_minor, d.spend.used?.currency, d.spend.used?.exponent),
          limit: formatCurrency(d.spend.limit?.amount_minor, d.spend.limit?.currency, d.spend.limit?.exponent),
        }
      : null;
    return {
      tier: oauth.subscriptionType ?? null,
      fiveHour: d.five_hour ? { utilization: Number(d.five_hour.utilization ?? 0), resets_at: d.five_hour.resets_at ?? null } : null,
      sevenDay: d.seven_day ? { utilization: Number(d.seven_day.utilization ?? 0), resets_at: d.seven_day.resets_at ?? null } : null,
      scoped,
      extra,
      error: null,
    };
  } catch (e) {
    return { error: String(e || "Failed to fetch Claude usage") };
  }
}

async function readAgyCache(on) {
  try {
    const raw = on ? await readRemote(on, "~/.cache/agy-statusline/quota.json") : await readTextFile(`${home()}/.cache/agy-statusline/quota.json`);
    if (!raw) return null;
    const c = JSON.parse(raw);
    const groups = [];
    if (c.gemini) {
      groups.push({
        name: "Gemini Models",
        buckets: Object.entries(c.gemini).map(([win, b]) => ({
          window: win,
          remainingPct: Number(b.remaining_pct ?? 100),
          resetTime: b.reset_time ?? null,
        })),
      });
    }
    if (c.claude_gpt) {
      groups.push({
        name: "Claude and GPT models",
        buckets: Object.entries(c.claude_gpt).map(([win, b]) => ({
          window: win,
          remainingPct: Number(b.remaining_pct ?? 100),
          resetTime: b.reset_time ?? null,
        })),
      });
    }
    return groups.length ? { groups, error: null } : null;
  } catch {
    return null;
  }
}

async function fetchAgyUsage(on) {
  try {
    const res = await exec("agy", ["-p", "/usage", "--output-format", "json"], on ? { timeout: 25000, on } : { timeout: 25000 });
    if (res.code === 127 || /not found|ENOENT|no such file/i.test(res.stderr ?? "")) return null; // not installed: hide
    if (res.code !== 0) return { error: res.stderr?.trim() || "agy /usage failed" };
    const parsed = JSON.parse(res.stdout);
    const rawGroups = parsed?.command?.data?.groups ?? [];
    const groups = rawGroups.map((g) => ({
      name: g.name ?? "Antigravity",
      buckets: (g.buckets ?? []).map((b) => ({
        window: b.window ?? b.name ?? "",
        remainingPct: Math.round(Number(b.remaining_fraction ?? 1) * 100),
        resetTime: b.reset_time ?? null,
      })),
    }));
    return { groups, error: groups.length ? null : "No usage groups returned" };
  } catch (e) {
    if (/not found|ENOENT|no such file/i.test(String(e))) return null; // not installed: hide
    return { error: String(e || "Failed to run agy /usage") };
  }
}

export default class WorkspaceStatusUsage extends View {
  init(_props, cx) {
    this.lastRefreshReq = shared("usage.refreshReq") ?? 0;
    this.refreshing = false;
    this.ctxByTerm = {};
    this.ocCtxNext = {};
    this.lastCtxTerm = null;
    this.branchByKey = {};
    this.branchLoading = new Set();
    this.lastForgeReq = shared("forge.refreshReq") ?? 0;
    this.forgeSyncing = false;
    this.forgeLastSync = 0;
    this.forgeOn = undefined;
    this.forgeHelpers = {};
    this.repoByKey = {};
    this.repoLoading = new Set();
    if (checking()) return;
    this.offSleep = exec.useSleep((ms) => cx.sleep(ms));
    loadSettings();
    setShared("status.segments", describe());

    setShared("usage.pillHovered", false);
    setShared("usage.cardHovered", false);
    setShared("usage.pinned", false);
    setShared("usage.open", false);
    setShared("media.state", null);
    setShared("media.hovered", false);
    setShared("media.cardHovered", false);
    setShared("media.pinned", false);
    setShared("media.open", false);
    this.mediaSig = "";
    this.mediaBusy = false;
    this.lastMediaReq = shared("media.cmdReq")?.n ?? 0;

    cx.spawn(async () => {
      for (;;) {
        const cmd = String(await nextCommand());
        if (cmd === "open-pr" || cmd.startsWith("open-pr:")) {
          const prKey = cmd.startsWith("open-pr:") ? cmd.slice(8) : null;
          if (prKey) setShared("forge.focusPrKey", { key: prKey, seq: Date.now() });
          run("dg-nav.view:prs");
        }
      }
    });

    cx.spawn(async (cx) => {
      const cachedAgy = await readAgyCache(machineOn(shared("space-folders.machine")));
      if (cachedAgy && !shared("usage.data")?.agy) {
        setShared("usage.data", { ...(shared("usage.data") ?? {}), agy: cachedAgy });
      }
      await this.setupContextWatch(cx);
      await this.refresh(cx);
    });
    cx.timer.after(1500, (cx) => this.syncForge(cx));
    cx.timer.every(15000, (cx) => this.maybeSyncForge(cx));
    cx.timer.every(2000, (cx) => this.pollMedia(cx));
    this.sysBusy = false;
    this.sysPrev = null;
    this.sysFails = 0;
    this.sysNextAt = 0;
    this.sysOn = null;
    this.unames = {};
    this.sysHist = null;
    for (const k of ["pillHovered", "cardHovered", "pinned", "open"]) setShared(`sys.${k}`, false);
    cx.timer.every(1500, (cx) => this.pollSys(cx));
    this.diskSampling = false;
    cx.timer.every(30000, (cx) => this.pollDisk(cx));
    // Safety net: hover-leave is unreliable for the popup layer, so close an unpinned card when the pointer is
    // geometrically outside both its trigger and the card, or when no hover flag is left.
    cx.timer.every(500, () => {
      for (const [k, pillRect, cardRect, close] of [
        ["usage", this.pillRect, this.cardRect, () => this.closeCard()],
        ["sys", this.sysPillRect, this.sysCardRect, () => this.closeSysCard()],
        ["media", this.mediaPillRect, this.mediaCardRect, () => this.closeMediaCard()],
      ]) {
        if (!shared(`${k}.open`) || shared(`${k}.pinned`)) continue;
        const hoverKey = k === "usage" ? "usage.pillHovered" : k === "sys" ? "sys.pillHovered" : "media.hovered";
        if (pillRect || cardRect) {
          try {
            const p = globalThis.window.mouse_position();
            const inside = (r) => r && p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
            if (!inside(pillRect) && !inside(cardRect)) {
              setShared(hoverKey, false);
              setShared(`${k}.cardHovered`, false);
            }
          } catch {}
        }
        if (!shared(hoverKey) && !shared(`${k}.cardHovered`)) close();
      }
    });
    // Keeps the media card's progress bar moving.
    cx.timer.every(1000, (cx) => {
      if (shared("media.open")) cx.notify();
    });
    cx.timer.every(180000, (cx) => this.refresh(cx));
    cx.timer.every(3000, (cx) => {
      if (window()?.active === false) return; // the context bar is not looked at while another app is in front
      const live = new Set(terminals().map((t) => t.address));
      for (const k of Object.keys(this.ctxByTerm)) if (!live.has(k)) delete this.ctxByTerm[k];
      for (const k of Object.keys(this.ocCtxNext)) if (!live.has(k)) delete this.ocCtxNext[k];
      const info = this.focusedAgentInfo();
      if (!info) return;
      // A remote machine is read through a program start per poll: every 10 s is enough.
      if (info.term?.includes("/")) {
        const now = Date.now();
        if ((this.remoteCtxNext ?? 0) > now) return;
        this.remoteCtxNext = now + 10000;
      }
      this.readContext(info, cx);
    });
  }

  close() {
    this.offSleep?.();
  }

  async setupContextWatch(cx) {
    const dir = `${home()}/.cache/herdr-statusline`;
    await exec("mkdir", ["-p", dir]).catch(() => null);
    const info = this.focusedAgentInfo();
    if (info) await this.readContext(info, cx);
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          await watchFolder(dir);
          const active = this.focusedAgentInfo();
          if (active) await this.readContext(active, cx);
        }
      } catch {}
    });
  }

  async readContext(info, cx) {
    const term = info?.term;
    if (!term) return;
    if (info.kind === "opencode") return this.readOpencodeContext(info, cx);
    try {
      const [m, id] = term.includes("/") ? term.split("/", 2) : [null, term];
      const raw = m ? await readOn(exec, m, `.cache/herdr-statusline/${id}.json`) : await readTextFile(`${home()}/.cache/herdr-statusline/${id}.json`);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const prev = this.ctxByTerm[term];
      if (!prev || prev.updated_at !== parsed.updated_at || prev.ctx_pct !== parsed.ctx_pct || prev.model !== parsed.model) {
        this.ctxByTerm[term] = parsed;
        cx.notify();
      }
    } catch {}
  }

  // OpenCode publishes no statusline script: its own server knows the focused session's window,
  // and the terminal's OSC 7501 report names that session (`ses_…`). Poll it gently; a session's
  // context moves far slower than the 3s timer that asks for it.
  async readOpencodeContext(info, cx) {
    const term = info.term;
    const entry = terminals().find((t) => t.address === term);
    const ses = opencodeSessionOf(entry);
    if (!ses) return;
    const now = Date.now();
    if ((this.ocCtxNext[term] ?? 0) > now) return;
    this.ocCtxNext[term] = now + 10000;
    const [m, id] = term.includes("/") ? term.split("/", 2) : [null, term];
    const ctx = await fetchOpencodeContext(exec, ses, m || null);
    if (!ctx) return;
    const prev = this.ctxByTerm[term];
    if (prev && prev.ctx_pct === ctx.ctx_pct && prev.model === ctx.model) return;
    this.ctxByTerm[term] = { terminal: id, agent: "opencode", ...ctx, updated_at: Date.now() / 1000 };
    cx.notify();
  }

  focusedAgentInfo() {
    return resolveFocusedAgent({
      focused: focused(),
      panes: panes(),
      agents: agents(),
      terminals: terminals(),
    });
  }

  async refresh(cx) {
    if (this.refreshing) return;
    this.refreshing = true;
    setShared("usage.loading", true);
    const on = machineOn(shared("space-folders.machine"));
    try {
      await loadSettings();
      const [claude, agy, opencode] = await Promise.all([fetchClaudeUsage(on), fetchAgyUsage(on), fetchOpencodeUsage(exec, on)]);
      const prev0 = shared("usage.data") ?? {};
      const prev = (prev0.machine ?? "") === (on ?? "") ? prev0 : {};
      setShared("usage.data", {
        machine: on ?? "",
        claude: claude?.error && prev.claude && !prev.claude.error ? { ...prev.claude, staleError: claude.error } : claude,
        agy: agy?.error && prev.agy?.groups?.length ? prev.agy : agy,
        opencode: opencode?.error && (prev.opencode?.go || prev.opencode?.budgets?.length) ? { ...prev.opencode, staleError: opencode.error } : opencode,
        updatedAt: Date.now(),
      });
      this.publishSignals();
    } finally {
      this.refreshing = false;
      setShared("usage.loading", false);
      cx.notify();
    }
  }

  // The image loader decodes by extension, but Chromium/Brave cover files (/tmp/.org.chromium.Chromium.xxxx) have none: copy the file into
  // data/media-art/ with the extension its content says, and hand the card that app-home-relative path. One file is kept (the current cover).
  async cacheArt(artUrl) {
    if (!artUrl?.startsWith("file://") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(artUrl)) return null;
    if (this.artSrc === artUrl) return this.artRel ?? null;
    this.artSrc = artUrl;
    this.artRel = null;
    try {
      const src = decodeURIComponent(artUrl.slice(7));
      const mime = ((await exec("file", ["-b", "--mime-type", src])).stdout || "").trim();
      const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" }[mime];
      if (!ext) return null;
      const name = `${src.split("/").pop().replace(/[^A-Za-z0-9_-]/g, "")}.${ext}`;
      const dir = `${appHome()}/data/media-art`;
      await fs.mkdir(dir, { recursive: true });
      for (const e of await fs.readdir(dir, { withFileTypes: true })) {
        if (!e.isDirectory() && e.name !== name) await fs.unlink(`${dir}/${e.name}`);
      }
      if ((await exec("cp", ["-f", src, `${dir}/${name}`])).code === 0) this.artRel = `data/media-art/${name}`;
    } catch {}
    return this.artRel;
  }

  async pollMedia(cx) {
    // Pill off or another app in front: no busctl calls (1 list + 6 per player every 2 s).
    if (!cfg.showMedia) {
      if (this.mediaSig) { this.mediaSig = ""; setShared("media.state", null); this.closeMediaCard(); }
      return;
    }
    if (this.mediaBusy || window()?.active === false) return;
    this.mediaBusy = true;
    try {
      const players = await readPlayers(exec);
      const active = pickActive(players);
      if (active) active.artRel = await this.cacheArt(active.artUrl);
      const state = active ? { ...active, players: players.map((p) => ({ bus: p.bus, title: p.title, status: p.status })), syncedAt: Date.now() } : null;
      const sig = signature(state);
      if (sig !== this.mediaSig) {
        this.mediaSig = sig;
        setShared("media.state", state);
        if (!state) this.closeMediaCard();
        cx.notify();
      } else if (state) {
        // re-anchor shared position only on seek/drift (>1.5s from local extrapolation)
        const cur = shared("media.state");
        const expected = cur.positionUs + (cur.status === "Playing" ? (state.syncedAt - cur.syncedAt) * 1000 : 0);
        if (Math.abs(state.positionUs - expected) > 1.5e6) setShared("media.state", state);
      }
    } finally {
      this.mediaBusy = false;
    }
  }

  // Only one status-bar card at a time: opening one closes the others, pinned or not.
  closeOtherCards(keep) {
    if (keep !== "usage" && shared("usage.open")) this.closeCard();
    if (keep !== "sys" && shared("sys.open")) this.closeSysCard();
    if (keep !== "media" && shared("media.open")) this.closeMediaCard();
  }

  openSysCard() {
    this.closeOtherCards("sys");
    setShared("sys.open", true);
  }

  openMediaCard() {
    this.closeOtherCards("media");
    setShared("media.open", true);
  }

  closeMediaCard() {
    this.mediaCardRect = null;
    setShared("media.open", false);
    setShared("media.pinned", false);
    setShared("media.cardHovered", false);
  }

  mediaPill(m, t) {
    const btn = (id, icon, on) =>
      div()
        .id(id)
        .p(3)
        .rounded(4)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => {
          cx.stop_propagation();
          on();
        })
        .child(svg(`mods/dg-status-bar/icons/media-${icon}.svg`).size(12).flex_none().text_color(t.foreground));
    const isOpen = Boolean(shared("media.open"));
    const trigger = h_flex()
      .id("status-media")
      .px(7)
      .py(2)
      .gap(4)
      .items_center()
      .rounded(5)
      .cursor_pointer()
      .when(isOpen, (el) => el.bg(t.selected))
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_move((e) => {
        this.mediaPillRect = e.bounds;
      })
      .on_hover((hovered, cx) => {
        setShared("media.hovered", hovered);
        if (hovered) {
          this.openMediaCard(cx);
        } else if (!shared("media.pinned")) {
          cx.timer.after(260, () => {
            if (!shared("media.hovered") && !shared("media.cardHovered") && !shared("media.pinned")) this.closeMediaCard();
          });
        }
      })
      .on_click((_e, cx) => {
        if (!shared("media.open")) {
          setShared("media.pinned", true);
          this.openMediaCard(cx);
        } else if (shared("media.pinned")) {
          this.closeMediaCard();
        } else {
          setShared("media.pinned", true);
        }
      })
      .when(m.canPrev, (el) => el.child(btn("media-prev", "prev", () => this.mediaCmdRef("prev"))))
      .child(btn("media-toggle", m.status === "Playing" ? "pause" : "play", () => this.mediaCmdRef("toggle")))
      .when(m.canNext, (el) => el.child(btn("media-next", "next", () => this.mediaCmdRef("next"))))
      .child(div().max_w(380).truncate().child(pillLabel(m, 30)));
    return Popup.new("media-popup", trigger)
      .anchor("top_center")
      .when(isOpen, (el) =>
        el.content(
          mediaCard({
            t,
            m,
            onHover: (hovered, cx) => {
              setShared("media.cardHovered", hovered);
              if (!hovered && !shared("media.pinned")) {
                cx.timer.after(260, () => {
                  if (!shared("media.cardHovered") && !shared("media.hovered") && !shared("media.pinned")) this.closeMediaCard();
                });
              }
            },
            onMove: (e) => {
              this.mediaCardRect = e.bounds;
            },
            cmd: (cmd, arg) => setShared("media.cmdReq", { cmd, arg, n: Date.now() }),
            onDismiss: () => this.closeMediaCard(),
          }),
        ),
      );
  }

  openCard() {
    this.closeOtherCards("usage");
    setShared("usage.open", true);
  }

  closeCard() {
    this.cardRect = null;
    setShared("usage.open", false);
    setShared("usage.pinned", false);
    setShared("usage.cardHovered", false);
  }

  closeSysCard() {
    this.sysCardRect = null;
    for (const k of ["open", "pinned", "cardHovered"]) setShared(`sys.${k}`, false);
  }

  // Folder sizes need a slow `du`: run it only while the popup is open, at most once per cfg.diskInterval minutes, and keep the last result meanwhile.
  scanDisk(cx) {
    if (this.diskBusy || checking() || Date.now() - (this.diskAt ?? 0) < cfg.diskInterval * 60000) return;
    this.diskBusy = true;
    this.diskAt = Date.now();
    setShared("sys.diskScanning", true);
    cx.spawn(async () => {
      try {
        const top = await readDiskTop({ exec });
        if (top) setShared("sys.diskTop", top);
      } catch {} finally {
        this.diskBusy = false;
        setShared("sys.diskScanning", false);
      }
    });
  }

  // Free disk space for the alert cards: one `df` every 10 minutes (no `ps`), whether or not the popup is open.
  pollDisk(cx) {
    if (this.diskSampling || checking()) return;
    const on = machineOn(shared("space-folders.machine"));
    if (on === this.diskOn && Date.now() - (this.diskSampleAt ?? 0) < DISK_SAMPLE_MS) return;
    this.diskSampling = true;
    this.diskSampleAt = Date.now();
    cx.spawn(async () => {
      try {
        let mac = window()?.platform === "macos";
        if (on) {
          if (!(on in this.unames)) {
            let out = "";
            try { out = (await exec("uname", ["-s"], { on })).stdout ?? ""; } catch {}
            this.unames[on] = /^Darwin/.test(out.trim());
          }
          mac = this.unames[on];
        }
        const d = await readDiskBytes(machineEnv({ mac, exec, readTextFile }, on, mac));
        this.disk = d ? { free: d.total - d.used, total: d.total } : null;
      } catch {
        this.disk = null;
      } finally {
        this.diskOn = on;
        this.diskSampling = false;
        this.publishSignals();
      }
    });
  }

  // What dg-agents turns into alert cards: the usage windows and the free disk, with their levels.
  publishSignals() {
    const on = machineOn(shared("space-folders.machine"));
    const disk = this.diskOn === on ? this.disk ?? null : null;
    setShared("status.signals", buildSignals(shared("usage.data"), cfg, disk, on ?? "", Date.now()));
  }

  pollSys(cx) {
    if (!cfg.showSystem || this.sysBusy || checking()) return;
    if (window()?.active === false) return;
    const open = Boolean(shared("sys.open"));
    if (open && cfg.showDisk && cfg.showProcs) this.scanDisk(cx);
    if (Date.now() < this.sysNextAt) return;
    if (Date.now() - (this.sysPrev?.at ?? 0) < (open ? 1400 : cfg.sysInterval * 1000 - 100)) return;
    const on = machineOn(shared("space-folders.machine"));
    if (on !== this.sysOn) {
      this.sysOn = on;
      this.sysPrev = null;
      this.sysFails = 0;
      this.sysNextAt = 0;
    }
    this.sysBusy = true;
    cx.spawn(async () => {
      try {
        let mac = window()?.platform === "macos";
        if (on) {
          if (!(on in this.unames)) {
            let out = "";
            try { out = (await exec("uname", ["-s"], { on })).stdout ?? ""; } catch {}
            this.unames[on] = /^Darwin/.test(out.trim());
            return;
          }
          mac = this.unames[on];
        }
        const env = machineEnv({ mac, exec, readTextFile, herdr: cfg.showHerdr, segments: SEGMENTS.filter((seg) => cfg[seg.key]) }, on, mac);
        const [s, detail] = await Promise.all([readStats(env, this.sysPrev), open && cfg.showProcs ? readDetail(env) : null]);
        if (sampleFailed(s)) {
          this.sysFails++;
          this.sysNextAt = Date.now() + pollDelay(this.sysFails, cfg.sysInterval * 1000);
          return;
        }
        this.sysFails = 0;
        this.sysPrev = s;
        this.sysHist = pushHist(this.sysHist, s);
        setShared("sys.stats", s);
        setShared("sys.hist", this.sysHist);
        if (detail) setShared("sys.detail", detail);
      } catch {
        this.sysFails++;
        this.sysNextAt = Date.now() + pollDelay(this.sysFails, cfg.sysInterval * 1000);
      } finally {
        this.sysBusy = false;
      }
    });
  }

  sysPill(s, t) {
    const icon = (name) => svg(`mods/dg-status-bar/icons/${name}.svg`).size(13).flex_none().text_color(t.dim);
    const isOpen = Boolean(shared("sys.open"));
    const trigger = h_flex().id("status-sys").px(7).py(2).gap(12).items_center().rounded(5).cursor_pointer()
      .when(isOpen, (el) => el.bg(t.selected))
      .hover((x) => x.bg(t.hover).text_color(t.foreground))
      .on_mouse_move((e) => { this.sysPillRect = e.bounds; })
      .on_hover((hovered, cx) => {
        setShared("sys.pillHovered", hovered);
        if (hovered) this.openSysCard();
        else if (!shared("sys.pinned")) {
          cx.timer.after(260, () => {
            if (!shared("sys.pillHovered") && !shared("sys.cardHovered") && !shared("sys.pinned")) this.closeSysCard();
          });
        }
      })
      .on_click(() => {
        if (!shared("sys.open")) {
          this.openSysCard();
          setShared("sys.pinned", true);
        } else if (shared("sys.pinned")) this.closeSysCard();
        else setShared("sys.pinned", true);
      })
      .children(systemItems([
        { order: 30, on: cfg.showHerdr && Boolean(s.herdr), el: () => h_flex().gap(5).items_center().child(icon("herdr"))
          .child(div().w(34).flex_none().text_right().child(`${(s.herdr.total / 2 ** 30).toFixed(1)}G`)) },
        { order: 40, on: cfg.showDisk, el: () => pillPct("disk", s.disk, t) },
        { order: 70, on: cfg.showNet, el: () => h_flex().gap(5).items_center().child(icon("net")).child(div().w(34).flex_none().text_right().child(fmtRate(s.down))).child("/").child(div().w(34).flex_none().text_right().child(fmtRate(s.up))) },
      ], (seg) => seg.pill?.(s, t, ui)));
    return Popup.new("sys-popup", trigger)
      .anchor("top_center")
      .when(isOpen, (el) =>
        el.content(
          sysCard({
            t,
            s,
            hist: shared("sys.hist"),
            detail: shared("sys.detail"),
            diskTop: shared("sys.diskTop"),
            diskScanning: Boolean(shared("sys.diskScanning")),
            pinned: Boolean(shared("sys.pinned")),
            onHover: (hovered, cx) => {
              setShared("sys.cardHovered", hovered);
              if (!hovered && !shared("sys.pinned")) {
                cx.timer.after(260, () => {
                  if (!shared("sys.cardHovered") && !shared("sys.pillHovered") && !shared("sys.pinned")) this.closeSysCard();
                });
              }
            },
            onMove: (e) => { this.sysCardRect = e.bounds; },
            onDismiss: () => this.closeSysCard(),
          }),
        ),
      );
  }

  hint() {
    const mac = window()?.platform === "macos";
    const mod = { cmd: mac ? "⌘" : "Ctrl+", ctrl: mac ? "⌃" : "Ctrl+", shift: mac ? "⇧" : "Shift+", alt: mac ? "⌥" : "Alt+", option: mac ? "⌥" : "Alt+" };
    const b = keys().find((k) => k.section === "global" && k.action === "app.palette");
    const parts = b && b.keys.endsWith("--") ? [...b.keys.slice(0, -2).split("-"), "-"] : b?.keys.split("-");
    const key = parts && parts.map((p) => mod[p.toLowerCase()] ?? p.toUpperCase()).join("");
    return key ? `${key}  commands` : "commands";
  }

  maybeSyncForge(cx) {
    const intervalMs = (shared("forge.state")?.pollIntervalSec ?? 90) * 1000;
    if (machineOn(shared("space-folders.machine")) !== this.forgeOn || Date.now() - this.forgeLastSync >= intervalMs) {
      this.syncForge(cx);
    }
  }

  persistForgeEvents(events, on) {
    if (!events.length) return;
    const at = Date.now();
    const fresh = events.map((ev, i) => ({
      id: `${ev.prKey}:${ev.kind}:${at}:${i}`,
      prKey: ev.prKey,
      kind: ev.kind,
      profile: ev.profileId ?? null,
      machine: on ?? "",
      title: ev.title,
      body: ev.body ?? "",
      level: ev.level || "info",
      at,
      read: false,
    }));
    const prev = shared("forge.notifs");
    setShared("forge.notifs", [...fresh, ...(Array.isArray(prev) ? prev : [])].slice(0, 50));
  }

  syncForge(cx) {
    if (checking() || this.forgeSyncing) return;
    this.forgeSyncing = true;
    this.forgeLastSync = Date.now();
    setShared("forge.loading", true);
    const on = machineOn(shared("space-folders.machine"));
    if (on !== this.forgeOn) {
      this.forgeOn = on;
      if (forgeStale(shared("forge.state"), on)) setShared("forge.state", null);
    }
    const helper = `${appHome()}/mods/dg-prs/forge-helper.py`;
    let busy = false;
    cx.spawn(async (cx) => {
      try {
        const run = await pythonRunner(exec, readTextFile, on, helper, this.forgeHelpers);
        const res = await run(["sync"], { timeout: 35000 });
        if (machineOn(shared("space-folders.machine")) !== on) return;
        if (res.code === 0 && res.stdout.trim()) {
          const data = { ...JSON.parse(res.stdout), machine: on ?? "" };
          setShared("forge.state", data);
          this.persistForgeEvents(data.events ?? [], on);
          for (const ev of data.events ?? []) {
            notify({
              title: ev.title,
              body: ev.body || undefined,
              level: ev.level || "info",
              timeout: ev.level === "error" ? 8000 : 5000,
              action: { name: `workspace-status-usage.open-pr:${ev.prKey}` },
            });
          }
        } else {
          const msg = String(res.stderr || "").trim().split("\n")[0];
          setShared("forge.state", forgeFailure(on, msg, shared("forge.state")));
        }
      } catch (e) {
        if (isBusy(e)) busy = true;
        else if (machineOn(shared("space-folders.machine")) === on) setShared("forge.state", forgeFailure(on, e?.message, shared("forge.state")));
      } finally {
        this.forgeSyncing = false;
        this.forgeLastSync = busy || machineOn(shared("space-folders.machine")) !== on ? 0 : Date.now();
        setShared("forge.loading", false);
        cx.notify();
      }
    });
  }

  resolveRepoSlug(cwd, on, cx) {
    if (!cwd) return null;
    const k = `${on ?? ""}:${cwd}`;
    if (k in this.repoByKey) return this.repoByKey[k];
    if (!checking() && !this.repoLoading.has(k)) {
      this.repoLoading.add(k);
      cx.spawn(async (cx) => {
        try {
          const r = await exec("git", ["config", "--get", "remote.origin.url"], { cwd, on });
          this.repoByKey[k] = r.code === 0 ? normalizeRemoteSlug(r.stdout) : null;
        } catch {
          this.repoByKey[k] = null;
        } finally {
          this.repoLoading.delete(k);
          cx.notify();
        }
      });
    }
    return null;
  }

  resolveBranch(cwd, on, cx) {
    if (!cwd) return null;
    const k = `${on ?? ""}:${cwd}`;
    if (k in this.branchByKey) return this.branchByKey[k];
    if (!checking() && !this.branchLoading.has(k)) {
      this.branchLoading.add(k);
      cx.spawn(async (cx) => {
        try {
          const r = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "rev-parse", "--abbrev-ref", "HEAD"], { cwd, on });
          this.branchByKey[k] = r.code === 0 ? r.stdout.trim() || null : null;
        } catch {
          this.branchByKey[k] = null;
        } finally {
          this.branchLoading.delete(k);
          cx.notify();
        }
      });
    }
    return null;
  }

  render(cx) {
    const req = shared("usage.refreshReq") ?? 0;
    if (req && req !== this.lastRefreshReq) {
      this.lastRefreshReq = req;
      if (!checking()) cx.spawn(async (cx) => this.refresh(cx));
    }

    const forgeReq = shared("forge.refreshReq") ?? 0;
    if (forgeReq && forgeReq !== this.lastForgeReq) {
      this.lastForgeReq = forgeReq;
      if (!checking()) this.syncForge(cx);
    } else if (!checking() && machineOn(shared("space-folders.machine")) !== this.forgeOn) {
      this.syncForge(cx);
    }

    const activeAgent = this.focusedAgentInfo();
    if (activeAgent && activeAgent.term !== this.lastCtxTerm) {
      this.lastCtxTerm = activeAgent.term;
      if (!checking()) cx.spawn(async (cx) => this.readContext(activeAgent, cx));
    } else if (!activeAgent) {
      this.lastCtxTerm = null;
    }

    const mreq = shared("media.cmdReq");
    if (mreq && mreq.n !== this.lastMediaReq) {
      this.lastMediaReq = mreq.n;
      const m = shared("media.state");
      if (m && !checking()) {
        cx.spawn(async (cx) => {
          await sendCommand(exec, m.bus, mreq.cmd, mreq.arg).catch(() => null);
          await this.pollMedia(cx);
        });
      }
    }

    const t = theme();
    const space = spaces().find((s) => s.active);
    const allPanes = panes();
    const spaceTabIds = new Set((space?.tabs ?? []).map((tb) => tb.id));
    const spaceCwd = allPanes.find((p) => spaceTabIds.has(p.tab) && p.cwd)?.cwd || space?.folder || null;
    const spaceOn = space?.machine ?? null;
    let branch = space?.branch || allPanes.find((p) => spaceTabIds.has(p.tab) && p.branch)?.branch || null;
    if (branch && spaceCwd) {
      this.branchByKey[`${spaceOn ?? ""}:${spaceCwd}`] = branch;
    } else if (!branch && spaceCwd) {
      branch = this.resolveBranch(spaceCwd, spaceOn, cx);
    }
    const repoSlug = spaceCwd ? this.resolveRepoSlug(spaceCwd, spaceOn, cx) : null;
    const forgeState = shared("forge.state");
    const branchPr = repoSlug && branch ? forgeState?.byBranch?.[`${repoSlug}::${branch}`] ?? null : null;
    const activeProf = shared("space-folders.profile") || null;
    const prSummary = (() => {
      const { total, mine, review, failingCi, changesRequested, configured } = prTotals(forgeState, activeProf);
      return { total, mine, review, alert: failingCi > 0 || changesRequested > 0, configured };
    })();
    // The PR pin of the rail Git item and the PRs chip: published only when it changed (dg-prs and dg-nav read it).
    const prCount = JSON.stringify(prAttention(forgeState, activeProf));
    if (prCount !== this.prCountJson) {
      this.prCountJson = prCount;
      setShared("prs.count", JSON.parse(prCount));
    }
    const nav = shared("nav.view");
    const prsPanelOpen = nav?.side === "prs" && !nav?.collapsed;
    const list = agentsOn(agents(), shared("space-folders.machine"));
    const needs = list.filter((a) => a.status === "blocked").length;
    const usageOn = machineOn(shared("space-folders.machine"));
    const rawData = shared("usage.data");
    const usageStale = (rawData?.machine ?? "") !== (usageOn ?? "");
    if (usageStale && !this.refreshing && !checking()) cx.spawn(async (cx) => this.refresh(cx));
    const data = usageStale ? undefined : rawData;
    const live = shared("usage.settings");
    if (live) Object.assign(cfg, live);
    const isOpen = Boolean(shared("usage.open"));
    this.mediaCmdRef = (c) => ((this.dbg = "cmd " + c), setShared("media.cmdReq", { cmd: c, arg: null, n: Date.now() }));
    const media = shared("media.state");
    const sys = shared("sys.stats");
    const label = (icon, text) => h_flex().gap(6).items_center().child(svg(`mods/workspace-chrome/${icon}.svg`).size(13)).child(text);

    return h_flex()
      .size_full()
      .px(14)
      .gap(16)
      .items_center()
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .text_size(11.8)
      .text_color(t.muted)
      .when(cfg.showComputer, (el) => el.child(label(space?.machine ? "server" : "monitor", space?.machine ?? "This computer")))
      .when(cfg.showBranch && Boolean(branch), (el) => el.child(label("branch", branch)))
      .when(cfg.showBranch && Boolean(branchPr), (el) => {
        const ciMark = branchPr.ciState === "failure" ? "✕ CI" : branchPr.ciState === "success" ? "✓ CI" : branchPr.ciState === "pending" ? "● CI" : null;
        const ciCol = branchPr.ciState === "failure" ? t.ansi1 : branchPr.ciState === "success" ? t.ansi2 : branchPr.ciState === "pending" ? t.working : t.dim;
        const revCol = branchPr.reviewState === "changes_requested" ? t.ansi1 : branchPr.reviewState === "approved" ? t.ansi2 : t.muted;
        const revMark = branchPr.reviewState === "changes_requested" ? "! chg" : branchPr.approvals > 0 ? `✓ ${branchPr.approvals}` : null;
        return el.child(
          h_flex()
            .id("status-branch-pr")
            .px(6)
            .py(1)
            .gap(5)
            .items_center()
            .rounded(5)
            .bg(t.raised)
            .border_1()
            .border_color(t.border)
            .cursor_pointer()
            .tooltip(`${branchPr.title} — click to inspect PR`)
            .hover((s) => s.bg(t.hover).text_color(t.foreground))
            .on_click(() => {
              setShared("forge.focusPrKey", { key: branchPr.key, seq: Date.now() });
              run("dg-nav.view:prs");
            })
            .child(div().font_medium().text_color(t.foreground).child(`#${branchPr.number}`))
            .when(Boolean(ciMark), (e2) => e2.child(div().text_color(ciCol).child(ciMark)))
            .when(Boolean(revMark), (e2) => e2.child(div().text_color(revCol).child(revMark))),
        );
      })
      .when(cfg.showAgents, (el) => el.child(
        h_flex()
          .gap(6)
          .items_center()
          .child(div().size(6).rounded(3).bg(t.dim))
          .child(`${list.length} agents`)
          .when(needs > 0, (e2) => e2.child(div().text_color(t.blocked).child(`· ${needs} needs you`))),
      ))
      .when(cfg.showUsage, (el) => el.child(
        Popup.new("usage-popup", usageSeg.pill({ data, agent: activeAgent, ctx: this.ctxByTerm[activeAgent?.term], loading: shared("usage.loading") || usageStale, open: isOpen }, t, usageUi)
          .on_mouse_move((e) => {
            this.pillRect = e.bounds;
          })
          .on_hover((hovered, cx) => {
            setShared("usage.pillHovered", hovered);
            if (hovered) {
              this.openCard(cx);
              if (!data?.updatedAt || Date.now() - data.updatedAt > 60000) {
                cx.spawn(async (cx) => this.refresh(cx));
              }
            } else if (!shared("usage.pinned")) {
              cx.timer.after(260, () => {
                if (!shared("usage.pillHovered") && !shared("usage.cardHovered") && !shared("usage.pinned")) {
                  this.closeCard();
                }
              });
            }
          })
          .on_click((_e, cx) => {
            if (!shared("usage.open")) {
              setShared("usage.pinned", true);
              this.openCard(cx);
            } else if (shared("usage.pinned")) {
              this.closeCard();
            } else {
              setShared("usage.pinned", true);
            }
          }))
          .anchor("top_center")
          .when(isOpen, (el) =>
            el.content(
              usageCard({
                t,
                data: data ?? {},
                pinned: Boolean(shared("usage.pinned")),
                loading: Boolean(shared("usage.loading")) || usageStale,
                onHover: (hovered, cx) => {
                  setShared("usage.cardHovered", hovered);
                  if (!hovered && !shared("usage.pinned")) {
                    cx.timer.after(260, () => {
                      if (!shared("usage.cardHovered") && !shared("usage.pillHovered") && !shared("usage.pinned")) this.closeCard();
                    });
                  }
                },
                onMove: (e) => {
                  this.cardRect = e.bounds;
                },
                onRefresh: () => setShared("usage.refreshReq", Date.now()),
                onDismiss: () => this.closeCard(),
              }),
            ),
          ),
      ))
      .when(cfg.showPrs, (el) => el.child(
        h_flex()
          .id("status-prs")
          .px(7)
          .py(2)
          .gap(5)
          .items_center()
          .rounded(5)
          .cursor_pointer()
          .when(prsPanelOpen, (el) => el.bg(t.selected))
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .tooltip("Open Pull Requests")
          .on_click(() => run("dg-nav.view:prs"))
          .child(
            div().size(6).rounded(3).bg(
              shared("forge.loading")
                ? t.working
                : prSummary.alert
                  ? t.ansi1
                  : prSummary.review > 0
                    ? t.blocked
                    : prSummary.configured
                      ? t.ansi2
                      : t.dim,
            ),
          )
          .child("PRs")
          .when(prSummary.total > 0, (el) =>
            el.child(
              div().text_color(prSummary.alert ? t.ansi1 : t.foreground).child(
                prSummary.review > 0 ? `${prSummary.mine} · ${prSummary.review} rev` : String(prSummary.total),
              ),
            ),
          ),
      ))
      .when(cfg.showSystem && Boolean(sys) && (SEGMENTS.some((seg) => cfg[seg.key]) || cfg.showHerdr || cfg.showDisk || cfg.showNet), (el) => el.child(this.sysPill(sys, t)))
      .child(div().flex_1())
      .when(cfg.showMedia && Boolean(media), (el) => el.child(this.mediaPill(media, t)))
      .child(div().id("palette").text_color(t.dim).cursor_pointer().on_click(() => run("app.palette")).child(this.hint()));
  }
}
