# NoticeLens

**Don't just read a document. Understand your opportunities.**

NoticeLens helps Ethiopian students read scholarship and admission announcements in English or Amharic, check conditions against the original, prepare applications and track deadlines. You can work as a guest. Optional accounts let you sync selected opportunities across devices.

**Upload → Understand → Research → Evaluate → Plan → Track**

[Upgrade report](docs/upgrade-report.md) · [Research guide](docs/research.md) · [Account setup](docs/accounts.md) · [Run locally](#try-it-locally)

> Built individually for **AIGEN Hackathon 2026** (*"Build with AI. Solve Real Problems."*, December 17–21, 2026; extended deadline December 25, 2026), organized by **AIGEN Club** for Ethiopian high school students.  
> Platform: [aigenr.vercel.app](https://aigenr.vercel.app/) · Updates: [t.me/aigenrh](https://t.me/aigenrh)

---

## Why I Built It

The idea for **NoticeLens** came from personal experience: I missed deadlines because important details were buried inside announcements and documents. When I saw **AIGEN Hackathon 2026** (*"Build with AI. Solve Real Problems."*), I decided to build something to fix that problem for real.

For students in Ethiopia, opportunities like scholarships, university admissions, registration notices, and school announcements often arrive as multi-page PDFs, scanned handouts, or phone photos in English or Amharic. Key details are easy to overlook:

- Deadlines and dates written in different formats or calendars
- Eligibility rules, exceptions, and required vs. optional documents
- Dense institutional phrasing that is slow to scan on a phone or under poor connectivity

A student can open a notice, find the line that sets a deadline, compare their details with the stated conditions and keep a plan for the next steps. The saved copy works during a connection outage.

## The opportunity workspace

- **New Analysis** reads PDFs, photos and screenshots locally using PDF.js and English and Amharic OCR. Start with **Read document** and check the preview.
- **Overview and Evidence** connect findings to the source page and highlight text in the extracted view. Evidence can be directly supported, partially supported, unclear or missing. The reading guide simplifies common supported statements in either language.
- **Research** can check selected [public provider pages](docs/research.md), open a search you review, or compare excerpts from a saved webpage, public PDF, image or pasted text. The report cites the URL and shows differences alongside the notice.
- **Eligibility** checks voluntary answers against the published criteria. For a GPA, use the scale printed in the notice. If the maximum is missing, first confirm with the issuer that your transcript uses the same scale. You can enter a separately listed exam percentage without converting your GPA. If one route falls short and the other is unanswered, the overall result stays **Cannot determine**. Exceptions, unclear wording and OCR require review. Only the provider decides eligibility.
- **Requirements and Checklist** form a roadmap. Open a source, add a note, create a personal step with a due date, complete it or reopen it. The roadmap distinguishes required steps, optional items, suggestions and personal tasks.
- **My Opportunities** shows each saved notice with its provider when known, deadline, eligibility summary and progress. Search, filter and change stages from Saved through Submitted or Archived. Overview totals use saved data only.
- **Planner** combines announced dates, referenced web dates and personal deadlines with your reminders. Conflicts stay visible. Follow a citation to check each source.
- **Translation** keeps the original beside the translation. Common phrases have offline drafts. You can enter and save your own section translations. Always verify terminology, dates, names and numbers.
- **Saved Offline** stores explicit saves in IndexedDB. Guest records stay on this device unless you select and confirm them for sync. Read [Optional accounts and sync](docs/accounts.md) before enabling Firebase.

## Personal planner

Open **Planner** (or **Plan** on phones) to track bills, renewals, bookings and other tasks.

1. Enter the details yourself or paste a message from WhatsApp, Telegram or another app and choose **Create draft**. Photos, screenshots and PDFs use the on-device reader. The first OCR scan needs a connection to load language files.
2. Check the title, Gregorian date and local time. The draft suggests the next matching date for a missing year, interprets relative dates from today and suggests 09:00 when the time is unclear. Check forwarded messages carefully. A paired date stays visible in both calendars. If the dates disagree or several independent dates appear, choose the correct day yourself after checking the source.
3. Choose once, daily, weekly, monthly or yearly. Set an optional early alert in addition to the due time. For short months, monthly tasks use the last available day and return to the original day when possible.
4. **Save reminder** stores the fields locally. Check off a repeating task to move it forward. **Export calendar event** downloads a private 30-minute event with the title and alarms. Open the file in a calendar app and check its notification settings. Calendar copies are independent and may sync through your calendar provider.

On devices that support installed web share targets, use **Share → NoticeLens** to send selected text or one image or PDF into a draft. The service worker hands the content to the app in memory for up to 45 seconds. NoticeLens does not read chat histories or automatically save shared content. If the share option is unavailable, paste the message or choose the file in Planner.

The master reminder switch also controls planner alerts. While closed, use opt-in background delivery with internet or your device calendar. Background schedules cover up to 366 distinct times over two years and up to 24 per hour. Reopen the app periodically to refresh them.

Run `node tests/planner.mjs` against the production build with `BASE_URL` set to its address to exercise sharing, offline editing, recurrence, export, OCR and accessibility.

## App updates

When NoticeLens offers an update, save your work and select **Refresh app**. Choose **Later** to keep working. **Settings → Offline reading** shows the app version and lets you check again. If you have a release from before this prompt was added, save your work and reopen the app online. Leave site storage intact so your saved notices stay on the device.

## Deadline reminders

Save a notice, then open the bell in the workspace or go to **Settings → Deadline reminders**. By default, NoticeLens reminds you three days before, one day before and on the due date at 09:00 on your device. Choose other days, add a custom lead time from 1 to 365 days and select **Save schedule**. You can switch reminders off or dismiss a single alert without cancelling the next one.

- If a Gregorian deadline and an Ethiopian date disagree, open **Dates → Confirm deadline**. Review the source, check with the issuer and save the notice offline. Choose the printed Gregorian date, the converted Ethiopian date when available, or a custom Gregorian day. **Change date** and **Undo date choice** affect reminders and future calendar files on this device. Update any previously imported events in your calendar separately.
- The bell and banner work offline. Only clear, dated closing instructions in saved notices qualify. Verify OCR results, calendars and actual cutoff times against the source. NoticeLens never converts an ambiguous date into an alarm.
- Device alerts require permission. They hide document text and titles. A browser can suspend a tab, so the latest outstanding reminder for a still-current deadline also appears when you reopen NoticeLens.
- On supported browsers, first **Enable device alerts**, then optionally **Enable background alerts** for delivery while the app is closed and online. This sends the push subscription endpoint and upcoming alarm times to a Vercel Workflow. The workflow sends an empty Web Push signal. The service worker checks the current local schedule and looks up the saved notice on this device. Changes made offline update locally first. Open NoticeLens online to finish synchronizing them. A missed push does not prevent in-app catch-up.
- In a saved notice, open **Dates** to add, edit or remove alerts for a particular deadline. A custom schedule replaces the device defaults for that date. Removing it silences that deadline. Other dates keep their own settings. For a conflicting calendar pair, select **Confirm deadline** only after checking the Gregorian date with the issuer. **Undo date choice** removes the local confirmation.
- **Export deadline (.ics)** downloads a single deadline. **Download calendar reminders** in Settings includes upcoming deadlines from saved notices. Each notice and date gets one all-day event with a link back to this device and an alarm for each future alert. Alert times use the device’s time zone at export and are encoded in UTC. Muted dates have no alarms. Titles are opt-in. A paired date includes the Ethiopian date expression as a reference. The rest of the source passage is excluded. Imported events are separate copies. Check your calendar’s alarm support and update or remove imported entries there.

## Quick Demo

1. Select **See how it works** on the landing page. In the fictional scholarship example, choose a highlight to find its source sentence or select a sentence to see the matching detail. Turn to **Translation** to compare English and Amharic, or mark a step in **Checklist** and select **Open in reader**. The sample uses no Gemini requests. Its checklist stays in this tab until you reload or close it, and the example stays out of your saved notices.
2. Open **New Analysis** or **Overview**. Choose a PDF, JPEG or PNG, or paste a screenshot with **Ctrl+V** or **Cmd+V**. Check the preview, then choose **Read document**. For an image with one language, choosing **English only** or **Amharic only** loads just that recognition model. Use **Find text in this notice** to find a word or phrase and open its source page. Always verify the extracted text against the original.
   For a copied announcement, select **Paste notice text**, paste the original and choose **Analyze text**. Evidence points to **User-provided text**. Saving keeps the original wording and line breaks on this device.
3. Open **Research this opportunity**. Use a current provider source if you have one. Compare differences, check the original and use **Eligibility** to enter only the answers you want to save.
4. Select **Save offline** if it is still available. In **Checklist**, add a personal deadline, complete a step and open **My Opportunities** to change the application status. Check **Planner** for the timeline.
5. Wait for the offline-ready indicator in the desktop sidebar or mobile Settings. Disconnect, reopen NoticeLens, search **Saved Offline**, check evidence and update a step. Reconnect to start new research. Guest documents are never queued automatically.

You can change sections while the reader is working. Use the progress link to return. Closing or refreshing the tab ends in-progress work and clears unsaved notices.

## Tech Stack & Architecture

| Layer | Technology | Key Files |
| --- | --- | --- |
| Framework & UI | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix UI / shadcn-style components, Lucide icons | `app/`, `components/` |
| Typography | Fraunces, Inter, Noto Sans Ethiopic (`@fontsource*`) | `app/layout.tsx`, `app/*.css` |
| PDF & OCR (Client) | `pdfjs-dist` + `tesseract.js` (`@tesseract.js-data/eng`, `@tesseract.js-data/amh`) | `lib/extract.ts`, `lib/layout.ts`, `scripts/assets.mjs` |
| Local Extraction | Deterministic sentence splitting, script detection, date & rule pattern matching | `lib/analysis.ts`, `lib/types.ts` |
| Opportunity planning | Source comparisons, roadmap, deadlines and conflict checks | `lib/eligibility.ts`, `lib/opportunity.ts`, `lib/timeline.ts` |
| Evidence and languages | Quotation matching, reading guides, phrase drafts | `lib/evidence.ts`, `lib/reading-guide.ts`, `lib/bilingual.ts` |
| Public sources | Fixed provider pages, htmlparser2, Zod and local reporting | `app/api/research/route.ts`, `lib/public-pages.ts`, `lib/research.ts` |
| Optional accounts | Firebase Auth, Firestore, optional Storage, local revision queue | `app/api/account/route.ts`, `lib/cloud/`, `firestore.rules`, `storage.rules` |
| Passage search | On-device matching, linked source pages and offline highlighting | `components/passage-search.tsx` |
| Offline Storage & PWA | Dexie (IndexedDB), web manifest, build-versioned service worker | `lib/database.ts`, `public/manifest.webmanifest`, `scripts/sw.mjs`, `scripts/verify-worker.mjs` |
| Verification | `tsx` + `node:test`, Playwright Core, axe-core, Python fixtures (Pillow / ReportLab) | `tests/` |

### Project Structure

```text
app/                App Router layout, styles, landing entry and server routes
components/         Upload, reader, evidence, opportunities, planner, settings and sync controls
lib/                Extraction, local analysis, research, storage, reconciliation and integrations
docs/               Account setup, privacy boundaries, verification and public sources
public/             Committed brand mark, manifest, hero image (engine/, icons, and sw.js generated on build)
scripts/            Asset copy + icon generation, service worker versioning, and build verification
tests/              Unit tests and isolated Chromium UI, extraction, provider, responsive, and install checks
```

---

## Try It Locally

Use **Node.js 24** and **npm**.

On **Windows (PowerShell)**:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run start -- -H 127.0.0.1 -p 3210
```

On **macOS / Linux**:

```bash
npm ci
npm run build
npm run start -- -H 127.0.0.1 -p 3210
```

Open [http://127.0.0.1:3210](http://127.0.0.1:3210).

- For development, run `npm run dev` (`npm.cmd run dev` on Windows) on port `3000`.
- Use a **production build** to test PWA installation or offline reading, and keep development and production origins separate so their service workers do not conflict.

---

## Privacy and release requirements

- The guest workflow, evidence, comparisons, roadmap, reading guide and public-source research need no cloud AI credential. There is no automatic provider fallback.
- **Student edition.** Reading and passage search run on the device. [Google’s Gemini API terms](https://ai.google.dev/gemini-api/terms#age-requirements) exclude services likely to be accessed by minors. This release disables cloud AI, personal keys and Gemini Search. The legacy endpoint returns HTTP 410 without reading a key or document. Saved explanations and translations remain readable. The original tour shows an earlier version.
- The legacy provider code is excluded from the Vercel upload. Never put secrets in client code, URLs, service worker caches, IndexedDB or version control.
- Public research and Google Search are separate, explicit actions. The provider lookup takes a fixed page ID. A Google search sends the chosen query to Google when opened. Review the terms for private details first.
- Optional Google sign-in uses Firebase Authentication. Choose **Sign in** in the header, open the menu on a phone, or go to **Settings → Account and sync**. If you close the sign-in window, **Retry in this tab** opens Google on the configured site. Save any unsaved work first. Linking a notice sends its extracted text and selected work, including answers and research, to that account. Original file backup is a separate choice. Review [setup, isolation, conflict handling and deletion](docs/accounts.md).
- Guest records are local to one browser profile and origin. A shared profile can expose saved data. Site-data clearing, private browsing or eviction can remove it. Keep a separate copy of important originals.

## Evidence Rules & Known Limitations

- Extraction and plain-language guides use conservative patterns. They can miss conditions or misread a scan. A missing finding never establishes eligibility. The guide only simplifies recognized sentences. Section drafts are limited to common phrases and are editable. Check the original before relying on any translation, excerpt or prior AI explanation.
- Highlighting uses reflowed text. Switch to **Original** to inspect PDF columns, unusual fonts, tables, line wrapping or OCR errors. On another device, the original file is available only if you selected file backup and the download finished.
- A paired Gregorian and Ethiopian date counts once when the browser’s Ethiopic calendar confirms that they refer to the same day in UTC. Both expressions remain visible. Ethiopian-only dates, conflicts, incomplete dates, ambiguous numbers, ranges and tentative deadlines need confirmation. The app does not infer a notice deadline from them. Check the exact cutoff with the provider.
- The first download of OCR language files, new online lookups, sign-in and synchronization need a connection. Previously saved data and locally available OCR resources work offline. Signed-in changes to linked records wait for a connection. A conflict requires an explicit choice.
- **Input limits:**
  - Formats: PDF, JPEG/JPG, PNG (verified by magic bytes, extension, and MIME type)
  - File size: **12 MiB** max
  - PDF pages: **20** max (**8** OCR-scanned pages max)
  - Images: **24 megapixels** max and **12,000 px** max edge
  - Extracted text: **120,000 characters** max
  - OCR pages with confidence below `30` are treated as unreadable/empty text.

## Verification

Use Node 24. TypeScript and local tests cover evidence, eligibility, dates, translations, sync, source parsing and validation. The optional network test below is separate.

See the [follow-up verification report](docs/follow-up-qa.md) for scholarship, calendar, authentication and language checks. The [earlier QA report](docs/qa-report.md) covers the preceding release.

```powershell
npm.cmd run typecheck
npm.cmd run test:local
npm.cmd audit
```

With a production server at `http://127.0.0.1:3210`, generate the fictional Windows fixtures using Python, Pillow, ReportLab, Arial and Nyala. Tests use isolated Chrome profiles.

```powershell
python tests/fixtures.py
npm.cmd run test:qa
npm.cmd run test:opportunities
npm.cmd run test:ui
npm.cmd run test:extraction
npm.cmd run test:landing
npm.cmd run test:responsive
npm.cmd run test:large-text
npm.cmd run test:reminders
npm.cmd run test:background
npm.cmd run test:install
node tests/planner.mjs
node tests/theme.mjs
node tests/video.mjs
```

- `test:qa` includes [fellowship, OCR, Planner, GPA and calendar download checks](docs/deployment-verification.md). It uses generated fixtures unless you supply original examples. See the same guide for clean and installed release checks and the two-build update test.
- `test:opportunities` includes guest edits, a two-page Amharic document, conflicting dates, citations, large text and a Dexie v4 upgrade. `test:install` installs, closes, relaunches offline and uninstalls a test PWA.
- `npm run test:live-research` is an optional internet check. It reads real provider pages through the local route and verifies manual selection, replacement, failure handling and offline retrieval. Provider pages can change or be unavailable.
- `npm run test:cloud` needs the [Firebase emulators and a separate local build](docs/accounts.md#local-verification). It uses synthetic users. A production Firebase deployment needs a separate authorization and consent review.
- Use `CHROME_PATH` to select a Chromium binary or `BASE_URL` to select a local test origin. Keep generated fixtures, browser profiles and secrets out of source control.

## Deployment

Before deployment, check the privacy notice and verify the Firebase project and deployed rules if sync is enabled. Never deploy emulator mode. An app build does not publish Firebase rules.

For an approved release, use the existing Vercel project with the **Next.js** framework preset and `npm run build`. The local test environment runs Node 24. The linked Vercel project uses Node 26. Review a private HTTPS preview first. Check installability, an offline restart, the online source lookup and optional sign-in on its actual domain before promoting it.

1. `scripts/assets.mjs` — copies PDF.js/Tesseract assets, language data, and license files into `public/engine/` and generates app icons.
2. `next build --webpack` — builds the Next.js application.
3. `scripts/verify-worker.mjs` — versions and verifies the service worker (`public/sw.js`) against the final build.

Use **HTTPS** in production so the service worker, PWA install prompt, and offline cache work reliably. Keep `public/highlands.webp`, `public/manifest.webmanifest`, and `public/mark.svg` committed; generated engine files, icons, and `public/sw.js` are gitignored.

---

### Optional Web Push configuration

In-app reminders, local device alerts and calendar downloads require no server keys. Background alerts use the Workflow SDK and a server-only `NOTICELENS_PUSH` JSON secret. Set its `publicKey` and `privateKey` from one call to `generateVAPIDKeys()` in `web-push`, `cancelKey` to 32 independent random bytes encoded with base64url, and `subject` to your HTTPS site URL. Pass the JSON directly into your host’s secret store. Keep the values stable between deployments. Only the VAPID public key is returned by `GET /api/reminders`. Without configuration the optional enrollment control stays hidden.

The production worker requires HTTPS or localhost. Development mode intentionally skips installation. Enrollment requires a separate user action after device notifications are allowed. The scheduler accepts up to 366 distinct alert times over the next two years, grouped across notices and planner tasks. It checks for changes on open, when a setting or saved notice changes and when connectivity returns. Browser push services and device settings control delivery. Vercel Workflow usage and retention limits apply. The scheduling route validates destination hosts, timing, origin and cancellation handles. Its per-instance throttle is a basic safeguard. Review service limits before distributing at scale.

To test, run `npm run test:background` against a local production build. The test uses a fake push subscription, intercepts scheduling calls and exercises the actual service worker without contacting a push provider. The unit tests check the server and the empty Web Push request separately. No production key is needed.

## Fonts & Third-Party Licenses

Typography uses **Fraunces**, **Inter**, and **Noto Sans Ethiopic**. License notices for the fonts, PDF.js, and Tesseract.js are copied into `public/engine/` during `npm run build`.

---

## Hackathon Context

**NoticeLens** was created individually for **AIGEN Hackathon 2026**, organized by **AIGEN Club** (*AI Generation Club*).

- **Theme:** Build with AI. Solve Real Problems.
- **Event dates:** December 17–21, 2026 (submission deadline extended to December 25, 2026)
- **Participants:** Ethiopian high school students (individual participation)
- **Submission platform:** [https://aigenr.vercel.app/](https://aigenr.vercel.app/)
- **Updates:** [https://t.me/aigenrh](https://t.me/aigenrh)
