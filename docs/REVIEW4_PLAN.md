# Plan: Round-4 reliability and judge handoff

> **Historical plan (2 Dec 2026).** The app-local submission package it mentions was later removed; the owner's package is private and outside this repository.

Approved scope: the owner's current request pre-approves this plan and local implementation. No additional sign-off is needed. No commits, pushes, deployments, registration or submission.

## Problem and goal
Round 4 identifies an unsupported offline promise, contradictory release documentation, and a sample button that preserves exploratory settings. Make the local artifact truthful, repeatable and reviewable without adding product scope.

## Existing system and constraints
Extend the static vanilla-JS application, existing DOM-handler tests and Playwright suite. Preserve all bundled historical data/frozen sets and dependencies. The writable workspace is `app/`; parent handoff files are read-only. No installed project skills were found. Human evidence cannot be produced by automated checks.

## Implementation order and acceptance
1. Remove the offline promise: website and saved sample must load; API outage fallback is distinct from full offline support.
2. Test and implement an explicit demo reset to Delhi, Standard, default timetable, first historical date and parent notice. Preserve school name/language; ordinary city/source changes keep teacher settings. Demo should repeat after prior mode/time/day edits. Explain the reset in UI copy.
3. Restore an app-local authoritative submission package, repair public README links and distinguish historical builder reports, current local verification and unverified production parity. Prepare the red 08:30 (361) → amber 14:00 (137) PE story within 25 seconds; retain no-teacher-results disclosure.
4. Run Node tests/coverage, deterministic desktop/mobile browser checks and available static-artifact validation. Record exact commands/results and environment blocks. Use a source hash manifest to identify the tested local version. No production verification or publication is implied.
5. Review the final diff and overwrite `CODEX_CHANGES.md` with changes, results and skipped work.

## Human-dependent work
Skip actual teacher observations and feedback retest, fluent Hindi/practical-school review, video/voiceover and physical-device/assistive-technology/native-print checks. Provide the existing protocol and a blank results worksheet; never invent outcomes.

## Risks and verification limits
Playwright/server launch may be sandbox-blocked. DOM substitutes do not establish browser behavior. Historical samples must remain labelled in screen/copy/print. Parent documentation cannot be reconciled in place from this workspace; the app-local package must explicitly supersede it for this pass. Local changes are undeployed.
