// Docked right-side Pull Requests panel (GitHub & Bitbucket) + Profiles dialog host.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Scrollbar } from "gpui-base";
import { appHome, checking, exec as hostExec, focused, openOverlay, panes, readTextFile, run, setShared, shared, spaces, theme, window } from "herdr";
import { formatRelTime, renderDetailView } from "./detail-view.js";
import { profilesOf, forgeFor } from "./space-match.js";
import { pythonRunner, onOf } from "./machine-io.js";
import { WC, panel, header, iconButton, segmented, pill, meta, tag, caption, emptyState, button, cardRow, field } from "./look.js";
import { normalizeRemoteSlug, discoverRepoRoots, repoName } from "./repos.js";
import { limited, isBusy } from "./exec-limit.js";
import { gitChipOptions } from "./git-chips.js";
const exec = limited(hostExec, { max: 3 });

const DEFAULT_PROFILES = [
  { id: "personal", name: "Personal" },
  { id: "work", name: "Work" },
];

export default class PrsPanel extends View {
  init(_props, cx) {
    this.offSleep = exec.useSleep((ms) => cx.sleep(ms));
    this.tab = "all"; // "mine" | "review" | "all"
    this.selectedKey = null;
    this.detailCache = {};
    this.detailLoading = false;
    // A jump request left in the persisted shared state by an earlier session is not replayed; a fresh one (under 15 s) is.
    const fr = shared("forge.focusPrKey");
    this.lastFocusSeq = fr?.seq && Date.now() - fr.seq > 15000 ? fr.seq : 0;
    this.sessionRepos = []; // repos of the workspace: [{ root, name, repoSlug, branch }]
    this.sessionKey = null;
    this.sessionLoading = false;
    this.repoFilter = null; // repoSlug or null (all)
    this.copiedField = null;
    this.wtBusy = false;
    this.wtStatus = null;
    this.showAgentPicker = false;
    this.showDescription = false;
    this.searchQuery = "";

    this.searchInput = InputState.new({ placeholder: "Filter PRs…" });
    this.searchInput.on("change", (_e, cx) => {
      this.searchQuery = this.searchInput.value().trim().toLowerCase();
      cx.notify();
    });
    cx.timer.every(10000, (cx) => { if (window()?.active !== false) this.refreshSession(cx, true); });
  }

  close() { this.offSleep?.(); }

  // A click on the Git chip row: PRs is this panel; Changes and History are dg-changes' modes, asked through dg-changes.ask, then the rail shows that panel.
  pickGitChip(value) {
    if (value === "prs") return;
    setShared("dg-changes.ask", value === "history" ? { mode: "history", at: Date.now() } : { mode: "changes", at: Date.now() });
    run("dg-nav.view:changes");
  }

  profileList() {
    return profilesOf(shared("space-folders"), shared("space-folders.machine"), DEFAULT_PROFILES);
  }

  activeSpaceProfile() {
    const p = shared("space-folders.profile");
    return p && this.profileList().some((x) => x.id === p) ? p : null;
  }

  // The profile filter is owned by the Spaces list (All / Personal / Work); no local override.
  effectiveProfile() {
    return this.activeSpaceProfile();
  }

  openProfilesModal(selectId) {
    openOverlay({
      mod: "dg-settings",
      kind: "dialog",
      width: 900,
      height: 640,
      props: { section: "git", selectProfile: selectId ?? this.activeSpaceProfile() },
    });
  }

  loadDetail(pr, cx) {
    if (!pr || checking() || this.detailLoading) return;
    const on = onOf(shared("space-folders.machine"));
    const ckey = `${on ?? ""}|${pr.key}`;
    if (this.detailCache[ckey]?.ok) return;
    this.detailLoading = true;
    const helper = `${appHome()}/mods/dg-prs/forge-helper.py`;
    cx.spawn(async (cx) => {
      try {
        const run = await pythonRunner(exec, readTextFile, on, helper, (this.helpers ??= {}));
        const res = await run([
          "detail",
          "--profile", pr.profileId,
          "--provider", pr.provider,
          "--repo", pr.repo,
          "--number", String(pr.number),
        ]);
        if (res.code !== 0) throw new Error(res.stderr || "detail failed");
        this.detailCache[ckey] = JSON.parse(res.stdout);
      } catch (e) {
        this.detailCache[ckey] = { ok: false, error: String(e) };
      } finally {
        this.detailLoading = false;
        cx.notify();
      }
    });
  }

  focusLocation() {
    const space = spaces().find((s) => s.active);
    const f = focused();
    const allPanes = panes();
    const pane = f?.pane ? allPanes.find((p) => p.pane === f.pane) : null;
    const spaceTabIds = new Set((space?.tabs ?? []).map((t) => t.id));
    const cwd = pane?.cwd || f?.cwd || allPanes.find((p) => spaceTabIds.has(p.tab) && p.cwd)?.cwd || space?.folder || null;
    return { cwd, folder: space?.folder ?? null, on: space?.machine ?? null };
  }

  // Every repo of the workspace with its current branch (one entry for a single-repo space).
  // Re-reads on a focus/folder change and on the 10 s timer, because branches move.
  refreshSession(cx, force = false) {
    if (checking() || this.sessionLoading) return;
    const { cwd, folder, on } = this.focusLocation();
    if (!cwd) return;
    const key = JSON.stringify([cwd, folder, on]);
    if (!force && key === this.sessionKey) return;
    this.sessionKey = key;
    this.sessionLoading = true;
    const git = (root, args) => exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args], { cwd: root, on });
    cx.spawn(async (cx) => {
      try {
        const roots = await discoverRepoRoots(exec, { cwd, folder, on });
        const list = await Promise.all(
          roots.map(async (root) => {
            const [url, br] = await Promise.all([git(root, ["config", "--get", "remote.origin.url"]), git(root, ["rev-parse", "--abbrev-ref", "HEAD"])]);
            return {
              root,
              name: repoName(root),
              repoSlug: url.code === 0 ? normalizeRemoteSlug(url.stdout) : null,
              branch: br.code === 0 ? br.stdout.trim() || null : null,
            };
          }),
        );
        if (this.sessionKey === key) this.sessionRepos = list;
      } catch (e) {
        if (this.sessionKey === key && !isBusy(e)) this.sessionRepos = [];
      } finally {
        this.sessionLoading = false;
        cx.notify();
      }
    });
  }

  renderPrCard(pr, t, showProfilePill, isActiveBranch, cx) {
    const ciColor = pr.ciState === "failure" ? t.ansi1 : pr.ciState === "success" ? t.ansi2 : pr.ciState === "pending" ? t.working : t.dim;
    const ciMark = pr.ciState === "failure" ? "✕ CI" : pr.ciState === "success" ? "✓ CI" : pr.ciState === "pending" ? "● CI" : null;
    const revColor = pr.reviewState === "changes_requested" ? t.ansi1 : pr.reviewState === "approved" ? t.ansi2 : t.blocked;
    const revText = pr.reviewState === "changes_requested"
      ? "! Changes"
      : pr.reviewState === "approved"
        ? `✓ ${pr.approvals}`
        : pr.isReviewRequested
          ? "Review you"
          : "Pending";
    const profName = this.profileList().find((x) => x.id === pr.profileId)?.name ?? pr.profileId;

    return cardRow(t, `pr-row-${pr.key}`, { col: true })
      .gap(5)
      .cursor_pointer()
      .when(isActiveBranch, (el) => el.border_color(t.accent).bg(t.selected))
      .on_click((_e, cx) => {
        this.selectedKey = pr.key;
        this.showAgentPicker = false;
        this.showDescription = false;
        this.loadDetail(pr, cx);
        cx.notify();
      })
      // Row 1: provider icon, repo #num, badges, time
      .child(
        h_flex()
          .gap(6)
          .items_center()
          .child(svg(`mods/dg-prs/${pr.provider}.svg`).size(12).flex_none().text_color(t.muted))
          .child(div().min_w(0).truncate().text_size(11).font_medium().text_color(t.muted).child(`${pr.repoShort} #${pr.number}`))
          .when(pr.draft, (el) => el.child(meta(t, null, "Draft")))
          .when(showProfilePill, (el) => el.child(meta(t, null, profName)))
          .child(div().flex_1())
          .child(div().flex_none().text_size(10.5).text_color(t.dim).child(formatRelTime(pr.updatedAt))),
      )
      // Row 2: title
      .child(div().truncate().text_size(12.5).font_medium().text_color(t.foreground).child(pr.title))
      // Row 3: CI, review, conflicts, comments/tasks, diffstats
      .child(
        h_flex()
          .gap(5)
          .flex_wrap()
          .items_center()
          .when(Boolean(ciMark), (el) => el.child(tag(t, ciMark, ciColor)))
          .child(tag(t, revText, revColor))
          .when(pr.conflicts === true, (el) => el.child(tag(t, "Conflict", t.ansi1)))
          .when(pr.commentCount > 0 || pr.unresolvedCount > 0, (el) =>
            el.child(
              div()
                .text_size(10.5)
                .text_color(pr.unresolvedCount > 0 ? t.blocked : t.dim)
                .child(pr.unresolvedCount > 0 ? `☐ ${pr.unresolvedCount} · ${pr.commentCount} cmt` : `${pr.commentCount} cmt`),
            ),
          )
          .child(div().flex_1())
          .when(pr.additions > 0 || pr.deletions > 0, (el) =>
            el.child(
              h_flex()
                .gap(4)
                .text_size(10.5)
                .child(div().text_color(t.ansi2).child(`+${pr.additions}`))
                .child(div().text_color(t.ansi1).child(`−${pr.deletions}`)),
            ),
          ),
      );
  }

  render(cx) {
    const t = theme();
    const sel = shared("space-folders.machine");
    const fs0 = forgeFor(shared("forge.state"), sel);
    const state = fs0 ?? {};
    const loading = Boolean(shared("forge.loading")) || !fs0;
    const allPrs = state.prs ?? [];

    // Handle jump requests from status bar, space-folders, changes-tabs, or notifications
    const focusReq = shared("forge.focusPrKey");
    if (focusReq?.seq && focusReq.seq > this.lastFocusSeq) {
      this.lastFocusSeq = focusReq.seq;
      if (focusReq.key) {
        const target = allPrs.find((p) => p.key === focusReq.key);
        this.selectedKey = focusReq.key;
        this.showAgentPicker = false;
        this.showDescription = false;
        if (target && !checking()) this.loadDetail(target, cx);
      }
    }

    const activeProf = this.activeSpaceProfile();
    const effectiveProf = this.effectiveProfile();
    const profiles = this.profileList();
    const activeProfName = effectiveProf ? (profiles.find((p) => p.id === effectiveProf)?.name ?? effectiveProf) : "All";
    const configured = state.configuredProfiles ?? [];
    const inScopeConfigured = effectiveProf ? configured.includes(effectiveProf) : configured.length > 0;

    const scopedPrs = effectiveProf ? allPrs.filter((p) => p.profileId === effectiveProf) : allPrs;
    const mineCount = scopedPrs.filter((p) => p.isMine).length;
    const revCount = scopedPrs.filter((p) => p.isReviewRequested && !p.isMine).length;

    this.refreshSession(cx);
    const sessionRepos = this.sessionRepos;
    const multiRepo = sessionRepos.length > 1;
    if (this.repoFilter && !sessionRepos.some((r) => r.repoSlug === this.repoFilter)) this.repoFilter = null;
    // One PR per repo whose current branch has one open (a card that touches 3 repos shows 3 PRs here).
    const activeKeys = new Set(
      sessionRepos.map((r) => (r.repoSlug && r.branch ? state.byBranch?.[`${r.repoSlug}::${r.branch}`]?.key ?? null : null)).filter(Boolean),
    );
    const prSlug = (p) => `${p.provider}:${String(p.repo ?? "").toLowerCase()}`;

    const filtered = scopedPrs.filter((p) => {
      if (this.tab === "mine" && !p.isMine) return false;
      if (this.tab === "review" && !(p.isReviewRequested && !p.isMine)) return false;
      if (this.repoFilter && prSlug(p) !== this.repoFilter) return false;
      if (this.searchQuery) {
        const hay = `${p.title} ${p.repo} ${p.sourceBranch} ${p.author} #${p.number}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) return false;
      }
      return true;
    });

    const activeBranchPrs = allPrs.filter((p) => activeKeys.has(p.key) && (!this.repoFilter || prSlug(p) === this.repoFilter));
    const restPrs = filtered.filter((p) => !activeKeys.has(p.key));
    const selectedPr = this.selectedKey ? allPrs.find((p) => p.key === this.selectedKey) ?? null : null;

    const scopedErrors = Object.entries(state.errors ?? {}).filter(([k]) => !effectiveProf || k.startsWith(`${effectiveProf}:`));

    return panel(t, { id: "prs-panel" })
      .text_color(t.foreground)
      .text_size(13)
      .when(Boolean(shared("nav.view")), (el) => el.child(
        h_flex().flex_none().flex_wrap().px(14).pt(10).pb(10).child(
          segmented(t, "git-chips", gitChipOptions({ prs: shared("prs.count")?.attention ?? 0 }), "prs", (v) => this.pickGitChip(v)),
        ),
      ))
      .child(
        header(t, {
          icon: "mods/dg-prs/pull-request.svg",
          title: "PRs",
          subtitle: `${activeProfName} · ${scopedPrs.length} open`,
          right: [
            iconButton(t, "prs-refresh", loading ? WC + "spinner.svg" : "↻", "Refresh PRs", () => setShared("forge.refreshReq", Date.now()), { color: loading ? t.working : null, spin: loading ? 900 : 0 }),
            iconButton(t, "prs-settings", WC + "settings.svg", "Configure profiles & GitHub/Bitbucket", () => this.openProfilesModal(activeProf)),
          ],
        }),
      )
      // Detail view or List view
      .when(Boolean(selectedPr), (el) =>
        el.child(renderDetailView(this, selectedPr, this.detailCache[`${onOf(shared("space-folders.machine")) ?? ""}|${selectedPr.key}`] ?? null, t, cx)),
      )
      .when(!selectedPr, (el) =>
        el
          // Filter tabs & search
          .child(
            v_flex()
              .flex_none()
              .px(14)
              .pt(10)
              .pb(10)
              .gap(8)
              .border_b(1)
              .border_color(t.border)
              .child(
                segmented(t, "prs-tab", [
                  { value: "all", label: "All", count: scopedPrs.length },
                  { value: "mine", label: "Mine", count: mineCount },
                  { value: "review", label: "Review", id: "prs-tab-rev", count: revCount },
                ], this.tab, (v, cx) => { this.tab = v; cx.notify(); }),
              )
              .when(multiRepo, (e2) =>
                e2.child(
                  h_flex()
                    .gap(6)
                    .flex_wrap()
                    .child(pill(t, "prs-repo-all", "All repos", !this.repoFilter, (cx) => { this.repoFilter = null; cx.notify(); }))
                    .children(
                      sessionRepos
                        .filter((r) => r.repoSlug)
                        .map((r) => pill(t, `prs-repo-${r.root}`, r.name, this.repoFilter === r.repoSlug, (cx) => { this.repoFilter = this.repoFilter === r.repoSlug ? null : r.repoSlug; cx.notify(); })),
                    ),
                ),
              )
              .child(field(t, WC + "search.svg").child(Input.new(this.searchInput).flex_1().text_size(12).text_color(t.foreground))),
          )
          // Non-blocking error banner
          .when(scopedErrors.length > 0, (e2) =>
            e2.child(
              h_flex()
                .flex_none()
                .px(12)
                .py(8)
                .gap(8)
                .items_center()
                .bg(t.ansi1 + "1a")
                .border_b(1)
                .border_color(t.ansi1 + "44")
                .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.ansi1).child(scopedErrors.map(([k, v]) => `${k}: ${v}`).join(" | ")))
                .child(button(t, "prs-fix-cfg", "Fix config", () => this.openProfilesModal(activeProf), { h: 22 })),
            ),
          )
          // Main scrollable list
          .child(
            div()
              .flex_1()
              .min_h(0)
              .relative()
              .child(
                v_flex()
                  .id("prs-list")
                  .absolute()
                  .inset_0()
                  .overflow_y_scroll()
                  .py(6)
                  .when(Boolean(state.helperError) && filtered.length === 0, (e2) =>
                    e2.child(
                      emptyState(t, {
                        icon: WC + "settings.svg",
                        color: t.ansi1,
                        title: `Pull requests could not load on ${sel || "this computer"}`,
                        hint: `${String(state.helperError)} A remote needs python3 (and gh for GitHub logins).`,
                        action: button(t, "prs-error-cfg", "Configure GitHub / Bitbucket", () => this.openProfilesModal(activeProf), { kind: "primary" }),
                      }),
                    ),
                  )
                  .when(!inScopeConfigured && !state.helperError && filtered.length === 0, (e2) =>
                    e2.child(
                      emptyState(t, {
                        icon: WC + "settings.svg",
                        color: t.accent,
                        title: `No forge accounts enabled for ${activeProfName}${sel ? ` on ${sel}` : ""}`,
                        hint: "Link GitHub or Bitbucket Cloud to your profiles to track open PRs, CI status, reviews, and alerts.",
                        action: button(t, "prs-empty-cfg", "Configure GitHub / Bitbucket", () => this.openProfilesModal(activeProf), { kind: "primary" }),
                      }),
                    ),
                  )
                  .when(inScopeConfigured && filtered.length === 0 && activeBranchPrs.length === 0, (e2) =>
                    e2.child(
                      emptyState(t, {
                        icon: "mods/dg-prs/pull-request.svg",
                        title: loading ? "Syncing pull requests…" : "No matching open pull requests",
                      }),
                    ),
                  )
                  .when(activeBranchPrs.length > 0, (e2) =>
                    e2
                      .child(caption(t, multiRepo ? "ACTIVE BRANCHES" : "ACTIVE BRANCH", activeBranchPrs.length, { px: 12 }).text_color(t.accent))
                      .children(activeBranchPrs.map((pr) => this.renderPrCard(pr, t, !effectiveProf, true, cx))),
                  )
                  .when(activeBranchPrs.length > 0 && restPrs.length > 0, (e2) =>
                    e2.child(caption(t, "OTHER PULL REQUESTS", restPrs.length, { px: 12 })),
                  )
                  .children(restPrs.map((pr) => this.renderPrCard(pr, t, !effectiveProf, false, cx))),
              )
              .child(Scrollbar.vertical("prs-list").absolute().inset_0()),
          )
          // Footer
          .child(
            h_flex()
              .h(26)
              .flex_none()
              .px(12)
              .items_center()
              .justify_between()
              .border_t(1)
              .border_color(t.border)
              .bg(t.chrome)
              .text_size(10.5)
              .text_color(t.dim)
              .child(state.updatedAt ? `Updated ${formatRelTime(state.updatedAt)}` : loading ? "Syncing…" : "Not synced yet")
              .child(`${scopedPrs.length} open`),
          ),
      );
  }
}
