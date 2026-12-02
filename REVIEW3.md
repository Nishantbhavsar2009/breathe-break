# Breathe Break — ROUND-3 judge review

Reviewed **2 December 2026 (IST)** for **UniHacks, Clean Air**. Local application commit: **`f857c9fe09e95c4a2c0c115fa4c20f12217a2c44`**, with a clean application working tree. Baseline: `REVIEW2.md` (identical to `app/REVIEW2.md`), assessing `22544c6`. Read `../../AGENTS.md`, `../../CLAUDE.md`, `BRIEF.md`, `SPEC.md`, both previous reviews, `app/CODEX_CHANGES.md`, application code/tests, and the current parent `SUBMISSION_PACKAGE.md`.

**Verdict: stronger local implementation; 8/10 provisional, with two bounded correctness fixes before handoff.** All three numbered round-2 MUST FIX items are genuinely addressed locally for their reported cases. The biggest remaining competitive gap is still observed teacher usefulness. The current live app could not be reached or interacted with in this environment, so this is a **code-and-test review, not production sign-off**. The latest README and handoff explicitly say the improvements were not deployed; their local results must not be credited to the public demo without verification.

Only this `REVIEW3.md` was written. No application fixes, dependency installation, commits, pushes, deployments, dataset downloads/refreshes, training, outbound messages, or Devpost actions were performed.

## Updated scores versus round 2

The event publishes **one criterion: Community Impact and Execution**. Its description covers the child-focused need, prototype effectiveness, originality, usability, and demonstrated function. The other rows below are supporting assessments, not extra official criteria. [Official event and judging page](https://unihacks-youth.devpost.com/)

| Criterion / supporting dimension | Round 2 | Round 3 | Reason |
|---|---:|---:|---|
| **Community Impact and Execution — official** | **7.5/10 provisional** | **8/10 provisional** | Local date, freshness and malformed-input defects are fixed and meaningfully regression-tested. Export/error-state and dismissal-only wording cases remain; teacher results and current production behavior remain unverified. |
| Need affecting children — supporting | 9/10 | 9/10 | A specific school decision and bilingual parent communication fit the track well. Evidence that teachers experience and solve this problem with the prototype is still absent. |
| Prototype usefulness — supporting | 8/10 | 8.5/10 | Actual location time, dated exports, invalid-reading handling and supervised dismissal guidance make the proposed workflow more dependable. |
| Originality — supporting | 6/10 | 6/10 | The distinctive work remains forecast → timetable → audience-specific communication. Reliability fixes do not create a new concept. |
| Usability — supporting | 8/10 | 8/10 | Keyboard controls and mobile shortcuts remain sensible; no fresh browser, phone or teacher evidence justifies increasing this score. |

The official score assesses the inspected local artifact. It is not an arithmetic average, an upgraded score for an unseen deployment, or a prediction of placement.

## Verification and limits

- **36/36 Node tests passed**, versus 19 in round 2, using Node **26.8.2**: `npm test --prefix app`. This includes five handler subtests using a minimal DOM substitute. Existing dependencies were already installed; there is no build step.
- **Coverage rerun passed:** `npm run test:coverage --prefix app` reports **89.67% lines, 84.90% branches, 83.93% functions** across production JS. Aggregate coverage exceeds 80%, but `app.js` branch coverage is 67.65% and `data.js` branch coverage is 55.56%; errors/retries remain less exercised. Coverage does not establish browser behavior or real-world impact.
- **Additional read-only execution probes** reproduced the stale retained notice during a failed place change, a permanently rejected snapshot retry, and dismissal-only worst-status wording. These used actual modules/handlers with synthetic data or DOM substitutes. They are not failures observed from the real feed.
- **Live URL unavailable through the available review paths:** the web reader could not access `https://breathe-break.vercel.app`; shell `curl` failed DNS resolution. Browser tab creation was rejected by automatic approval review: **“MCP tool call requires approval, but approval policy is never.”** These results do not establish that the site is down.
- **Local browser checks also blocked:** `npm run serve --prefix app` failed socket binding with `Operation not permitted`. `npm run test:browser --prefix app -- http://localhost:48217 /private/tmp/breathe-break-round3-check` failed before assertions because Chromium's macOS Mach-port access was denied. No browser suite, fresh three-minute walkthrough, native print rendering, real clipboard permissions, mobile layout or assistive-technology check passed in this review. Temporary browser artifacts were directed outside the project.
- The [public GitHub repository](https://github.com/Nishantbhavsar2009/breathe-break) was anonymously readable. The reader showed an older-looking README/history; that can be cached and does not prove which fixes were pushed. Unlike round 2, **current production source parity was not independently verified**.
- `git diff --check` passed. A limited scan of tracked text for private-key/provider-token patterns found no matches; ignored local credentials were not opened. This is not an exhaustive secret audit.

## Which round-2 items are truly fixed?

| Round-2 item | Round-3 disposition | Evidence / qualification |
|---|---|---|
| MUST FIX 1: notices/kids still say today for tomorrow or historical dates | **Fixed locally** | `app/js/content.js:114` and `:157` use date-neutral text. `app/js/app.js:324`–`:337` puts the selected date inside the kids content and adds historical context. Tests examine all four statuses, both languages and notice source states, rather than only the obsolete headline. |
| MUST FIX 2: strip clock, stale exports and print warnings | **Fixed for a successfully loaded plan** | `app/js/clock.js:5` derives time from the device instant and location's IANA timezone, independent of a delayed/missing API sample. The registered interval updates hour/date/stale state. Notice text carries full UTC source timestamps and location timezone; Copy and native `beforeprint` recalculate warnings. Handler tests cross the hour, 30 minutes and midnight. **Loading/error-state print is a separate missed case below.** |
| MUST FIX 3: negative concentrations can become supported green | **Fixed locally** | `app/js/plan.js:26` and `:53` require finite, nonnegative current readings before averaging; both pollutant means must exist. Negative current PM2.5/PM10 becomes unknown, and a negative historical outlier cannot pull down a high mean. Null/omitted-hour regressions remain passing. |
| SHOULD FIX 1: deterministic, strict smoke suite | **Implemented; execution unverified** | The suite now intercepts fixtures, checks individual bilingual period lines, PE edits, registered timers, clipboard text, print visibility, mobile interactions and continuing outages. Real-feed checking is separate and does not count fallback as a live pass. Chromium never reached those assertions here. |
| SHOULD FIX 2: disclose tolerated averaging gaps | **Fixed** | `app/index.html:96` and `app/README.md` explain current-sample requirements, two-of-three coverage, invalid earlier samples and shorter startup windows. Tests assert the actual policy. |
| SHOULD FIX 3: timestamp validation | **Fixed locally** | `app/js/plan.js:29`–`:40` checks real calendar values, hourly alignment and strictly increasing timestamps; malformed/order/duplicate regressions pass. Allowed gaps remain explicitly incomplete where coverage fails. |
| SHOULD FIX 4: dismissal-specific decisions | **Period-level fix complete; overall wording still has an edge case** | Cards, notice lines, summary grouping and child period lines now describe pickup/waiting instead of light play. However, the overall child message still treats a dismissal-only red/amber plan as changed play; see MUST FIX 2 below. |
| SHOULD FIX 5: handoff counts and repeatable script | **Substantially fixed in current handoff** | Parent `SUBMISSION_PACKAGE.md` now says 36 tests, distinguishes blocked browser checks, uses a two-minute script, and supplies a labelled historical PE-edit sequence. `SPEC.md` no longer promises guaranteed live city colours. Some stale documentation paths remain below. |
| Top recommendation: teacher evaluation / Hindi review | **Still not done** | Targets, protocol and a blank worksheet exist. No actual teacher observations, measured completion times, feedback-driven revision or fluent Hindi approval are documented. |
| Top recommendation: recorded two-minute story | **Prepared, not demonstrated** | The supplied Delhi historical sequence is regression-tested: red assembly/recess/lunch, amber 14:00 PE/dismissal; moving PE to 08:30 makes it red. A script and historical assets are not a newly verified recording or live walkthrough. |

The original mixed-plan, late-PE, missing-data, official-AQI/WHO wording, loading-control and keyboard implementations remain in place. Passing local regressions support the reported fixes; they do not resolve the browser/production evidence gap.

## Remaining / NEW MUST FIX

### 1. Medium — native print can expose the previous place's notice during loading or after failure

**Locations:** `app/js/app.js:98`–`:105`, `:150`–`:180`; `app/style.css:83`–`:85`.

`select()` sets `state.result = null` and hides `#plan` while loading a different place, but retains the previous notices in the DOM. If loading fails, they remain there. The `beforeprint` listener updates notices only when `ready()` is true. Meanwhile print CSS unconditionally forces **`#plan,#pane-notice{display:block!important}`** and hides the error banner/loading context.

A read-only probe of the actual handlers did this:

1. Loaded a synthetic clean Delhi forecast at 10:10; the notice had no stale warning.
2. Advanced the controlled clock 45 minutes without a timer callback, then selected Mumbai and failed both feed and snapshot requests.
3. Invoked the registered native `beforeprint` handler.

Observed state: `plan.hidden === true`, a visible load-error banner, **unchanged previous notice text**, and **no stale warning**. The CSS establishes that printing overrides the plan's hidden state. Native printed pixels could not be inspected here, so the print exposure is a source-based conclusion backed by the reproduced retained state, not a claimed browser screenshot.

**Required correction:** clear/invalidate exports when a place change begins and prevent print CSS from revealing an invalid plan. During loading/error, native print should show an explicit unavailable/loading message or no decision notice. A valid print must belong to the current selection and regenerate freshness before output.

**Acceptance:** load one place, begin a delayed second-place request, and invoke native print; repeat after total failure and after searched-place failure. No prior-place decision may appear as the current notice. Also test print after the 30-minute boundary before an interval tick. The current smoke print assertion covers only an already-loaded plan.

### 2. Medium — finish dismissal-only consistency in the overall child explanation

**Locations:** `app/js/plan.js:140`–`:146`; `app/js/app.js:311`–`:338`; `app/js/content.js:40`–`:44`, `:163`–`:171`.

The overall status includes dismissal, while the amber/red child headline and paragraph assume **play** has changed. A synthetic 24-hour forecast with PM2.5 = 10 and PM10 = 12 through 14:00, then both = 1000 from 15:00, using the actual default three-hour smoothing and schedule, produces:

| Periods | Actual decision |
|---|---|
| Assembly, recess, lunch, PE | All green; outdoors as normal |
| Dismissal | Red, index 469; supervised indoor waiting until pickup |
| Child headline / paragraph | “Red day: some play is inside” / “We will play some games indoors” |

The individual child rows correctly leave play outside. The overall explanation contradicts them. A dismissal-only amber plan likewise describes short/gentle play despite all play periods being green; the amber hero says “Limit outdoor play.” These are injected consistency cases, not observed real-feed events, and they do not demonstrate an unsafe green recommendation.

**Required correction:** derive overall audience copy from actual affected activities, or use neutral overall wording and let the period list describe play versus pickup. Retain dismissal in the overall caution assessment without inventing indoor-play changes.

**Acceptance:** in English/Hindi, test all-green play with amber, red and unknown dismissal, plus genuine mixed-play plans. Check the complete rendered headline/paragraph and period list. `app/test/content.test.js:5` currently tests dismissal summaries and individual child decisions, missing the overall message.

## SHOULD FIX / handoff checks, ordered by value

1. **Complete browser and production verification before submission.** Run the deterministic suite on a browser-capable machine, then independently exercise the version judges will open: preset/search → tomorrow → PE edit → both copied notices → kids → historical fallback/retry, on desktop and phone. Check native print and both new regressions. Keep production claims conditional until source parity and behavior are established. This review does not authorize publication.
2. **Allow snapshot retries after transient failure.** `app/js/data.js:31`–`:35` memoizes a rejected `snapshotPromise` forever. A probe where the first request throws and a second would succeed still rejected both `loadSnapshots()` calls with only **one fetch**. Clear the memoized promise on rejection. This matters when live data remains unavailable but the transient same-origin snapshot failure has recovered; reload currently is the escape hatch.
3. **Close documentation drift without inflating verification.** The outer `README.md` still says 23 tests, whereas the current suite has 36. `app/README.md` links to `SUBMISSION_PACKAGE.md` inside `app/`, but that file was moved to the parent; `app/CODEX_CHANGES.md` also describes the old location. The current coverage rerun is 89.67% lines, versus its qualified pre-formatting 90.08% figure. Keep one authoritative handoff location and exact verified results. The video line “Automated checks pass” should say **“36 Node tests pass; browser verification is pending”** until browser checks actually pass.
4. **Keep scientific/policy limits attached to the demo.** The coarse regional source and project-defined thresholds remain clearly disclosed. The 20-minute rule has no validated school-health basis; labels make that honest, not clinically validated. The official data documentation supports distinguishing regional CAMS output from a school sensor. [Open-Meteo air-quality documentation](https://open-meteo.com/en/docs/air-quality-api)

## Rules and claims

The official pages still describe a Clean Air track with no mandatory sponsor technology, eligibility for students ages 13–18, and a deadline of **25 January 2027, 17:00 EST / 26 January 2027, 03:30 IST**. They accept a video **or screenshots**, an accessible project link, research/asset credits and an AI-use explanation. Registration and eligibility remain owner checks. [Event requirements](https://unihacks-youth.devpost.com/), [official rules](https://unihacks-youth.devpost.com/rules)

**No confirmed new event-rule violation was found.** The public repository is accessible; the demo was not independently reachable here. The package discloses AI contributions, no runtime AI, no school pilot and pending fluent Hindi review. Do not turn evaluation targets or the blank worksheet into achieved impact. Local commit dates are consistent with the published work period, but do not independently prove all work is original. Best Hardware is not an appropriate category for this software-only prototype.

## Top 3 changes most likely to win

| Rank | Change | Why it moves this rubric | Concrete deliverable |
|---|---|---|---|
| **1** | **Observe 2–3 teachers and fix one real friction point.** | Community usefulness remains hypothetical; more features will not supply that evidence. | With consenting adults and no child data, time correct plan → reviewed notice, test mixed/incomplete/historical understanding, record errors and one change made from feedback. Have a fluent Hindi reader review the copy. Report actual sample size/results and limits, or retain the no-pilot disclosure. |
| **2** | **Close the two correctness gaps and prove the judge-facing version works.** | Judges score what the demo actually does. More Node coverage alone will not settle print, clipboard or phone behavior. | Fix invalid-state printing and dismissal-only overall wording; add focused regressions; run desktop/mobile browser checks and verify the submitted version. Publication requires the owner's separate authorization. |
| **3** | **Record the existing two-minute school-decision story.** | The timetable and communication workflow is more distinctive than an AQI dashboard. | Show labelled source/date → mixed periods → PE edit with matching EN/HI notice change → child explanation → phone pass. Use the existing historical sample explicitly when live colours coincide, keep its warnings in exports, and finish with actual evaluation evidence if collected. |

## Write-up / video edits and final judge verdict

Keep **“Turn an air-quality forecast into a school timetable and parent notice, in English and Hindi.”** Open on a concrete decision: **“A teacher has recess in twenty minutes. Which periods should change, and what should parents hear?”** Immediately name the actual differing period decisions. When showing the historical sample, identify it before presenting recommendations. Preserve the model/prototype caveat and distinguish Node checks from browser results.

**This is a credible placing candidate on the inspected local implementation, but I would not yet call the submitted experience winner-ready.** The round-2 fixes make the core substantially more trustworthy, and the engineering scope is already sufficient. Fix the two bounded audience/export cases, verify the actual judge-facing artifact, and collect a small amount of real teacher evidence. Those steps have higher expected value than accounts, more dashboards, additional cities or heat planning. No ranking prediction is defensible from participant counts or an unseen live walkthrough.
