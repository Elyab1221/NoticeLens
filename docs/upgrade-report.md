# NoticeLens student workspace

Local verification on 26 December 2026 used an isolated Chrome profile and fictional documents. Nothing was pushed, published or provisioned in a production cloud account.

## What changed

| Student action | Where to start |
| --- | --- |
| Read and verify a notice | **New Analysis → Read document**. Open a finding to see the original page, quotation, evidence status and extracted-text highlight. |
| Check the rules | **Eligibility**. Enter optional details, compare each supported condition and remove answers when finished. Missing, conditional or unclear criteria stay undecided. |
| Look up an announcement | **Research**. Check a supported public page or supply an excerpt, review the citation and compare conflicting requirements and dates. |
| Prepare and track | **Checklist** for the roadmap, personal steps and notes. **My Opportunities** for search, stage, progress and deadlines. **Planner** for dates across notices. |
| Work across devices | **Settings → Account and sync**. Confirm which records to link. Original file backup and preference sync are separate choices. Guests continue locally. |

The existing uploader, PDF.js viewer, OCR, source-linked reader, saved files, recurring reminders, calendar export, sharing, demo video, themes and installable PWA remain. The app upgrades the existing device database in place.

## Verified locally

- The Next.js production build, offline-worker validation, TypeScript, 44 local tests, dependency audit and an npm clean-install dry run passed.
- Chrome checked PDF, scanned PDF, JPEG and PNG input, unreadable and malformed files, missing criteria, GPA and grade comparisons, conflicting dates, page navigation, local translations, search and progress. English and Amharic layouts were checked at phone, tablet and desktop sizes with accessibility checks on selected views.
- An installed test PWA reopened offline, caught up on a reminder, displayed evidence, saved checklist changes and retained them through a second restart. A separate upgrade test preserved a version 4 library including its original file, translation, reminder receipt and planner item.
- All five [provider pages](research.md) returned real passages during testing. The browser checked citations, explicit replacement, a simulated provider outage and offline access. The service worker cache contained no API responses.
- The Firebase emulators passed 69 Firestore and Storage rules checks. Synthetic accounts in separate browser profiles exercised migration, original backup consent, offline edits, reconnect, conflict resolution, sign-out, account isolation and deletion. Background push tests used a simulated subscription.

## Before release

- **Cloud AI** remains a release blocker for this student audience. [Google’s Gemini API terms](https://ai.google.dev/gemini-api/terms#age-requirements) exclude clients likely to be accessed by minors. The existing integration is retained. Gemini Search grounding was not added, and live AI was not verified. Resolve this exposure before a student launch.
- **Coverage** is limited. Local parsing and bilingual phrase drafts can miss unfamiliar wording. Compare the original. Research uses selected pages or supplied material. It cannot certify current eligibility or discover every update.
- **Accounts** require a reviewed Firebase project, authorized domains and deployed rules. Configure `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`, `FIREBASE_WEB_API_KEY` and optionally `FIREBASE_STORAGE_BUCKET`. Live Google OAuth and cloud storage remain untested. See [account setup](accounts.md).
- **Run locally** with Node 24, `npm ci`, `npm run build` and `npm run start -- -H 127.0.0.1 -p 3210`. The guest workflow needs no cloud setup. For an approved release, follow the [HTTPS deployment checks](../README.md#deployment) with the Next.js preset on Vercel. Background push requires the optional `NOTICELENS_PUSH` secret.
