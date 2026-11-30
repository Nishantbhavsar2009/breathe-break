# Breathe Break

**Should kids play outside right now?** Pick your school's city and Breathe Break turns live and forecast air quality into a teacher-friendly recess and PE plan: green, amber or red by hour, indoor-activity swaps, a parent notice in English and Hindi, and a kid-friendly explainer.

- Live demo: https://breathe-break.vercel.app (no sign-up)
- Built for UniHacks (UNICEF-inspired, problems affecting children), **Clean Air** track.

![Delhi plan](screenshots/01-delhi-plan.png)

## The problem
Children breathe faster than adults and their lungs are still developing. UNICEF's *Clear the Air for Children* (2016) estimated about 300 million children live where outdoor air is at least six times above international guidelines. The State of Global Air 2024 report (with UNICEF) linked air pollution to about 709,000 deaths of children under five in 2021. In many Indian schools, whether recess or PE happens outdoors is decided by guesswork, even though the air-quality data exists.

## What it does
1. Pick Delhi, Mumbai, Bengaluru, Kolkata, Chennai or Lucknow (one click), or search any place.
2. See a day verdict plus an hour-by-hour strip (green / amber / red, with shapes so it is not colour-only).
3. A school timetable (assembly, recess, lunch, PE, dismissal; start times editable) recolours itself. Amber and red slots show indoor or lighter swaps in English and Hindi.
4. Copy a ready parent notice in English and Hindi (WhatsApp / circular / print). Optional school name.
5. A kids' page (English / Hindi) explains the colour in simple words.
6. Standard and Cautious (asthma / young children) modes.
7. If the live API is unreachable, preset cities fall back to a saved snapshot, clearly labelled **CACHED SNAPSHOT**.

## How it works
- Static site, vanilla JS ES modules, no build step, no backend, no API keys, no tracking.
- Data: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (hourly PM2.5, PM10, US AQI; CAMS model) called from the browser. Place search: Open-Meteo geocoding.
- `js/naqi.js`: CPCB National AQI (2014) sub-index for PM2.5 and PM10 (linear interpolation between breakpoints, worse of the two). Unit-tested at every band edge.
- `js/plan.js`: hourly 3-hour trailing mean, traffic-light thresholds, block evaluation (worst overlapped hour), green windows, day summary. Unit-tested.
- `js/content.js`: all English/Hindi text, notices and kid content.
- Thresholds (Standard: green up to NAQI 100, amber to 200, red above; Cautious: 50 / 150) are this project's suggested school policy, not official CPCB or WHO advice.

## Limitations (honest)
- Open-Meteo/CAMS is a coarse regional model (tens of km), not a sensor at the school. Local sources can make real air worse; check a local monitor (e.g. CPCB) too.
- Official NAQI uses 24-hour averages and more pollutants; this app shows an indicative hourly particulate index only.
- Cached snapshots exist only for the six preset cities and are a point-in-time copy.
- Hindi text was written by the team's AI-assisted workflow and should be checked by a fluent speaker before real use.
- No real schools have used this yet. It is a prototype.

## Run locally
```
npm test          # unit tests (node:test, Node 20+)
npm run serve     # python3 -m http.server 48217, then open http://localhost:48217
npm run snapshot  # refresh data/snapshots.json from the live API
npm i -D playwright && node scripts/smoke.mjs http://localhost:48217   # headless smoke test + screenshots
```

## Privacy and safety
No accounts, no cookies, no analytics, no child data. The optional school name is kept only in the page. Strict CSP; all dynamic text is inserted with `textContent`.

## Sources and credits
- Open-Meteo Air Quality API, Copernicus Atmosphere Monitoring Service (CAMS) data.
- CPCB National Air Quality Index (2014) breakpoints: https://cpcb.nic.in/air-quality-standard/
- WHO Global Air Quality Guidelines 2021 (24-hour PM2.5 15 µg/m³, PM10 45 µg/m³).
- UNICEF, *Clear the Air for Children* (2016): https://www.unicef.org/reports/clean-air-children
- Health Effects Institute / UNICEF, *State of Global Air 2024*: https://www.stateofglobalair.org/

## AI use
Built with Claude Code and Codex; the team reviewed, directed and tested all code.

## Built during the hackathon
Everything in this repository was written during the UniHacks submission period; there is no earlier code.
