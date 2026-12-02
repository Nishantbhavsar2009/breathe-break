# PRD: Remaining UniHacks review work

## 1. Problem
Most REVIEW/REVIEW2 fixes already exist at baseline `96ace3a`. Remaining gaps weaken trust in a teacher's plan and the evidence behind the handoff.

## 2. Goal
Finish feasible review code/docs work without fabricated outcomes or external publication.

## 3. Success Criteria
Dismissal agrees across every audience; actual location time drives dates/markers; exported timestamps identify an instant; deterministic tests assert edits, mobile interactions and exports; all runnable tests pass and blocked checks are identified.

## 4. Users
Teachers, parents, children, and judges reviewing the prototype.

## 5. Scope
In scope: targeted reliability, regression tests, accurate README and local submission handoff. Out of scope: deployment, submission, registration, teacher outreach, recordings, fluent Hindi approval, new product features.

## 6. Existing System Check
Read root CLAUDE.md/AGENTS.md, parent REVIEW.md/REVIEW2.md/NOTES.md/SPEC.md/SUBMISSION_PACKAGE.md; inspected all app modules, existing tests and smoke suite. Baseline working tree clean; 23 unit tests pass. No installed project skills or navigation guide found; specialized explorer unavailable (unsupported model), standard read-only agent used instead.

## 7. Constraints
Static vanilla JS, no new dependencies or secrets. Only app/ and temporary directories writable; parent handoff docs cannot be edited here. Chromium launch and local server binding are restricted in this sandbox.

## 8. Proposed Approach
Extend existing clock/content and test surfaces. Keep historical data labelled and teacher evaluation targets unclaimed.

## 9. Implementation Plan (score gain per hour)
1. Close remaining dismissal and time/export consistency gaps with regression tests.
2. Make correctness smoke tests deterministic and strict; separate optional real-feed diagnostics.
3. Correct documentation, prepare a repeatable historical demo and teacher evaluation worksheet.
4. Run full available verification; document results and unresolved environment limits.

## 10. Risks
Hindi additions still need fluent review. Browser automation may be blocked. Local changes will differ from the published site until a separately authorized deployment.

## 11. Open Questions
Human-only teacher evaluation, Hindi review and recording remain pending. No implementation question blocks the scoped code/docs work.

## 12. Approval
The user's current request explicitly authorizes implementing remaining review code/docs work and tests. No commits, pushes, deployments or submissions are authorized.

---

## Changes made (2 December 2026)

Implemented in score-gain-per-hour order after checking what was already fixed:

1. **Finish trust/decision consistency.** Dismissal no longer appears under “light outdoor play” in either summary, and the child period list now gives teacher-supervised waiting/pickup instructions. Cards and notice period lines keep the existing dismissal policy. The location clock now uses the device instant plus the location's IANA timezone, rather than advancing a possibly delayed API sample. Missing `current.time` no longer removes the current-hour marker. Midnight and daylight-saving transitions are covered. Invalid/missing timezone returns no relative clock instead of silently using the device timezone.
2. **Keep provenance and freshness in exports.** Live and historical notices include full ISO UTC fetch/save timestamps and the location timezone. Copy and native `beforeprint` recalculate staleness immediately, including between periodic ticks. The existing >30-minute warning and historical warning remain inside the notice text, so print does not rely on the hidden freshness strip. The production-only test hook was removed; the smoke suite exercises the registered timer. Timetable edits replace the schedule entry without mutating it.
3. **Make browser verification reproducible and strict.** The default smoke suite intercepts air-quality/search fixtures and blocks unexpected external requests. It now checks actual PE edits, each named period's bilingual notice line, delayed/missing API sample clocks, automatic timer updates, full-text clipboard results in both languages, print visibility, mobile notice jump/copy/language tabs/overflow, and continuing-outage retries. Clipboard failure is no longer counted as success. Real-feed checking is an opt-in diagnostic (`--real-feed`) that explicitly reports fallback as live feed unverified. Screenshots default to a new temporary folder instead of overwriting the supplied historical assets.
4. **Disclose the actual averaging rule.** Method and README explain current-sample requirements, two-of-three valid samples, invalid earlier values excluded from means, and shorter one-/two-hour windows at the series start. Added regression assertions for those boundary cases. The existing calculation policy was not changed.
5. **Make the handoff reviewable and honest.** README distinguishes local results from production, DOM substitutes from browser checks, and proposed evaluation from observed impact. Added app-local `SUBMISSION_PACKAGE.md`, based on the supplied parent package, with corrected claims, blank adult evaluation worksheet, and a repeatable two-minute historical story. A regression verifies the bundled Delhi 30 Nov sample: red assembly/recess/lunch, amber 14:00 PE and dismissal; moving PE to 08:30 changes it to red and changes both notices. This is a snapshot result, not a guaranteed live forecast.

### Existing work retained, not claimed as new

Baseline `96ace3a` already contained the earlier MUST FIX corrections: date-neutral copy; negative/non-numeric concentration handling; missing-hour coverage; timestamp alignment/calendar/order validation; historical dates/banners; initial-load guards; keyboard tabs; mobile notice shortcut and collapsed swaps; teacher evaluation targets and a two-minute script. Those implementations were read and their existing tests retained. The prior “23 tests” references were accurate for that baseline; this pass adds tests rather than merely changing a claimed count.

## Files touched

| Files | Purpose |
|---|---|
| `js/clock.js`, `js/app.js`, `js/content.js` | Location clock, export provenance/staleness, dismissal consistency, immutable timetable entry update |
| `index.html` | Explain exact averaging/coverage policy |
| `scripts/smoke.mjs`, `package.json` | Strict deterministic browser suite, optional live diagnostic, coverage/browser commands |
| `test/clock.test.js`, `test/content.test.js`, `test/app.test.js`, `test/helpers/dom.js`, `test/plan.test.js` | New pure-function and actual-handler regressions; stronger existing assertions; supplied snapshot demo check |
| `README.md`, `SUBMISSION_PACKAGE.md`, `CODEX_CHANGES.md` | Accurate local handoff, evaluation/demo preparation and this record |

No dependencies added; lockfile, snapshot data, supplied screenshots, secrets and deployment configuration were not modified.

## Tests run and results

Environment: Node **26.8.2**. No build step or separate lint script exists.

| Command/check | Result |
|---|---|
| Baseline `npm test` | **23 passed, 0 failed** |
| New targeted clock/content tests before fixes | **5 failed as expected** (old sample clock, generic dismissal, missing historical source timestamp) |
| Final `npm test` | **36 passed, 0 failed**, including five actual-handler subtests using a minimal DOM substitute |
| `npm run test:coverage` | **36 passed, 0 failed**; production JS aggregate coverage recorded below |
| `node --check js/app.js` and `node --check scripts/smoke.mjs` | Passed; other changed modules are parsed/executed by the Node suite |
| `git diff --check` | Passed |
| `npm run test:browser -- http://localhost:48217 /private/tmp/breathe-break-final-check` | **BLOCKED, exit 1 before any assertions**: Chromium macOS MachPortRendezvousServer permission denied (1100). This is not a browser pass. |
| `npm run serve` | **BLOCKED**: socket binding denied, `PermissionError: [Errno 1] Operation not permitted` |
| Alternate browser tool | Existing-page inventory readable, but opening a test tab was rejected: “MCP tool call requires approval, but approval policy is never.” No alternate browser assertions ran. |

The Node integration tests execute the actual `app.js` handlers with substitute DOM/fetch/clock/clipboard objects. They verify delayed loading, source timestamp, dismissal child/summary rendering, stale-copy and native-beforeprint handler wiring, hourly movement and midnight labels. They do **not** verify browser clipboard permissions, visual layout, native print rendering or assistive technology. The full browser suite cannot honestly be described as green in this environment. Rerun it on a machine permitting local server/Chromium before recording or submitting.

Aggregate production-JS coverage: **90.08% lines, 84.90% branches, 83.93% functions** (before a four-line formatting-only expansion in the timetable handler; final figures updated below if changed). Coverage describes Node execution, including DOM substitutes, not browser/real-world validation.

## Review-item disposition

| Review item | Disposition |
|---|---|
| REVIEW SHOULD FIX 1 / REVIEW2 top change 1: teacher evaluation | Targets/protocol already existed; added blank worksheet and prepared scenarios. Actual teachers and feedback-driven changes remain human-dependent. |
| REVIEW SHOULD FIX 2: repeatable walkthrough | Existing return-to-live workflow retained; historical sequence now specified and regression-checked. Continuing outage explicitly keeps warnings. |
| REVIEW SHOULD FIX 3 / REVIEW2 SHOULD FIX 1: stronger smoke | Implemented strict fixtures/assertions; execution remains environment-blocked, not marked complete verification. |
| REVIEW SHOULD FIX 4 / REVIEW2 trust defect 2 | Fixed remaining location-clock lag and export timestamp/freshness gaps; Node regressions pass. Actual browser print/clipboard remains pending. |
| REVIEW SHOULD FIX 5: mobile notice workflow | Existing jump link and collapsed suggestions retained; added interaction/overflow assertions. No fresh mobile verification claimed. |
| REVIEW2 SHOULD FIX 2: averaging gaps | Full rule disclosed and regression-tested. |
| REVIEW2 SHOULD FIX 3: timestamps | Already implemented; retained passing malformed/calendar/ordering regressions. |
| REVIEW2 SHOULD FIX 4: block-specific dismissal | Finished summary and children’s content in both languages. |
| REVIEW2 SHOULD FIX 5: handoff consistency | README and app-local package corrected; parent docs are read-only here. |
| REVIEW2 top change 2: close trust defects and demonstrate | Earlier fixes retained, residual gaps fixed and Node tests pass; browser demonstration still blocked. |
| REVIEW2 top change 3: two-minute story | Recording setup and exact historical edit prepared; video/phone recording skipped per request. |

## Items skipped and why

- **2–3 teacher observations and a real feedback-driven revision:** requires consenting adult teachers and actual observations. No fabricated times, testimonials or impact results.
- **Fluent Hindi review:** requires a fluent human reader; new dismissal copy is still AI-assisted draft text.
- **Video, voiceover and physical-phone pass:** requires the owner. Existing screenshots were not regenerated or represented as current.
- **Browser desktop/mobile, native clipboard and print verification:** implemented tests, but this environment blocks Chromium/server launch and rejects an alternate browser tab. Production/live feed availability was not reverified; optional network diagnostic was not run.
- **Parent `SUBMISSION_PACKAGE.md`, `SPEC.md`, `NOTES.md` and root `STATUS.md`:** outside the writable app workspace. Created the corrected local package here; parent package still needs owner reconciliation. Parent SPEC already avoids guaranteed live city colours; parent NOTES records the prior round rather than this pass.
- **Dataset refresh, public deployment, Git commit/push, registration/terms/Devpost draft/submission, paid actions, outbound messages:** not performed. They are either explicitly forbidden by the task or outside its authorized local work.

## Next recommended step

On a browser-capable machine: start the local server, run `npm run test:browser -- http://localhost:48217`, inspect native print/mobile output, then ask teachers and a fluent Hindi reader to use the prepared protocol. Keep this local package's pending checks and no-pilot disclosure until real results exist. Any public deployment or submission remains a separate owner action.

## Checkpoint

- **Context:** remaining local UniHacks review code/docs work.
- **Decisions:** extend the static app; preserve prototype/historical qualifications; keep human evidence unclaimed.
- **Current state:** code/docs/tests updated locally; Node suite green; browser execution blocked; no external mutation.
- **Open threads:** browser checks, parent handoff reconciliation, teacher evidence, fluent Hindi review and recording.
- **Risks/watchouts:** local code differs from production; device clock accuracy is assumed; refreshed snapshots require rechecking the historical demo; Node coverage does not establish usability or health benefits.
