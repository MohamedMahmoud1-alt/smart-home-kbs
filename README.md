# Smart Home Diagnostics — Troubleshooting Expert System

![Smart Home Diagnostics app](smart-home-kbs.png)

A rule-based expert system for diagnosing smart home device problems: fuzzy-logic
sensor preprocessing, two independently-computed confidence models (MYCIN
certainty factors and a naive-Bayes posterior), and a hypothesis-aware conflict
resolution step — rebuilt from an earlier Python/Jupyter prototype into a
TypeScript/Next.js web app.

**Live demo:** https://smart-home-kbs.vercel.app

## Why this exists

This started as a Jupyter notebook using \\\`experta\\\` (a lightly-maintained Python
rule-engine library). Three rounds of critical review found real problems, fixed
in order:

1. A "fuzzy logic" system that was actually crisp if/elif classification; a
 certainty-factor combination that was never exercised by any example; a
 conflict-resolution step that silently merged unrelated diagnoses into one
 confidence number; salience values that were computed but had no effect on
 any output. → Fixed in the TypeScript rebuild (see "core design decisions"
 below).
2. The knowledge base was thin (10 rules); certainty factors aren't a
 probabilistically coherent framework and that was only ever *documented* as
 a limitation, not addressed; there were no tests driving the real UI. →
 Fixed in this version: the KB is now 18 rules across 15 distinct root
 causes, a real naive-Bayes confidence model runs alongside the MYCIN one,
 and there are real React Testing Library integration tests plus a Playwright
 E2E suite.

## Architecture

\\\`\\\`\\\`
data/
 knowledge-base.json # The rules + Bayesian priors. Edit this to change diagnoses — no code changes needed.
 device-profiles.json # Which symptoms apply to which device, and their UI labels/ranges.

src/lib/
 fuzzy.ts # Real fuzzy membership functions (partition-of-unity, triangular/trapezoidal)
 cf.ts # MYCIN certainty-factor combination formula (confirming + disconfirming)
 bayesian.ts # Naive-Bayes log-odds posterior — an actual probabilistic alternative to cf.ts
 types.ts # Shared types + zod schemas that validate the two JSON files above
 knowledgeBase.ts # Loads + validates knowledge-base.json (rules + priors)
 deviceProfiles.ts # Loads + validates device-profiles.json (cross-references symptom ids)
 engine.ts # Forward-chaining rule matcher (fires every rule whose conditions clear CF > 0.5)
 consolidate.ts # Groups fired rules by hypothesis, computes both confidence models, ranks results
 diagnose.ts # Wires the above into one function: raw input -> fuzzified facts -> report
 presets.ts # One-click example scenarios used in the UI and referenced by the tests

src/app/
 page.tsx # The worksheet + report UI (client component)
 api/diagnose/route.ts # POST endpoint — validates input, runs diagnose(), returns JSON

tests/ # vitest — 63 tests: fuzzy logic, CF combination, the Bayesian model,
 # the engine (incl. the full expanded KB), ranking, schema validation,
 # and RTL integration tests driving the real page component
e2e/ # Playwright — real-browser tests against a real running server (see below)
\\\`\\\`\\\`

### Core design decisions this rebuild is built around

**1. Rules are grouped by \\\`hypothesis\\\` (the actual root cause), never by the
looser \\\`category\\\`.** Two rules can share a category ("network") while being
completely unrelated diagnoses (a gateway outage vs. unrelated congestion) —
merging their confidences into one number was a real bug in an earlier
version. CF combination only ever happens when two *different* rules
independently support the *same* hypothesis — e.g. a raw signal-strength
reading and a separate user report both concluding "weak signal", or a signal
reading and a reported interference source both concluding "intermittent
connection". See \\\`RULE_WEAK_SIGNAL_SENSOR\\\`/\\\`RULE_WEAK_SIGNAL_USER_REPORT\\\` and
\\\`RULE_FAIR_SIGNAL\\\`/\\\`RULE_WIFI_INTERFERENCE\\\` in \\\`data/knowledge-base.json\\\`, and
the corresponding presets in the running app, for this actually happening —
twice, on two different hypotheses, so it isn't a cherry-picked single case.

**2. Two independently-computed confidence models, shown side by side.**
\\\`combinedCf\\\` (MYCIN) and \\\`bayesianCf\\\` (naive-Bayes log-odds posterior, see
\\\`bayesian.ts\\\`) are computed from the *same* fired rules but combined with
genuinely different math, and both are visible in every finding — not
because one is "the real answer" and the other decoration, but because they
often disagree (e.g. a rare-but-plausible hypothesis gets a high MYCIN CF but
a modest Bayesian posterior, because the Bayesian model accounts for how
uncommon that root cause is in general and MYCIN has no notion of a base
rate at all). Ranking (\\\`rankHypotheses\\\` in \\\`consolidate.ts\\\`) still uses the
MYCIN number — see the comment there for why that's a deliberate, not
accidental, choice.

## Running locally

\\\`\\\`\\\`bash
npm install
npm run dev # http://localhost:3000
npm test # 63 tests, ~4s
npm run lint
npm run build

# Real-browser E2E (needs a one-time browser download, ~90s):
npx playwright install chromium
npm run test:e2e
\\\`\\\`\\\`

## Deploying

1. Push this repo to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new), import the repo. Vercel
 auto-detects Next.js — no configuration needed. Click Deploy.
3. Every push to \\\`main\\\` redeploys automatically; every PR gets a preview URL.

\\\`.github/workflows/ci.yml\\\` runs two jobs on every push and PR, independent of
Vercel's own build: \\\`test\\\` (lint + the 63-test vitest suite + a production
build) and \\\`e2e\\\` (installs a real Chromium and runs the Playwright suite in
\\\`e2e/\\\` against a real \\\`next start\\\` server).

## Editing the knowledge base without touching code

\\\`data/knowledge-base.json\\\` is real data, not embedded in the engine. Each rule:

\\\`\\\`\\\`json
{
 "id": "RULE_POWER_OFF",
 "hypothesis": "power_off",
 "category": "power",
 "kind": "confirming",
 "combo": ["power:off"],
 "diagnosis": "The physical wall switch controlling the device is turned off.",
 "action": "Turn the physical switch ON to enable smart control.",
 "baseCf": 0.95,
 "likelihoodRatio": 19.0,
 "evidenceLabel": "Power sensor"
}
\\\`\\\`\\\`

Plus a top-level \\\`"priors"\\\` map giving every hypothesis a prior probability,
used only by the Bayesian model. Add a rule, change a diagnosis, adjust a
\\\`baseCf\\\` or \\\`likelihoodRatio\\\` — no code changes. The schema in \\\`src/lib/types.ts\\\`
validates the file on load and throws a specific, actionable error (not a
crash) if something doesn't fit — e.g. a confirming rule missing a
\\\`hypothesis\\\`, a hypothesis with rules but no prior, a prior with no matching
rule, or a device profile in \\\`device-profiles.json\\\` pointing at a symptom id
that doesn't exist.

## The Bayesian model, precisely

\\\`bayesian.ts\\\` implements naive-Bayes log-odds updating:

\\\`\\\`\\\`
priorLogOdds = ln(p0 / (1 - p0))
posteriorLogOdds = priorLogOdds + Σ weight_i · ln(likelihoodRatio_i)
posteriorProbability = 1 / (1 + e^(-posteriorLogOdds))
\\\`\\\`\\\`

\\\`likelihoodRatio\\\` per rule is \\\`P(evidence | hypothesis) / P(evidence | not
hypothesis)\\\`, derived from each rule's \\\`baseCf\\\` via \\\`baseCf / (1 - baseCf)\\\`
for consistency with the MYCIN numbers already in the KB. \\\`weight\\\` is the
fuzzy/user-declared certainty of the evidence itself — soft evidence dampens
the update rather than being all-or-nothing, which is a linear approximation
to proper Jeffrey conditionalization, not a full derivation of it (flagged
explicitly in the module's own docstring — this file exists specifically to
stop documenting the CF-isn't-Bayesian gap and instead do something about it,
so it doesn't get to make an unflagged claim of its own in the process).
Disconfirming evidence is just a contribution with \\\`likelihoodRatio < 1\\\` — no
special negative-number case needed, unlike the MYCIN model.

**The independence assumption is real and often false.** "Weak signal
sensor reading" and "user believes they're far from the router" are
correlated, not independent — naive Bayes assumes otherwise, which is the
same simplification every naive-Bayes classifier makes. This is a legitimate,
well-understood approximation, not a claim of exact joint-probability
correctness.

## Honest limitations

Being direct about what this still is and isn't. Two earlier rounds of review
found real gaps that had gone unaddressed or, in one case, *undisclosed* in
this very section — this list is an attempt not to repeat that pattern a
third time:

- **Fuzzification, not a full fuzzy inference system.** \\\`fuzzy.ts\\\` implements
 real overlapping membership functions, but there's no Mamdani/Sugeno-style
 rule aggregation + defuzzification pipeline. Membership degree is fed
 directly into the engine as evidence weight.
- **The Bayesian model uses a naive independence assumption** (see above) and
 hand-derived likelihood ratios (from \\\`baseCf\\\`, not fit from real failure-rate
 data), and its soft-evidence weighting is a linear approximation, not a
 rigorous derivation. It is a genuine, working, tested alternative to MYCIN
 CF — not a claim of textbook-exact probabilistic correctness.
- **Priors are estimates, not measured base rates.** The \\\`priors\\\` map in
 \\\`knowledge-base.json\\\` (e.g. "battery issues happen 12% of the time") is a
 reasonable engineering guess, not derived from real device telemetry.
- **Salience only ever breaks near-ties.** It's computed from rule specificity
 (\\\`5 + number of conditions\\\`) and only changes the ranking order when two
 hypotheses land within 0.03 of each other in MYCIN confidence
 (\\\`TIE_EPSILON\\\` in \\\`consolidate.ts\\\`). That epsilon is a chosen constant, not
 derived from anything.
- **The knowledge base, while larger (18 rules / 15 hypotheses), is still
 small** next to real-world smart-home failure modes. Scaling it further is
 editorial work (more JSON entries), not architectural work.
- **Fuzzy breakpoints are hand-picked, not calibrated** against measured
 device data (−85/−65/−45 dBm, 35/55/75°C).
- **No persistence.** Every request is stateless; no history, no accounts, no
 database.
- **E2E coverage is real but was not run in every environment this project
 was built in.** The Playwright suite in \\\`e2e/\\\` drives an actual Chromium
 browser against a real running server over real HTTP — it is not a mock.
 It downloads its browser binary from \\\`cdn.playwright.dev\\\`; the sandboxed
 environment this project was originally built in blocks that domain (a
 network egress allowlist, confirmed by an actual failed install attempt,
 not assumed), so the E2E suite could not be executed there. It runs for
 real in \\\`.github/workflows/ci.yml\\\` on GitHub Actions, which has normal
 internet access, and will run locally for anyone with an unrestricted
 connection. The RTL integration tests in \\\`tests/page.test.tsx\\\` (which *were*
 run and verified) cover the same user flows at the component level as a
 partial substitute, but they don't exercise real Next.js routing or a real
 browser.
- **The API route has no auth or rate limiting.** Fine for a demo/portfolio
 deployment; not fine to expose as-is for anything with real traffic.

## Credits

Rule-engine design pattern (facts, forward chaining, salience) inspired by
classic production-rule systems (OPS5/CLIPS-style conflict resolution), MYCIN
(certainty factors), and naive-Bayes classification (log-odds evidence
combination). Originally prototyped in Python with \\\`experta\\\`; this version has
no Python dependency.

## Team

A Knowledge-Based Systems course project by:

- Abdallah Abdelraheem
- Moaz Reda
- Mahmoud Ahmed Arafa
- Mohamed Mahmoud Salem
- Antoine Gamil
- Youssef Samer Hamdy
