# NoticeLens follow-up verification

This report covers the follow-up to `ca96020`. The scholarship check used the supplied single-page test PDF on the local device. The file, local path and generated test artifacts stay out of Git.

## Fixed and verified

### Scholarship information and evidence

- The original PDF used roughly 11-point text with 20 points between lines in the same paragraph. The reader now checks the spacing and alignment within each column, preserves list and paragraph boundaries and retains the source lines on the device. The complete stipend sentence appears once. The second line no longer becomes a separate eligibility condition.
- The 85% Mathematics, Physics and Chemistry minimum reached the local analysis on the original file. The Overview previously limited the eligibility preview to two findings. It now shows every condition. The browser check found the same minimum in Overview, Eligibility, Requirements and Evidence, and checked the threshold at 84 and 85 percent. The stored-record test also removed the original condition before reopening the record. The reader recovered it from the saved text.
- Findings that point to the same page and passage use one evidence record with the associated roles and source offsets. Citizenship appears once. An instruction to email the application before the deadline no longer creates a second unresolved date. Clicking each tested citation highlighted the correct page-one text. Separate percentages, applicant conditions and parent conditions remain distinct.
- The original scholarship workflow passed in Chrome, Edge, Firefox and Playwright WebKit. A temporary WebKit profile initially rejected IndexedDB File and Blob records. When a browser rejects that file format, NoticeLens can retry the same transaction using the original bytes and metadata. The PDF downloaded after an offline reload at 360 pixels matched the input byte for byte in each browser. Private browsing data can still disappear when the session ends.
- The student edition analyzes the text on the device. There is no live model response in this path. The checks cover existing saved results as well as new local analyses. Unrecognized eligibility lines prompt a review of the source.

### Dates, Planner and reminders

- Dated events are sorted by calendar day before confidence is considered. Tests deliberately put the April event first in the source and marked March as unclear. March 15, 2027 appeared before April 10. Events without an identified day appear separately.
- The Planner example produces **Ethiopian Stem Scholarship 2027** and **2027-03-15**. The complete expression remains visible, including **Megabit 6, 2019 E.C.** The Gregorian and Ethiopian readings must agree in the Ethiopic calendar in UTC. Tests cover both orders, one calendar, conflicts, incomplete dates, ranges, multiple deadlines, brackets and chat timestamps.
- **Dates → Reminders and calendar** uses the existing device schedule. Adding, editing and removing a rule changes only that notice and day. The notice and Settings exports use one event per notice and day. Muted dates have no calendar alarms. The personal Planner export remains separate.
- A conflicting calendar pair needs an explicit choice before it can schedule a reminder. The user can confirm the Gregorian candidate after checking with the issuer. That choice applies to this device and the exact source quote. It does not change the document or its evidence. Offline undo removed the candidate from the next export. Already imported calendar copies must be changed in the calendar app.

### Accounts, language and offline access

- The landing page, workspace and Settings expose the same Google and guest options. Mobile navigation retains access to the account action. The standard desktop path tries a Firebase popup. A blocked or unsupported popup can retry through the configured same-site redirect. Mobile and standalone sessions prefer that redirect. Closing a popup intentionally leaves the page open and offers a retry. Unsaved work prevents automatic navigation away.
- Firebase emulators completed popup and redirect success, cancellation and retry, restored routes, session reload, sign-out and offline access. Tests also covered disabled storage, guest access, duplicate attempts, account isolation and two-device sync. No email or password flow was added.
- The language control now renders its list and options using the active theme. The browser checks open the list and test contrast, visible focus, keyboard selection, dismissal, touch actions, language persistence, Settings and the sample link. Both the sample explanation and the translated demo use the Amharic Gregorian date. The English source remains available. The language badge describes the document. Byte, KB, MB and GB labels use the interface language.
- Regression checks cover direct `/#new`, dark primary buttons, the Amharic offline reminder text and account errors, notice search, checklists, offline deletion and relaunch of an installed app.

## Fixed but not fully verified

- Synthetic users completed authentication in Firebase emulators. No real Google identity or consent screen was submitted. Live session creation and a real user's account persistence require that person's consent.
- The layout checks use browser viewports, desktop browsers, simulated touch input and an installed Chromium app. Embedded-browser checks use synthetic Telegram and WhatsApp identifiers. A recognized embedded browser offers guest access and guidance to open an external browser. Compatibility inside those native applications is unverified.
- Recovery works from the text saved with a notice. A page that was never extracted, or an illegible scan, can still require a fresh import or a check against the original.

## Still unresolved

The optional two-device PDF backup check received an empty response for the original PDF in the installed Chrome and Edge test environments. The same test passed in a clean Playwright Chromium session with the same local Firebase emulators. Images also worked in the installed browsers. The difference appears specific to local handling of PDF requests. The exact cause is unconfirmed. Production has no original-file backup bucket configured. Local saves, reading and calendar export do not depend on that service.

## Reproducing the checks

Use the setup and fixture commands in the [README](../README.md#verification). The ordinary checks used a local production build with no emulator flags. Each test gets a disposable browser profile.

- Static checks passed with `npm run typecheck`, Oxlint with warnings denied, and `npm test` (77 tests). `npm run build` completed the Next.js production build and service worker verification. The dependency audit reported zero known vulnerabilities.
- The production-build browser run passed 26 suites. These include `test:qa`, `test:opportunities`, `test:ui`, `test:landing`, `test:reminders`, `test:background`, `test:responsive`, `test:large-text`, `test:install`, `test:provider`, `test:extraction`, `test:screenshots`, `test:live-research`, the Planner, theme and video tests, and the original scholarship check. The public provider test uses a predefined public page and fictional data.
- With a separate local build and the [Firebase emulators](accounts.md#local-verification), `npm run test:cloud` passed the 69 rules checks, redirect, account access and two-device sync suites in clean Chromium. The two sign-in suites also passed with the installed browsers.
- Run `node tests/language-menu.mjs` for Chromium or append `firefox` or `webkit` after installing the corresponding Playwright browser. The menu checks passed in Chrome, Edge, Firefox and WebKit. WebKit on Windows is a browser-engine check. An iPhone was not tested.
- To repeat the scholarship check, set `NOTICE_PDF` to the path of the original scholarship fixture and run `node tests/scholarship.mjs` against the local server. It accepts the same optional browser argument as the language test. The test restricts its target to loopback, checks network requests and stores screenshots only under ignored `test-results/`. The unit tests use independent variations of the conditions.

## Files and deployment

| Area | Main changes |
| --- | --- |
| Account | `components/account.tsx`, `components/use-account.ts`, `components/app.tsx`, `components/shell.tsx`, `components/landing.tsx`, `lib/cloud/sign-in.ts`, `app/account.css`, `docs/accounts.md` |
| Document | `lib/analysis.ts`, `extract.ts`, `layout.ts`, `eligibility.ts`, `evidence.ts`, `passage.ts`, `reconcile.ts`, `types.ts`, `lib/cloud/model.ts`, `lib/local-file.ts`, `lib/cloud/sync.ts`, `components/preview.tsx`, `components/insights.tsx` |
| Dates | `lib/calendar-dates.ts`, `database.ts`, `opportunity.ts`, `planner.ts`, `reminders.ts`, `reminder-calendar.ts`, `timeline.ts`, the Planner, timeline, notice alerts, reminder settings and workspace components, `app/planner.css`, `app/reminders.css` |
| Language and QA | `components/common.tsx`, `components/research-source.tsx`, `lib/example.ts`, `app/landing.css`, npm manifests, browser helpers and regression tests under `tests/`, README and this report |

The release uses the existing Vercel and Firebase projects. No database migration, additional secrets, new sign-in provider or new storage bucket is required. Keep Google enabled, authorize the exact Vercel host in Firebase, and register the same-site `/__/auth/handler` URL in the Google web client. Retain the existing web app configuration and `FIREBASE_AUTH_DOMAIN` described in [Optional accounts and sync](accounts.md). Leave the emulator flag disabled on Vercel.
