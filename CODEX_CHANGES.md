# CODEX changes — round 4, 2 December 2026

> **Historical record.** This describes the 2 December round-4 local snapshot, before it was committed and deployed. It is not the current verification. For the current release, use the Git commit history, `npm test` and `scripts/smoke.mjs` (see the README's *Verification scope*). The file hashes in [docs/VERIFICATION.json](docs/VERIFICATION.json) belong to that snapshot and no longer match several current files.

## Outcome and release identity

Closed both round-4 MUST FIX items in the writable application artifact and implemented the feasible demo/documentation improvements. This is an **undeployed, uncommitted local release**, based on `56922661c421acebab197eb23d1107e8c8957d6b` plus the working-tree changes identified in [docs/VERIFICATION.json](docs/VERIFICATION.json). Current production parity and live behavior are unverified. No commits, pushes, deployment, registration, terms acceptance, Devpost draft or submission occurred.

At the time, an app-local `SUBMISSION_PACKAGE.md` served as the handoff for this pass. It was later removed from this public repository; the owner's submission package is kept privately, outside the repository. Parent docs are outside the writable workspace and remain unchanged. The old CODEX_CHANGES record was overwritten as requested; earlier results are historical and are not this release's verification.

## Changes made and why

1. **MUST FIX 1 — truthful sample dependency.** Replaced “no internet needed” with: “No live air-quality feed needed; the website and saved sample must still load.” The UI explains that the button resets demo settings. README, handoff and script distinguish API failure from loss of access to the site/sample. No offline app-shell guarantee or new service worker was added.
2. **MUST FIX 2 — coherent handoff.** Restored an app-local submission package, repaired README links, and separated the historical 40-test review/builder browser reports from current independent local results. Every current release-status statement says undeployed, with production parity unverified. Historical screenshots are linked and labelled as earlier assets that may show earlier defects, not current-version proof.
3. **Rank 2 — repeatable demo after exploration.** Explicit demo entry restores Delhi, Standard mode, all five default start times, the first historical day and the parent-notice panel. School name and kids' language stay intact. Ordinary city, refresh and source changes retain the teacher's mode/timetable. Preset changes now synchronize the sample button's pressed state. Existing request tokens prevent a late live response from replacing a newer sample.
4. **Rank 4 — stronger local verification.** Added actual-handler regressions for total network/sample failure, recovery, reset after edits, ordinary setting preservation, exact historical decisions and matching bilingual notice changes, and the late-response race. Extended desktop/phone-width browser assertions for the same reset/story and same-origin sample failure/retry/print safety. The browser assertions are implemented and reviewed, but could not execute in this sandbox. A SHA-256 manifest identifies the local runtime, tests, handoff and historical data; static references/syntax are checked separately.
5. **Rank 5, documentation portion — lead with the decision.** Rewrote the opening and prepared a two-minute script showing historical Delhi PE **08:30 red (361) → 14:00 amber (137)** and both notice updates within 25 seconds. Amber means limited light activity under a prototype policy, not safe air. Shortened the no-runtime-AI explanation. Kept the no-teacher-evaluation disclosure, targets and blank worksheet.

No data, frozen benchmark sets, historical screenshots, dependencies, lockfile, secrets or deployment configuration changed. No sample regeneration, retraining or dataset download occurred. Existing earlier MUST FIX corrections were retained: mixed-plan consistency, missing/invalid coverage, honest indicative-index wording, initial-load guards, keyboard tabs, truthful dates, running freshness/export warnings, invalid-state print safety, dismissal-only copy and recoverable snapshot loading.

## Files touched

| Files | Purpose |
|---|---|
| `index.html`, `js/app.js` | Truthful sample copy, explicit demo reset and pressed-state synchronization |
| `test/app.test.js` | Four new handler integration subtests using the existing DOM substitute |
| `scripts/smoke.mjs` | Desktop/mobile reset, 361→137 notice consistency, sample-file failure/retry and print assertions |
| `README.md`, `SUBMISSION_PACKAGE.md` | Consistent release claims, working handoff links, evidence-first script, human evaluation preparation |
| `docs/REVIEW4_PLAN.md`, `docs/VERIFICATION.json`, `CODEX_CHANGES.md` | Pre-approved plan, source identity/verification scope and this record |

## Tests and verification results

Environment: Node **26.8.2**, npm **11.19.1**. Existing dependencies were present; no install was needed.

| Command/check | Result |
|---|---|
| New handler reset regressions before implementation: `node --test test/app.test.js` | **RED as expected:** two new reset subtests failed because edited times remained; the parent test consequently failed too |
| Targeted handler suite after implementation | **PASS**; reset and failure assertions passed |
| Final `npm test` | **44 passed, 0 failed**, including ten actual-handler subtests; 40-test baseline was the earlier review's result |
| Final `npm run test:coverage` | **44 passed, 0 failed**; production JS **95.67% lines, 88.47% branches, 93.18% functions** |
| JavaScript syntax, HTML assets/anchors, module imports and current Markdown local links | **PASS**, checked with Node `--check` and a local static-artifact preflight; details in manifest |
| `git diff --check` | **PASS** |
| `git diff --exit-code -- data/snapshots.json package-lock.json screenshots` | **PASS**, these baseline assets are unchanged |
| Build | **Not applicable:** `package.json` has no build target. This static ES-module site is served directly; no bundler, compile step or generated distribution exists. Static preflight passed; this is not a claim that an absent build command ran. |
| `npm run serve` | **BLOCKED**, exit 1: localhost socket binding denied, `PermissionError: [Errno 1] Operation not permitted` |
| `npm run test:browser -- http://localhost:48217 /private/tmp/breathe-break-round4-local` | **BLOCKED**, exit 1 before assertions: Chromium macOS `MachPortRendezvousServer` permission denied (1100) |
| Independent code review | **No actionable findings** in code/tests/docs. Browser assertions inspected only. Specialized reviewer role was unavailable (unsupported model); a default review agent completed the read-only review. |

The expected “down” and “network disconnected” warnings come from injected failures and do not indicate failing tests. Coverage describes Node execution, including DOM substitutes, not actual browser layout/permissions, native print, accessibility, teacher usefulness or health effects. `app.js` branch coverage is **78.48%**; aggregate coverage exceeds 80%, which does not establish that every branch is tested. The existing browser suite remains blocked; the complete verification stack cannot honestly be called green in this environment.

The manifest excludes itself to avoid a circular hash. Its content identity covers the listed files only; it is not a deployment ID. Recompute it after any source or handoff edit before relying on it as the tested artifact.

## Ranked improvements and skipped work

| Round-4 rank | Disposition / reason |
|---|---|
| 1. Observe 2–3 teachers, revise and retest | **Human work skipped.** Requires consenting adults and real observations. Protocol/blank worksheet retained; no times, testimonials, adoption or impact invented. |
| 2. Repeatable sample after exploration | **Implemented and Node-tested.** Explicit reset, ordinary-setting preservation, failure handling and exact historical story covered. Browser assertions added but blocked. |
| 3. Adult Hindi/practical-school review | **Human work skipped.** Requires fluent Hindi and teacher judgments; policy expertise is separate. Existing text remains AI-assisted draft copy; arithmetic does not validate activity thresholds. |
| 4. Verify one coherent judge artifact | **Local portion completed; browser/production portion blocked or outside scope.** Consistent authoritative package, hashes, Node tests and static checks completed. Local server/Chromium denied by sandbox. Actual submitted-URL parity/real feed, native clipboard/print, physical phone and assistive technology remain unverified. No production changes authorized. |
| 5. Record a two-minute evidence story | **Write-up/setup/script completed; recording skipped.** Requires owner/video/voiceover and reviewed current screenshots. No video or user-study footage was produced. Supplied screenshots preserved and explicitly historical. |

The parent `SUBMISSION_PACKAGE.md`, `README.md`, `SPEC.md`, `NOTES.md` and root `STATUS.md` are read-only here. At the time, the app-local package superseded conflicting parent claims; it has since been removed from the repository and the parent package is the private handoff. Frozen/sample data was deliberately preserved. Paid actions, outreach/messages and all public Git/deployment/Devpost actions were not performed.

## Checkpoint and next step

- Context: round-4 local reliability and handoff improvements under the owner's pre-approved plan.
- Decisions: keep the existing static architecture and historical data; prioritize a repeatable decision story over more features.
- Current state: both local MUST FIX items addressed, Node/static checks pass, browser execution blocked, local changes undeployed.
- Open threads: human evaluation/Hindi review, native browser/device checks, current screenshots, separately authorized production verification/publication and parent-doc reconciliation.
- Next recommended step: on a machine permitting server/Chromium, run `npm run serve` and the full deterministic browser suite, then the separate `--real-feed` diagnostic and native print/phone checks. Use the teacher protocol before claiming community usefulness. Do not deploy or submit merely because Node tests pass.
