// What the PRs need from the person, from the shared "forge.state" (written by dg-prs' forge helper). Pure; the status bar calls it
// in render and publishes `prs.count`. The per-PR rules are the helper's (forge-helper.py): review = isReviewRequested && !isMine,
// failingCi = ciState "failure", changesRequested = reviewState "changes_requested".

const num = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

// Totals of the profile's summary when `summaryByProfile[profile]` exists, else the sum over all profiles. Absent summary: zeros.
export function prTotals(forgeState, profile = null) {
  const by = forgeState?.summaryByProfile;
  const zero = { total: 0, mine: 0, review: 0, failingCi: 0, changesRequested: 0, configured: false };
  if (!by || typeof by !== "object") return zero;
  if (profile && by[profile]) {
    const s = by[profile];
    return { total: num(s.total), mine: num(s.mine), review: num(s.review), failingCi: num(s.failingCi), changesRequested: num(s.changesRequested), configured: Boolean(s.configured) };
  }
  const out = { ...zero };
  for (const s of Object.values(by)) {
    out.total += num(s?.total);
    out.mine += num(s?.mine);
    out.review += num(s?.review);
    out.failingCi += num(s?.failingCi);
    out.changesRequested += num(s?.changesRequested);
    if (s?.configured) out.configured = true;
  }
  return out;
}

// {attention, total, review, failingCi, changesRequested}. `attention` = the distinct PRs with any of the three, so a PR with failing CI and
// changes requested counts once. Without `forgeState.prs` it is the largest of the three totals (a lower bound that is above 0
// exactly when any total is).
export function prAttention(forgeState, profile = null) {
  const { total, review, failingCi, changesRequested } = prTotals(forgeState, profile);
  let attention = Math.max(review, failingCi, changesRequested);
  if (Array.isArray(forgeState?.prs)) {
    const scoped = profile && forgeState.summaryByProfile?.[profile] ? forgeState.prs.filter((p) => p?.profileId === profile) : forgeState.prs;
    attention = scoped.filter((p) => (p?.isReviewRequested && !p?.isMine) || p?.ciState === "failure" || p?.reviewState === "changes_requested").length;
  }
  return { attention, total, review, failingCi, changesRequested };
}
