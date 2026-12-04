# Breathe Break

![Historical Delhi sample (30 Nov 2026): moving PE from 08:30 to 14:00 turns the period from red (index 361) to amber (index 137) and updates its why-line](docs/hero.gif)

*8-second clip of the live site using the labelled 30 Nov 2026 Delhi historical sample, not current air quality.*

**Should kids play outside right now?** A teacher needs to decide which outdoor periods to change and explain that plan to parents. Breathe Break turns a regional particulate forecast into a suggested timetable and English/Hindi notices. Each period shows the inputs and rule behind its colour. Teachers review the plan; it is not an official AQI or school-health policy.

- Existing public demo: https://breathe-break.vercel.app (no sign-up). The current release is deployed there; on 3 Dec 2026 the browser suite (94 fixture checks plus a real-feed diagnostic) passed against that URL.
- **First 25 seconds:** load the labelled Delhi historical sample, set PE to **08:30: red, index 361**, then move it to **14:00: amber, index 137** and show the matching notice update. These are 30 Nov 2026 sample outcomes under Standard mode, not current air quality or a claim that the air is safe.
- **See a smog day** (or local `/?demo=1`) resets Delhi, Standard mode, default times, the first historical day and the parent-notice tab; it retains the school name and kids' language. The website and saved sample must still load; no live air-quality feed is needed. Full offline operation is not implemented.
- Built for UniHacks (UNICEF-inspired, problems affecting children), **Clean Air** track.

[Historical Delhi screenshot](screenshots/01-delhi-plan.png) — an earlier image kept for reference; the clip above is current.

## The problem
Children breathe faster than adults and their lungs are still developing. UNICEF's *Clear the Air for Children* (2016) estimated about 300 million children live where outdoor air is at least six times above international guidelines. The State of Global Air 2024 report (with UNICEF) linked air pollution to about 709,000 deaths of children under five in 2021. A teacher with a raw forecast still needs to translate it into period-by-period decisions and explain those decisions to parents. We have not yet validated this workflow with teachers.

## What it does
1. Pick Delhi, Mumbai, Bengaluru, Kolkata, Chennai or Lucknow (one click), or search any place.
2. Or tap **See a smog day: Delhi, 30 Nov 2026 (saved sample)** for a repeatable historical demonstration. This deliberately resets the demo settings described above; ordinary city/source changes preserve the teacher's mode and timetable. "Back to live data" retries the live forecast; a continuing outage keeps the historical warning.
3. See one plan verdict (derived from the scheduled periods) plus an hour-by-hour strip (green / amber / red, with shapes so it is not colour-only). Missing forecast hours show as incomplete, never green.
4. A school timetable (assembly, recess, lunch, PE, dismissal; start times editable) recolours itself. Amber and red slots show indoor or lighter swaps in English and Hindi. Dismissal has supervised waiting/pickup instructions; the school decides transport.
5. Every period card says **why** it is green, amber or red: the up-to-three-hour PM2.5 and PM10 averages at the worst hour, their CPCB sub-indices, which one is higher, and the cut-off it crossed (English and Hindi), so a teacher can check the decision by hand.
6. **Better slot, one tap:** an amber, red or incomplete recess/PE card can show a free time on the same day that scores better under the same thresholds (for example, in the 30 Nov Delhi sample, short recess at 10:30 is red, index 336; 15:00–15:20 would be amber, index 120). "Move to 15:00" moves it and every card and notice updates. The search uses 15-minute steps from 07:00 to 16:00, never overlaps another period, never starts before assembly ends or ends after dismissal starts, never suggests a time already past for today's live forecast (the button re-checks the clock when tapped; with no usable local time it suggests nothing), and the move applies to every day shown. It never treats missing hours as better, and does not move assembly or dismissal. It is arithmetic, not new health advice; the teacher decides.
7. Copy a ready parent notice in English and Hindi (WhatsApp / circular / print). Optional school name. A kids' page explains the colour in either language.
8. Standard and Cautious modes (Cautious lowers the project's thresholds).
9. If the live API is unreachable, preset cities fall back to a bundled historical snapshot, clearly labelled **HISTORICAL SAMPLE**, with dated labels and flagged notices, provided the website and sample can load. The banner says why (no answer within 8 seconds, or unreachable/unusable data) and offers "Try live data again". If the feed is slow, after 3 seconds the loading message explains the wait and offers "Use the saved sample now".
10. A location-timezone clock keeps dates and the current-hour marker moving. Notices retain a full UTC fetch timestamp, location timezone and a warning after 30 minutes; copy and print recalculate that warning. Thirty minutes is a prototype freshness policy, not a health guarantee.

## How it works
- Static site, vanilla JS ES modules, no build step, no backend, no API keys, no tracking.
- Data: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (hourly PM2.5, PM10, US AQI; CAMS model) called from the browser. Place search: Open-Meteo geocoding.
- `js/naqi.js`: CPCB National AQI (2014) particulate sub-indices for PM2.5 and PM10 (linear interpolation, worse of the two), used as an *indicative particulate index*, not the official AQI. Unit-tested at every band edge.
- `js/plan.js`: trailing mean over up to three hours, traffic-light thresholds, block evaluation (worst overlapped hour), green windows, day summary, `betterSlot` (free same-day slot with a better colour). Both pollutants require a valid current sample and two valid samples in a full three-hour window. At the series start a shorter one-/two-hour window requires at least half its samples, which can mean one sample. Invalid earlier values are excluded; insufficient coverage is flagged. Unit-tested.
- `js/content.js`: all English/Hindi text, notices and kid content.
- Thresholds (Standard: green up to NAQI 100, amber to 200, red above; Cautious: 50 / 150) are this project's suggested school policy, not official CPCB or WHO advice.

## Limitations (honest)
- Open-Meteo/CAMS is a coarse regional model (tens of km), not a sensor at the school. Local sources can make real air worse; check a local monitor (e.g. CPCB) too.
- The official CPCB AQI uses 24-hour averages and at least three pollutants; this app shows an indicative hourly particulate index only (up-to-three-hour mean with the coverage rule above, PM2.5 and PM10 both required) and is not comparable with WHO 24-hour values.
- Open-Meteo documents the global model at roughly 45 km resolution.
- The 20-minute amber limit and thresholds are project suggestions without a published school-health basis; teachers must review.
- Cached snapshots exist only for the six preset cities and are a point-in-time copy.
- Hindi text was written by the team's AI-assisted workflow and should be checked by a fluent speaker before real use.
- No real schools have used this yet. It is a prototype.

## Run locally
```
npm ci            # install the locked development dependencies
npm test          # dependency-free unit + DOM-substitute handler integration tests, Node 20+
npm run test:coverage  # experimental Node coverage report
npm run serve     # python3 -m http.server 48217, then open http://localhost:48217
# In another terminal, with a Playwright Chromium installation:
npm run test:browser -- http://localhost:48217  # deterministic fixtures; no external feed needed
npm run test:browser -- http://localhost:48217 /private/tmp/breathe-real --real-feed  # optional network diagnostic
```

If Chromium is missing, install it with `npx playwright install chromium`. Browser screenshots go to a new temporary directory by default, preserving the supplied historical screenshots. The optional real-feed diagnostic reports fallback as **live feed not verified**; it is not a deterministic correctness result. `npm run snapshot` replaces the bundled historical data with a new API fetch; review and authorize that separately rather than treating it as a test.

**Verification scope:** the current release is identified by its Git commit. To check it, run `npm test` (64 Node tests on branch `ecc-pass-4dec`) and `npm run test:browser` against a local server or the public URL. Builder-run on 3 Dec 2026, after the round-5 search-race fix: 46 Node tests and 94 fixture browser checks passed locally, and the same browser suite passed against the public URL after deployment. These are builder-reported results, not independent review. On 4 Dec 2026 the `ecc-pass-4dec` branch (better slot, fallback reason, slow-feed notice, past-hour contrast) passed 64 Node tests and 113 fixture browser checks locally, and axe-core found 0 violations in the same six states; that branch had not been deployed when these results were recorded. Older records are historical: [CODEX_CHANGES.md](CODEX_CHANGES.md) describes the undeployed 2 Dec round-4 snapshot, and its hash manifest [docs/VERIFICATION.json](docs/VERIFICATION.json) no longer matches several current files. This static project has no build script. Automated axe-core (WCAG 2.x A/AA) found no violations in six desktop/phone-width states, and Lighthouse scored 99 performance / 100 accessibility (desktop) after a layout-shift fix; automated scores are not assistive-technology testing. A physical phone, assistive technology, fluent Hindi review and teacher use remain unverified. DOM substitutes test handlers, not browser behavior.

## Evaluation plan (targets, not results)
No teacher evaluation yet; our target is a correct plan and reviewed notice within two minutes. Other targets: no contradictory decisions; correct reading of incomplete or historical states; Hindi text checked by a fluent reader.

The owner's private submission package (kept outside this repository) includes the teacher protocol, an empty results worksheet, and a repeatable historical demo sequence. Do not present these targets or automated checks as observed community impact.

## Privacy and safety
No accounts, no cookies, no analytics, no child data. The optional school name is kept only in the page. Strict CSP; all dynamic text is inserted with `textContent`.

## Sources and credits
- Open-Meteo Air Quality API, Copernicus Atmosphere Monitoring Service (CAMS) data.
- CPCB National Air Quality Index (2014) breakpoints: https://cpcb.nic.in/air-quality-standard/
- WHO Global Air Quality Guidelines 2021 (24-hour PM2.5 15 µg/m³, PM10 45 µg/m³).
- UNICEF, *Clear the Air for Children* (2016): https://www.unicef.org/reports/clean-air-children
- Health Effects Institute / UNICEF, *State of Global Air 2024*: https://www.stateofglobalair.org/

## AI use
Built with Claude Code and Codex. AI assisted implementation, tests and draft English/Hindi copy; no AI is called at runtime.

Each colour follows CPCB particulate breakpoints plus the project's disclosed policy, with the arithmetic shown for review. Those breakpoints do not validate the activity thresholds or 20-minute rule. The automated tests above check this arithmetic; teacher, Hindi-speaker and assistive-technology review remain to be done.

## Built during the hackathon
Everything in this repository was written during the UniHacks submission period; there is no earlier code.
