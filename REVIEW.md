# Breathe Break — UniHacks review

Reviewed **1 December 2026 (IST)** against `../../AGENTS.md`, `../../CLAUDE.md`, `BRIEF.md`, `SPEC.md`, the submission package, and app commit **`a86171f`**. This is a review only; no app fixes were applied.

**Status: needs fixes before submission.** The school timetable and bilingual communication are a useful, focused interpretation of the Clean Air track. The main weakness is trust: different parts of the app can give conflicting instructions, and missing data can produce an unjustified green decision.

## Judging score

The event publishes **one** criterion. The dimensions below explain that score; they are not additional official criteria. [Official event page](https://unihacks-youth.devpost.com/)

| Official criterion | Score | Reason |
|---|---:|---|
| Community Impact and Execution | **6/10, provisional** | Clear child-focused need and a practical teacher workflow, but contradictory plans, incomplete-data handling, and no teacher validation weaken execution; current deployed behavior could not be independently verified. |

Supporting assessment: need clarity **9/10**; prototype usefulness **7/10**; originality **6/10**; usability **6/10**. The distinctive part is turning a forecast into timetable decisions and bilingual notices. The data feed and traffic-light dashboard alone are ordinary. Supplied desktop/mobile screenshots look readable, but the mobile workflow is long and the keyboard tab implementation is incomplete.

## Evidence and verification limits

- **Passed:** `npm test` in `app/`, using Node **26.8.2**: **14 passed, 0 failed**. These cover particulate-index mapping, planning functions, and notice presence, not the complete browser workflow.
- **Reproduced:** read-only Node probes against the actual planning/content modules showed the mixed-plan contradiction, green output for partial coverage, and an edited late PE period contradicting the day summary. Executing the app's rendering functions in a minimal DOM stub reproduced the initial-state exceptions described below. These probes are not browser tests.
- **Inspected:** all application modules, HTML/CSS, deployment configuration, snapshot generator, smoke script, tests, and the supplied Delhi/mobile screenshots. Screenshots are historical evidence, not a fresh live-demo run.
- **Blocked by this environment:** an isolated clean `npm ci` attempt failed with registry DNS `ENOTFOUND`; the static server could not bind a localhost socket (`Operation not permitted`); installed Playwright Chromium could not launch because macOS Mach-port access was denied. Chrome DevTools required unavailable approval, the alternate browser host was unavailable, and fetching the live URL also failed through the available web tool. **This does not establish that the deployment is down.** I could not complete the required three-minute live walkthrough or rerun `scripts/smoke.mjs`.
- **Public repo confirmed:** [GitHub repository](https://github.com/Nishantbhavsar2009/breathe-break) was readable without signing in. The app working tree was clean before review. Tracked filenames across both commits and a limited credential-pattern scan showed no obvious committed secrets; `.env.local`, `.vercel`, and `node_modules` are ignored. This was not an exhaustive secret audit.

## MUST FIX

### 1. High — make the hero, timetable, notices, and kids' advice describe the same plan

**Locations:** `app/js/plan.js:112`, `app/js/app.js:173`, `app/js/app.js:234`, `app/js/content.js:85`.

The bundled Delhi snapshot for **30 November 2026**, in Standard mode, reproduces this without invented data:

- Hero: “Keep recess and PE indoors.”
- PE card, **14:00–14:45**: Amber, “Light play outdoors, 20 minutes at most.”
- Parent notice: “Recess and PE will be held indoors,” followed by a PE line allowing outdoor play.

The supplied `screenshots/01-delhi-plan.png` also shows this contradiction. A teacher cannot tell which instruction governs. In addition, the amber PE card retains a 45-minute slot while its decision limits outdoor activity to 20 minutes without allocating the remainder.

The summary always examines **07:00–16:59**, regardless of edited times. A probe with green hours before 17:00 and red hours afterward, with PE edited to the allowed **17:30** start, produced a **green day summary and a red PE card**.

**Required correction:** define a single planning policy. Either the worst condition governs all outdoor periods, or recommendations remain specific to each period and the hero/notice describe a mixed plan. Include the actual edited periods in the relevant summary. Make the outdoor/indoor split explicit for amber periods. Generate both languages and child-facing instructions from that same decision.

**Acceptance check:** the existing mixed Delhi snapshot and a late edited PE slot must produce mutually consistent hero text, cards, notices, and kids' content.

### 2. High — incomplete forecast coverage must not silently become green

**Locations:** `app/js/plan.js:19`, `app/js/plan.js:23`, `app/js/plan.js:74`, `app/js/plan.js:112`; `app/js/data.js:17`.

Three related problems exist:

1. `worst()` ranks `unknown` below green. A 12:30–13:10 lunch with index **20 at 12:00** and **null at 13:00** evaluates to **green**, despite missing coverage for part of the block. A missing timestamp is omitted entirely and has the same problem.
2. `trailingMean()` silently ignores missing readings. Input concentrations `[10, null, null]` produce three successive valid PM2.5 estimates of **10**, so hours with no current readings look measured/modelled and green.
3. Payload validation accepts unequal/empty pollutant arrays, and `daySummary()` drops unknown hours before producing its verdict. A partial day can therefore look like a complete recommendation.

**Required correction:** validate timestamps and aligned arrays, track coverage explicitly, and mark incomplete periods as unknown or visibly incomplete. Document any tolerated gaps. Do not offer an unconditional outdoor recommendation when required coverage is absent. A malformed live payload should reach the existing error/fallback path.

**Acceptance check:** cover a missing overlapped hour, an omitted timestamp, a missing pollutant, consecutive missing readings, and unequal array lengths. None should silently yield a fully supported green plan.

### 3. High — remove official-AQI and health-certainty implications from the exported output

**Locations:** `app/js/app.js:181`, `app/js/content.js:12`, `app/js/content.js:105`, `app/js/content.js:146`; `SUBMISSION_PACKAGE.md:20` and `:82`.

The method section correctly admits that this is a **three-hour, particulate-only estimate with project-defined policy thresholds**. However, the hero and copied notices say “India NAQI,” and the submission description says it converts forecasts to India's CPCB National AQI. The caveat does not accompany the copied notice. CPCB's published calculation guidance requires longer averaging and at least three pollutants for the overall AQI; this app intentionally does something different. [CPCB calculation guidance](https://www.airquality.cpcb.gov.in/ccr_docs/How_AQI_Calculated.pdf)

The hero also divides a peak **three-hour** PM2.5 estimate by WHO's **24-hour** guideline and emphasizes the multiplier. Those averaging periods are not comparable for determining a guideline exceedance. [WHO guideline values and averaging periods](https://www.who.int/teams/environment-climate-change-and-health/air-quality-and-health/health-impacts/types-of-pollutants)

**Required correction:** use wording such as “indicative particulate index using CPCB breakpoints” in the hero, notices, and write-up. Put the model source and prototype-policy qualification beside the recommendation and in copied/printed notices. Remove the WHO multiplier or calculate a comparable 24-hour mean. Describe Cautious mode as lowering project thresholds; replace “protects children with asthma” in the video script with that precise behavior. The exact 20-minute rule also needs a cited basis or an explicit project-policy label at the point of use.

**Acceptance check:** a notice copied out of the app must remain understandable as an indicative, teacher-reviewed prototype plan without requiring the recipient to read the website's method section.

### 4. Medium — guard controls before the first successful data load

**Locations:** `app/js/app.js:51`, `:58`, `:163`, `:234`; `app/index.html:33`.

The mode buttons and school-name input are enabled while `state.result` and `state.date` are null. Before the first response, changing mode reaches `state.result.source` and throws; typing a school name reaches `dateLabel(null)` and throws on `split`. Both exceptions were reproduced by executing the actual rendering functions with the initial state. The API can take up to eight seconds before fallback starts, making this a realistic interaction window.

**Required correction:** keep data-dependent rendering inert until valid state exists, or disable the dependent controls during loading/error states. Preserve entered school text for use after loading.

**Acceptance check:** delay or fail the first request, then type a school name and toggle both modes. No uncaught exception should occur, and successful fallback should still render the intended settings.

### 5. Medium — make the Messages tabs reachable by keyboard

**Locations:** `app/index.html:70`, `app/js/app.js:66`, `app/js/app.js:84`.

The inactive Kids' page tab has `tabindex="-1"`. The code implements click handlers but no arrow-key navigation for the tablist. Keyboard users can focus Parent notice but cannot normally reach and activate Kids' page. After a pointer switches tabs, the inverse problem applies. This contradicts the “keyboard friendly” claim.

**Required correction:** implement the standard tab keyboard interaction and focus management, or use ordinary keyboard-focusable buttons instead of an incomplete ARIA tab pattern.

**Acceptance check:** reach both panels, switch the kids' language, and return to the parent notice using only the keyboard.

### 6. Medium — preserve truthful dates in cached and tomorrow views

**Locations:** `app/js/app.js:136`, `app/index.html:66`, `app/js/content.js:114` and `:132`.

`renderDays()` labels the first returned date “Today” and the second “Tomorrow” by position. The shipped snapshot contains **30 November–1 December 2026**, yet on this review date its first tab would say **“Today (Mon 30 Nov)”**. By the January deadline both dates will be historical. The prominent cached banner is a good safeguard, but the date controls still contradict it. Selecting tomorrow also leaves “Today's timetable” and “Today's plan”/“आज की योजना” in the content.

**Required correction:** use absolute dates with a year for snapshots, and compute relative labels against the selected location's real local date for live data. Make headings and both notices refer to the selected date. Cached exports should prominently say **historical sample — not for current decisions**, retaining the existing banner's warning outside the app.

**Acceptance check:** inspect a historical snapshot, tomorrow's live forecast, and their English/Hindi copied and printed notices. Each must identify the intended date without calling a historical/future date today.

## SHOULD FIX — ordered by impact per hour

| Order | Change | Why it raises the score | Approximate effort |
|---|---|---|---|
| 1 | Add a concrete evaluation plan to the submission; then try the workflow with 2–3 teachers if possible. | The event asks how the team would tell whether the prototype helps. Proposed targets could be a correct plan and notice in under two minutes, no contradictory decisions, and correct interpretation of stale/missing data. Report targets as targets and only report results actually collected. | 30 minutes for the plan; outreach/testing depends on access |
| 2 | Repair the judge walkthrough and make the demonstration repeatable. | Step 4 selects searched Pune; step 5 promises a cached banner, but `forceCached` only uses snapshots for presets. Explicitly select Delhi before simulating outage. Add a clear way to return to live mode; currently the flag remains true until reload. | 30–60 minutes |
| 3 | Strengthen the existing smoke test around the findings above. | It logs “Delhi live hero” without checking whether fallback supplied it, and checks that notices exist rather than agree with the plan. Add source assertions, partial-data fixtures, delayed-load interactions, date checks, keyboard navigation, and notice consistency. Collect errors in mobile contexts too. | 1–2 hours |
| 4 | Show live fetch time and location timezone near the plan, with a refresh action and stale-state handling. | `fetchedAt` and `timezone` are available but unused in the live UI. An open tab never refreshes, and the “now” marker uses the original response time. | 30–60 minutes |
| 5 | Shorten the route from selecting a city to copying a notice on mobile. | The supplied mobile screenshot requires substantial scrolling through all timetable cards and repeated bilingual swaps. A direct link to Messages and collapsible activity suggestions would improve the two-minute teacher workflow. | 1–2 hours |

Keep the current small static architecture. Accounts, runtime AI, more dashboards, and heat-day planning would dilute the submission before the reliability and evidence gaps are resolved.

## Rule and submission compliance

Checked against the [official event requirements](https://unihacks-youth.devpost.com/) and [rules](https://unihacks-youth.devpost.com/rules), rather than relying only on `BRIEF.md`.

| Item | Assessment |
|---|---|
| Track and sponsor technology | Clean Air fits directly. No mandatory sponsor integration is stated; hardware prize does not fit this software prototype. |
| Eligibility | Ages 13–18, students; companies/professional organizations excluded. Owner must confirm participation eligibility and registration. |
| Deadline | **25 January 2027, 17:00 EST = 26 January 2027, 03:30 IST**; package conversion is correct. |
| Work period | Official submissions open 15 November 2026. Both local commits are dated 1 December; consistent with fresh work, not independent proof of provenance. |
| Required materials | Title, track, description, research credits, screenshots, and public source link are prepared. Live-demo accessibility remains unverified here. Add the evaluation plan. |
| Video | Screenshots or video are accepted. No video URL exists in the package; supplied screenshots can satisfy that media requirement. No maximum video duration was found on the inspected pages. |
| AI disclosure and child privacy | Package explains AI contributions and no runtime AI. README disclosure is brief. No child data is required by the implementation. |

The global child-health motivation is supported by [UNICEF's 2016 report](https://www.unicef.org/reports/clean-air-children) and [State of Global Air 2024](https://www.stateofglobalair.org/resources/archived/state-global-air-report-2024). Keep the years and population explicit: the under-five mortality statistic is background context, not evidence that this school prototype has reduced harm. The disclosure that no schools have used it yet should stay.

## Write-up and video script edits

**Replace the tagline with:**

> Turn an air-quality forecast into a school timetable and parent notice, in English and Hindi.

**Replace the technical claim in “How it works” with:**

> Breathe Break retrieves modelled PM2.5 and PM10 forecasts from Open-Meteo/CAMS and uses CPCB particulate breakpoints to produce an indicative planning index. It applies prototype school-policy thresholds to each timetable period, suggests activity changes, and drafts English and Hindi notices for teacher review. It does not calculate the official full CPCB AQI.

Open-Meteo documents India's relevant global model as approximately **45 km** resolution with **three-hourly** source data, served through the API's hourly output. Avoid implying a school sensor or independent hourly measurements. [Open-Meteo data documentation](https://open-meteo.com/en/docs/air-quality-api)

**Replace “offline-safe fallback” with:**

> A bundled, clearly labelled historical snapshot keeps the preset-city demonstration available if the air-quality API fails while the website remains reachable.

There is no service worker or guaranteed offline app shell. The fallback also has its own same-origin fetch, and searched places have no snapshot.

**Use this tighter recording outline, after fixing the conflicting output:**

| Time | Show | Suggested narration |
|---|---|---|
| 0:00–0:10 | Open directly on the timetable | “A teacher has recess in twenty minutes and an air-quality forecast. Which periods should change, and what should parents hear?” |
| 0:10–0:35 | One city, its source/date, and two contrasting periods | “Breathe Break turns a model forecast into a suggested school plan. Each period considers the worst hour it overlaps.” Describe the actual visible recommendations. |
| 0:35–0:55 | Edit one period; show the resulting plan and notice | “Changing the timetable updates the recommendations and both parent notices.” Use a verified change that visibly affects the result. |
| 0:55–1:20 | English/Hindi notice and Hindi kids' page | “Teachers can review and copy the notice. Children get a simpler explanation in either language.” |
| 1:20–1:40 | Cautious mode, then Delhi preset and cached mode | “Cautious mode lowers our prototype thresholds. If the API fails, a historical sample is labelled clearly and must not guide today's decisions.” |
| 1:40–2:00 | Method and evaluation plan | “This is a regional particulate forecast, not official full AQI or a school sensor. No school pilot yet. Our next test measures whether teachers can produce a correct, understandable plan in under two minutes. AI assisted coding and copy; the team reviewed and tested the work.” |

Do not script guaranteed “Delhi red, Bengaluru green” outcomes for a changing live forecast. If using saved examples for contrast, announce that they are historical samples. Have a fluent Hindi speaker check the final revised notices before recording.

## Verdict

**A plausible placing candidate after fixes, but I would not award it a top-three recommendation in its current state.** It has a specific child-focused use case, useful bilingual output, and an appropriately simple implementation. Its present weakness is that the action layer can contradict itself or imply confidence unsupported by the available data. The highest-return work is to unify the plan and messages, make missing/stale data explicit, and add a small, honest teacher evaluation. Then rerun the live walkthrough from a clean browser and phone before marking it ready; placement cannot be inferred from the participant count or from screenshots alone.
