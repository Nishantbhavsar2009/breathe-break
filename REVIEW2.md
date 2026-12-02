# Breathe Break — UniHacks re-review after fixes

Reviewed **1 December 2026 (IST)**. Baseline: `REVIEW.md` and its identical copy, `app/REVIEW.md`, reviewing `a86171f`. Current code: **`22544c6781e3967401dc3affc7321fb1d97807f0`**. Followed `../../AGENTS.md`, `../../CLAUDE.md`, `BRIEF.md`, and `SPEC.md`; inspected the revised submission package and application.

**Verdict: materially improved; plausible placing candidate, still needs a small correctness pass and actual teacher evidence.** Five original must-fix areas are resolved for their reported cases; the date issue is only partly resolved. Two additional problems remain around freshness and invalid inputs. This review changes only `REVIEW2.md`; no app changes, commits, pushes, dataset refreshes, or training.

## Scores versus the previous review

UniHacks publishes one criterion, **Community Impact and Execution**. The supporting dimensions below explain the assessment and are not separate official criteria. [Official judging criterion](https://unihacks-youth.devpost.com/)

| Criterion / supporting dimension | Previous | Now | Reason |
|---|---:|---:|---|
| **Community Impact and Execution — official** | **6/10, provisional** | **7.5/10, provisional** | The plan now agrees across surfaces, known missing-hour cases fail conservatively, and exports carry prototype qualifications. Date/freshness defects and no teacher validation still limit confidence. |
| Need affecting children — supporting | 9/10 | 9/10 | Specific school decision and bilingual communication; the motivation is clear, but there is still no evidence from the intended community. |
| Prototype usefulness — supporting | 7/10 | 8/10 | Edited periods drive the summary, amber periods allocate the remaining time indoors, and incomplete periods are identifiable. |
| Originality — supporting | 6/10 | 6/10 | Timetable-to-notice translation is the distinctive feature; fixes improve execution rather than novelty. |
| Usability — supporting | 6/10 | 8/10 | Loading guards, keyboard tabs, collapsible swaps, a notice shortcut, and return-to-live control address concrete friction. Fresh mobile/browser interaction remains unverified here. |

The official score is a judging assessment, not an arithmetic average or a prediction of the final ranking.

## What was independently verified

- **19/19 unit tests passed**, versus 14 previously: `npm test --prefix app`, Node **26.8.2**. No install was necessary for these dependency-free tests; existing Playwright was available. There is no build step.
- **Production source is the fixed version.** The read-only Vercel connector resolved `breathe-break.vercel.app` to production deployment `dpl_FPuh2qnh3ZKZN7XoBDhLnnXwNxDQ`, state `READY`, with commit metadata `22544c6`. Deployment file UIDs match local SHA-1 hashes for `index.html`, all six JS modules, `style.css`, and `vercel.json`. This is stronger evidence than deployment metadata alone, but does not prove browser behavior or public access.
- **Read-only execution probes:** evaluated all six bundled cities, both dates, and both modes: **24 schedule scenarios**, none incomplete. Rechecked the actual mixed Delhi sample and the regression tests for edited PE, missing hours, missing pollutants, malformed array lengths, and exported caveats.
- **DOM-stub probes of the actual `app.js`:** verified disabled mode controls during a pending initial load, preservation of school text typed during that load, and ArrowRight focus/panel switching. A controlled clock reproduced the freshness defect below. These exercise real handlers/rendering functions with substitutes for the DOM and feed; they are **not browser E2E tests**.
- **Live walkthrough blocked by the review environment:** shell fetch failed DNS resolution; the web reader could not fetch the live URL; Chrome DevTools returned “requires approval” under a policy that disallows approval; the alternate browser host was unavailable. Local server binding failed with `Operation not permitted`; Playwright smoke launch failed on macOS Mach-port permission before reaching its assertions. **These failures do not establish that the website is down.** No fresh three-minute judge walkthrough, clipboard test, print rendering, or mobile interaction was completed.
- The anonymous GitHub page was readable, but the web reader returned older README content and two commits. Treat that as a potentially cached view, not proof fixes were unpushed. Vercel source verification above establishes what was uploaded for production.
- Inspected the updated supplied mobile screenshot as historical visual evidence. A limited scan of tracked text found no obvious credential patterns; the app working tree was clean before and after verification. This is not an exhaustive security audit.

## Original findings: fixed or not?

| Original MUST FIX | Result | Evidence and qualification |
|---|---|---|
| 1. Conflicting summary/cards/notices/kids; late PE omitted; amber remainder unclear | **Fixed for reported cases** | `planSummary()` uses evaluated schedule blocks; `summaryLine()` lists actual groups. Bundled Delhi on 30 Nov now has assembly/recess/lunch red and PE/dismissal amber without claiming all periods are indoors. Edited 17:30 PE drives the summary red in the regression. Amber text assigns the rest indoors; kids list each period. Date wording is a separate remaining issue below. |
| 2. Missing coverage silently green | **Fixed for reported missing-data cases** | Unknown outranks green/amber; every overlapped clock hour is checked; current readings and both pollutant means are required; unequal arrays are rejected. Regression cases pass. The tolerated two-of-three averaging rule is documented in code, but should also be disclosed in the method. Invalid negative concentrations expose a different validation hole below. |
| 3. Official AQI / WHO multiplier / unsupported protection claims | **Fixed** | Hero and notices use an indicative particulate index; the WHO multiplier is gone. English/Hindi notices carry regional-model and prototype-policy caveats. Cautious/video wording describes lower thresholds; the 20-minute limit is explicitly a project suggestion. This wording fix does not validate the policy medically. |
| 4. Controls crash before first load | **Fixed** | Initial mode buttons are disabled, `ready()` guards dependent rendering, and early school text survives. Confirmed in a pending-load DOM-stub probe; browser smoke assertion exists but could not be rerun. |
| 5. Keyboard cannot reach Kids tab | **Fixed in implementation and handler probe** | Arrow keys, Home/End, focus movement, and roving tabindex are implemented. Browser focus order and assistive-technology behavior remain to be checked on a real browser. |
| 6. Cached/tomorrow dates misleading | **Partly fixed** | Date buttons include year; cached buttons say historical sample; timetable and notice sections name the selected date; cached notices start with a warning. However, notice headlines still say “today”/“आज”, and the kids' page has no selected date and still describes today. |

Previous SHOULD FIX progress: evaluation targets added without invented results; Pune→Delhi→outage walkthrough repaired; return-to-live toggle added; smoke coverage expanded; fetch time/timezone/Refresh added; mobile notice shortcut and collapsed swaps added. **Teacher testing is still absent.** Freshness handling and test assertions still have gaps below.

## Remaining and NEW MUST FIX

### 1. Medium — finish selected-date wording in both notices and the kids' page

**Remaining original finding 6.** Locations: `app/js/content.js:102`, `:135`; `app/js/app.js:312`.

The unchanged amber/red notice introductions say:

- “Outdoor play will be limited **today**.”
- “Some or all outdoor periods will be moved indoors **today**.”
- Hindi equivalents contain **“आज”**.

The real **30 November Delhi historical sample** reproduces the red sentence underneath a historical warning. A tomorrow red/amber forecast uses the same sentence. Selected-date section headings do not remove that contradiction. The existing assertions exclude only `Today's plan` and `आज की योजना`, so they miss these other forms.

The kids' green/red/unknown text also says today/आज. A probe selecting a clean **2 December** plan produced “The air looks fine for outdoor play today” with **no date anywhere in the kids' content**. Cached kids have a useful saved-example note, but live tomorrow has no equivalent context.

**Required change:** make these strings date-neutral or pass the selected date through all audience-specific copy. Put the date and historical/live context inside the kids' panel. Keep the historical warning on exported notices.

**Acceptance:** inspect green/amber/red/unknown plans for today, tomorrow, and the historical sample in English/Hindi. No future or historical recommendation should describe itself as today's air. Test the complete text, including the introductions and kids' panel, rather than one exact obsolete phrase.

### 2. Medium — make freshness apply to the strip and exported decisions

**NEW, in the added freshness handling.** Locations: `app/js/app.js:111`, `:188`, `:224`, `:255`, `:295`; `app/style.css` print rules.

The minute timer calls only `renderFresh()`. `nowHour()` reads the original API `current.time`, and the strip is rebuilt only through `render()`. With a simulated fetch at **10:10** and a **45-minute** clock advance, invoking the actual timer produced:

| Surface | Observed result |
|---|---|
| Fetch line | Correctly warns that data is over 30 minutes old |
| Hour strip | Still retains the **10h “now”** marker |
| Parent notice | No stale warning, fetch time, or timezone; can still be copied unchanged |
| Print styles | Hide the freshness line through `.muted.small`, removing its warning from print |

Crossing an hour before the stale threshold also leaves “now” on the old hour. The absolute forecast date is valuable, but it does not distinguish a fresh same-day forecast from one fetched hours earlier. The copied regional-model disclaimer is not a freshness warning.

**Required change:** derive current local time from a running clock and the location timezone; update strip/date-relative UI as time passes. Carry source, fetch timestamp/timezone, and stale status into the exported notice, or require refresh before exporting an expired plan. Reassess overnight tabs too. The exact expiry interval is a product policy, not a health guarantee.

**Acceptance:** with a controlled clock, cross an hour, 30 minutes, and local midnight without another click. Verify strip markers, day labels, English/Hindi copy, and print output. A stale decision must not lose its warning when it leaves the app.

### 3. Medium — reject invalid pollutant concentrations before they can become green

**NEW finding in the incomplete-data fix.** Locations: `app/js/plan.js:26`, `:46`, `:62`; `app/js/naqi.js:52`.

`isNum()` accepts negative finite values. `buildHours()` therefore treats a negative pollutant mean as present, then calls `naqi()`, which tolerates one invalid sub-index. A direct probe with hourly **PM2.5 = −100** and **PM10 = 12** returned:

```text
pm25: -100
pm10: 12
naqi: 12
category: Good
```

The resulting scheduled blocks can be green even though PM2.5 is unusable. A negative outlier can also pull an otherwise high trailing mean downward. This contradicts the revised contract that both pollutants are required. **This was an injected malformed-data test, not a negative reading observed from Open-Meteo.**

**Required change:** validate each raw concentration as finite and nonnegative before averaging. An invalid current pollutant must yield unknown or send the malformed payload through the fallback path; do not silently substitute the other pollutant. Decide how invalid historical samples affect the documented coverage rule.

**Acceptance:** test negative PM2.5, negative PM10, and a negative value within an otherwise high trailing window. None should generate an unjustified supported-green recommendation. Preserve the passing null/omitted-hour cases.

## Other SHOULD FIX items, ordered by practical value

1. **Make the smoke test genuinely reproducible.** It still permits the first “live” page to be cached and uses network-dependent search/partial-data steps. `Return to live` requires banner disappearance even during a real continuing outage. Add deterministic intercepted fixtures for correctness and keep a separate real-feed check. Match each decision to its own period line in both languages; current `includes()` checks could find another card's identical text. Add the three regressions above and actually run the suite in a browser-capable environment.
2. **Explain tolerated averaging gaps to users.** The code deliberately permits two valid values in a three-hour window, and shorter windows at the series start. For a missing 08:00 value, 09:00 can still show index 17 from a two-value mean. This is an intentional policy, not the original missing-current-hour bug, but the method's unqualified “3-hour trailing mean” obscures it. Disclose coverage or require full windows.
3. **Tighten timestamp validation.** The regex accepts `2026-12-02T10:30`, invalid calendar fields, duplicates, and unordered timestamps; `epochHour()` discards minutes and maps duplicate hours to the last value. Validate supported hourly alignment and ordering. Gaps can remain allowed and explicitly incomplete. These are robustness cases, not observed live-feed failures.
4. **Use block-specific decisions.** “Dismissal and walk home → Move indoors” does not itself tell a school how pupils get home; amber dismissal reads as 20 minutes of light play. The existing staggered-exit swap helps. Make dismissal an explicit supervised pickup/waiting arrangement and leave transport decisions with the school.
5. **Clean remaining handoff details.** `SUBMISSION_PACKAGE.md:29` still says 14 tests; current total is 19. The script is about 2:00 while the owner checklist requests about 2:30. `SPEC.md` still scripts a guaranteed red Delhi/green Bengaluru contrast; reserve that guarantee for identified historical samples. These are documentation inconsistencies, not disqualifying rule violations.

## Rule, claim, and submission check

Rechecked the [official event page](https://unihacks-youth.devpost.com/) and [rules](https://unihacks-youth.devpost.com/rules). Clean Air fits; no mandatory sponsor technology is listed. Eligibility remains student ages 13–18; the owner must confirm eligibility and registration. Deadline remains **25 January 2027, 17:00 EST / 26 January 2027, 03:30 IST**. Local commits fall within the published work period, consistent with fresh work but not independent provenance proof.

The package prepares the required description, track, sources, AI explanation, project links, and evaluation targets. Screenshots or video are accepted, so the absence of a recorded video is not itself a violation. AI contributions are disclosed and no child information is required. I found **no confirmed new rule violation**. No registration, terms acceptance, Devpost draft, or submission was performed.

The model-resolution caveat is justified: Open-Meteo documents global CAMS particulate forecasts at approximately **45 km** resolution with **three-hourly** source data. Keep the distinction between an hourly API output, a school sensor, and validated school guidance. [Official data documentation](https://open-meteo.com/en/docs/air-quality-api)

Do not upgrade the honest “no school pilot” disclosure into impact claims. The targets now present in the package satisfy explaining how success would be assessed; they do not establish that the tool already saves time or improves health.

## Top three changes most likely to move this into the winners

| Rank | Change | Why it matters to this rubric | Concrete deliverable |
|---|---|---|---|
| **1** | **Run a small teacher evaluation and revise one real friction point.** | Community impact is still a hypothesis. A few observed workflows provide stronger evidence than another feature. | With 2–3 teachers, time city selection → correct plan → reviewed notice; include mixed, incomplete, and historical examples. Record actual completion time, errors, one change made from feedback, and a fluent Hindi review. Use anonymized adult feedback with permission; no child data or invented metrics. Access to teachers is the dependency. |
| **2** | **Close the three trust defects and demonstrate them passing.** | These directly affect what the demo shows actually works. The core architecture is already sufficient. | Fix dates, export freshness, and invalid concentrations; add meaningful regressions; run browser desktop/mobile checks including clipboard and print. Budget roughly 2–4 focused engineering hours, subject to implementation and browser availability. |
| **3** | **Record a repeatable two-minute school-decision story.** | The distinctive workflow needs to be obvious inside the judge's short attention window. | Show source/date → two contrasting periods → a time edit that changes the decision → English/Hindi notice → kids → clearly historical fallback. Use existing labelled snapshots when live cities do not contrast. Record a phone-size pass and keep the notice jump prominent. Budget about 1–2 hours after verification. |

## Write-up and video edits

Keep the revised tagline: **“Turn an air-quality forecast into a school timetable and parent notice, in English and Hindi.”** The revised technical paragraph and non-medical prototype qualifications are substantially more credible than the original claims.

For the opening, use: **“A teacher has recess in twenty minutes. Which periods should change, and what should parents hear?”** Then show the actual mixed timetable immediately. Name which periods move indoors and which allow lighter activity; a generic red dashboard is not the strongest demonstration.

After an evaluation, replace only the relevant “no teacher test yet” sentence with the exact observed results and a limitation on sample size. Until then, say **“Our next test is whether teachers can produce a correct plan and understandable notice in under two minutes.”** Do not present the target as an achieved outcome.

## Final judge verdict

**I would now take this seriously as a possible top-three entry, but would not call it winner-ready yet.** The fixes resolve the original action-layer contradictions, improve missing-data handling, and make the method and exports much more honest. Production source parity is verified; independent live interaction remains unverified because of this environment. The remaining bugs are bounded and fixable. The biggest competitive gap is evidence that a teacher can use the result correctly, followed by a dependable demonstration of the timetable-to-notice workflow. Finish those before expanding into heat planning, accounts, or more dashboards.
