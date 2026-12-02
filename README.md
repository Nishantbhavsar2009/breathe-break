# Breathe Break

**Should kids play outside right now?** Pick your school's city and Breathe Break turns live and forecast air quality into a teacher-friendly recess and PE plan: green, amber or red by hour, indoor-activity swaps, a parent notice in English and Hindi, and a kid-friendly explainer.

- Public demo link: https://breathe-break.vercel.app (no sign-up). **Judges: tap "See a smog day"** (or open https://breathe-break.vercel.app/?demo=1) to see a saved, clearly labelled Delhi sample from 30 Nov 2026 where the morning periods turn red. It works even if the live feed is down.
- Built for UniHacks (UNICEF-inspired, problems affecting children), **Clean Air** track.

![Delhi plan](screenshots/01-delhi-plan.png)

## The problem
Children breathe faster than adults and their lungs are still developing. UNICEF's *Clear the Air for Children* (2016) estimated about 300 million children live where outdoor air is at least six times above international guidelines. The State of Global Air 2024 report (with UNICEF) linked air pollution to about 709,000 deaths of children under five in 2021. A teacher with a raw forecast still needs to translate it into period-by-period decisions and explain those decisions to parents. We have not yet validated this workflow with teachers.

## What it does
1. Pick Delhi, Mumbai, Bengaluru, Kolkata, Chennai or Lucknow (one click), or search any place.
1b. Or tap **See a smog day: Delhi, 30 Nov 2026 (saved sample)** for a one-tap demo of a high-pollution day (historical data, labelled as such; "Back to live data" returns to the live forecast).
2. See one plan verdict (derived from the scheduled periods) plus an hour-by-hour strip (green / amber / red, with shapes so it is not colour-only). Missing forecast hours show as incomplete, never green.
3. A school timetable (assembly, recess, lunch, PE, dismissal; start times editable) recolours itself. Amber and red slots show indoor or lighter swaps in English and Hindi. Dismissal has supervised waiting/pickup instructions; the school decides transport.
3b. Every period card says **why** it is green, amber or red: the 3-hour PM2.5 and PM10 averages at the worst hour, their CPCB sub-indices, which one is higher, and the cut-off it crossed (English and Hindi), so a teacher can check the decision by hand.
4. Copy a ready parent notice in English and Hindi (WhatsApp / circular / print). Optional school name.
5. A kids' page (English / Hindi) explains the colour in simple words.
6. Standard and Cautious modes (Cautious lowers the project's thresholds).
7. If the live API is unreachable, preset cities fall back to a bundled historical snapshot, clearly labelled **HISTORICAL SAMPLE**, with dated labels and flagged notices.
8. A location-timezone clock keeps dates and the current-hour marker moving. Notices retain a full UTC fetch timestamp, location timezone and a warning after 30 minutes; copy and print recalculate that warning. Thirty minutes is a prototype freshness policy, not a health guarantee.

## How it works
- Static site, vanilla JS ES modules, no build step, no backend, no API keys, no tracking.
- Data: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (hourly PM2.5, PM10, US AQI; CAMS model) called from the browser. Place search: Open-Meteo geocoding.
- `js/naqi.js`: CPCB National AQI (2014) particulate sub-indices for PM2.5 and PM10 (linear interpolation, worse of the two), used as an *indicative particulate index*, not the official AQI. Unit-tested at every band edge.
- `js/plan.js`: trailing mean over up to three hours, traffic-light thresholds, block evaluation (worst overlapped hour), green windows, day summary. Both pollutants require a valid current sample and two valid samples in a full three-hour window. At the series start a shorter one-/two-hour window requires at least half its samples, which can mean one sample. Invalid earlier values are excluded; insufficient coverage is flagged. Unit-tested.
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

Current run (2 Dec 2026, after the demo/why-line pass): all 40 Node tests pass (including six handler subtests); the headless Playwright suite passes against the local app (fixtures, desktop and phone-size, clipboard, print emulation, one-tap demo and why-lines). Not verified: a physical phone, assistive technology, fluent Hindi review, any teacher use. DOM substitutes test handlers, not browser behavior.

## Evaluation plan (targets, not results)
No teacher test has been run yet. Targets: a correct plan and notice in under two minutes; no contradictory decisions; correct reading of incomplete or historical states; Hindi text checked by a fluent reader.

The [local submission package](SUBMISSION_PACKAGE.md) includes the owner protocol, an empty results worksheet, and a repeatable historical demo sequence. Do not present these targets or automated checks as observed community impact.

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

**Why there is no AI model in the app:** deciding whether children go outside is a safety call, so every colour follows published CPCB breakpoints and this project's stated cut-offs, and each period shows its own arithmetic ("Why red: ..."). A language model could phrase things nicely but could also invent health advice, and an in-browser model would add a large download for teachers on school Wi-Fi or phone data. The forecast itself comes from the CAMS atmospheric model (physics and data assimilation), not machine learning. We chose auditable rules over AI on purpose. This pass's automated checks and remaining human review are documented in CODEX_CHANGES.md.

## Built during the hackathon
Everything in this repository was written during the UniHacks submission period; there is no earlier code.
