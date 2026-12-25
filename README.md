# NoticeLens

**Don't just read a document. Understand it.**

NoticeLens is a bilingual **English and Amharic** reading workspace that turns dense educational announcements—scholarships, admissions, school circulars, and application notices—into structured, source-linked explanations and offline checklists.

> Built individually for **AIGEN Hackathon 2026** (*"Build with AI. Solve Real Problems."*, December 17–21, 2026; extended deadline December 25, 2026), organized by **AIGEN Club** for Ethiopian high school students.  
> Platform: [aigenr.vercel.app](https://aigenr.vercel.app/) · Updates: [t.me/aigenrh](https://t.me/aigenrh)

---

## Why I Built It

The idea for **NoticeLens** came from personal experience: I missed deadlines because important details were buried inside announcements and documents. When I saw **AIGEN Hackathon 2026** (*"Build with AI. Solve Real Problems."*), I decided to build something to fix that problem for real.

For students in Ethiopia, opportunities like scholarships, university admissions, registration notices, and school announcements often arrive as multi-page PDFs, scanned handouts, or phone photos in English or Amharic. Key details are easy to overlook:

- Deadlines and dates written in different formats or calendars
- Eligibility rules, exceptions, and required vs. optional documents
- Dense institutional phrasing that is slow to scan on a phone or under poor connectivity

**NoticeLens** turns those documents into structured, source-linked findings, optional consent-gated Gemini explanations and translations, and offline checklists—so important deadlines and steps are harder to miss.

---

## Key Features

- **Bilingual English & Amharic Workspace** — Full UI switcher (`EN` / `አማ`), automatic script detection, and bundled **Fraunces**, **Inter**, and **Noto Sans Ethiopic** typography.
- **On-Device PDF & Photo Reading** — Extracts selectable text with **PDF.js** and falls back to **Tesseract.js** LSTM OCR (`eng` + `amh`) for scanned PDFs and JPEG/PNG photos. No document leaves the device just to be read.
- **Evidence-Linked Findings & Reader** — Organizes dates, purpose, audience, eligibility, requirements, documents, instructions, terms, and unclear items. Select any finding to highlight its exact supporting sentence, or switch to **Original** to compare against the rendered PDF/image.
- **Optional, Grounded Gemini AI** — Request plain-language summaries/explanations, English ↔ Amharic translation, or document-only Q&A through **Google Gemini** (`@google/genai`, default `gemini-3.5-flash-lite`). Every AI operation requires explicit user consent and is validated with **Zod** schemas, normalized exact-quote matching, and number/date/name anchoring.
- **Actionable Checklist & Upcoming Deadlines** — Tracks clearly identified requirements, documents, and instructions as a checklist, and surfaces clearly dated future Gregorian deadlines on **Overview**.
- **Offline-First PWA & Local Storage** — Save copies explicitly to **IndexedDB** via **Dexie** (original file, extracted text, analysis, translations, and checklist), search them under **Saved Offline**, and install the app via its web manifest and versioned service worker.
- **Privacy-First API Key Handling** — Works locally without any API key. Visitors can supply a personal Gemini session key kept in tab memory only (cleared on reload, close, or **Clear key**), or a host can configure `GEMINI_API_KEY` on the server.

---

## Personal planner

Open **Planner** (or **Plan** on phones) to track bills, renewals, bookings and other tasks.

1. Enter the details yourself or paste a message from WhatsApp, Telegram or another app and choose **Create draft**. Photos, screenshots and PDFs use the on-device reader. The first OCR scan needs a connection to load language files.
2. Check the title, Gregorian date and local time. The draft suggests the next matching date for a missing year, interprets relative dates from today and suggests 09:00 when the time is unclear. Check forwarded messages carefully.
3. Choose once, daily, weekly, monthly or yearly. Set an optional early alert in addition to the due time. For short months, monthly tasks use the last available day and return to the original day when possible.
4. **Save reminder** stores the fields locally. Check off a repeating task to move it forward. **Export calendar event** downloads a private 30-minute event with the title and alarms. Open the file in a calendar app and check its notification settings. Calendar copies are independent and may sync through your calendar provider.

On devices that support installed web share targets, use **Share → NoticeLens** to send selected text or one image or PDF into a draft. The service worker hands the content to the app in memory for up to 45 seconds. NoticeLens does not read chat histories or automatically save shared content. If the share option is unavailable, paste the message or choose the file in Planner.

The master reminder switch also controls planner alerts. While closed, use opt-in background delivery with internet or your device calendar. Background schedules cover up to 366 distinct times over two years and up to 24 per hour. Reopen the app periodically to refresh them.

Run `node tests/planner.mjs` against the production build with `BASE_URL` set to its address to exercise sharing, offline editing, recurrence, export, OCR and accessibility.

## Deadline reminders

Save a notice, then open the bell in the workspace or go to **Settings → Deadline reminders**. By default, NoticeLens reminds you three days before, one day before and on the due date at 09:00 on your device. Choose other days, add a custom lead time from 1 to 365 days and select **Save schedule**. You can switch reminders off or dismiss a single alert without cancelling the next one.

- The bell and banner work offline. Only clear, dated closing instructions in saved notices qualify. Verify OCR results, calendars and actual cutoff times against the source. NoticeLens never converts an ambiguous date into an alarm.
- Device alerts require permission. They hide document text and titles. A browser can suspend a tab, so the latest outstanding reminder for a still-current deadline also appears when you reopen NoticeLens.
- On supported browsers, first **Enable device alerts**, then optionally **Enable background alerts** for delivery while the app is closed and online. This sends the push subscription endpoint and upcoming alarm times to a Vercel Workflow. The workflow sends an empty Web Push signal. The service worker checks the current local schedule and looks up the saved notice on this device. Changes made offline update locally first. Open NoticeLens online to finish synchronizing them. A missed push does not prevent in-app catch-up.
- For alerts with the app closed and no connection, **Download calendar reminders** and import the file into a calendar that supports local alarms. The file includes dates and links to this device’s notices. It excludes document text and titles. Check alarm settings in your calendar. Imported events are independent copies and must be updated or removed there after changes.

## Quick Demo

1. Select **See how it works** on the landing page. In the fictional scholarship example, choose a highlight to find its source sentence or select a sentence to see the matching detail. Turn to **Translation** to compare English and Amharic, or mark a step in **Checklist** and select **Open in reader**. The sample uses no Gemini requests. Its checklist stays in this tab until you reload or close it, and the example stays out of your saved notices.
2. Open **New Analysis** or **Overview**. Choose a PDF, JPEG or PNG, or paste a screenshot with **Ctrl+V** or **Cmd+V**. Check the preview, then choose **Read document**. For an image with one language, choosing **English only** or **Amharic only** loads just that recognition model. Always verify the extracted text against the original.
3. Optionally select **Analyze with Gemini** for a plain-language explanation, or open **Translation** for a summary or single page. Each AI operation requires explicit consent—you can use all local findings without Gemini.
4. Select **Save offline**, open **Checklist**, and check off a task. Wait for the offline-ready indicator (desktop sidebar footer; **Settings** on mobile) before disconnecting.
5. Go offline, reopen NoticeLens, and search **Saved Offline**. Open a finding, verify its source, and update your checklist. Reconnect when you want to run new AI requests manually.

You can switch sections during reading or a Gemini request. Use the progress link to return or open the results when ready. Keep the tab open until processing finishes. Refreshing or closing the tab ends in-progress work and clears unsaved notices. **Save offline** keeps completed work on this device.

---

## Tech Stack & Architecture

| Layer | Technology | Key Files |
| --- | --- | --- |
| Framework & UI | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix UI / shadcn-style components, Lucide icons | `app/`, `components/` |
| Typography | Fraunces, Inter, Noto Sans Ethiopic (`@fontsource*`) | `app/layout.tsx`, `app/*.css` |
| PDF & OCR (Client) | `pdfjs-dist` + `tesseract.js` (`@tesseract.js-data/eng`, `@tesseract.js-data/amh`) | `lib/extract.ts`, `lib/layout.ts`, `scripts/assets.mjs` |
| Local Extraction | Deterministic sentence splitting, script detection, date & rule pattern matching | `lib/analysis.ts`, `lib/types.ts` |
| AI Provider (Server) | `@google/genai` + `zod` structured outputs, quote grounding & numeric/date checks | `app/api/gemini/route.ts`, `lib/ai/provider.ts`, `lib/ai/schemas.ts`, `lib/ai/client.ts` |
| Offline Storage & PWA | Dexie (IndexedDB), web manifest, build-versioned service worker | `lib/database.ts`, `public/manifest.webmanifest`, `scripts/sw.mjs`, `scripts/verify-worker.mjs` |
| Verification | `tsx` + `node:test`, Playwright Core, axe-core, Python fixtures (Pillow / ReportLab) | `tests/` |

### Project Structure

```text
app/                App Router layout, styles, landing entry, and /api/gemini route
components/         Workspace shell, uploader, preview, reader, insights, settings, UI primitives
lib/                Local extraction, analysis, layout, IndexedDB storage, example notice, and AI client/provider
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

## Gemini Provider Setup

A server API key is **optional**.

- **Public demo** — Leave `GEMINI_API_KEY` unset. Choose **Use my Gemini API key** beside the uploader or in the Gemini consent dialog. The same control is available in **Settings**. **Test connection** checks model access through the server without sending the document. Only a successful test activates the key. Use HTTPS or localhost. The key stays in tab memory until reload, tab close or **Clear key**.
- **Speed and quota** — Image recognition runs on the device. An API key has no effect on that step. Google applies [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) per project. A key for a separate project uses that project's quota. Response times still vary, and the server's request limit still applies.
- **Private server / local `.env.local`:** Set `GEMINI_API_KEY` via your hosting provider's secret settings or an ignored `.env.local` file. Optionally set `GEMINI_MODEL` to another structured-output Gemini model (default: `gemini-3.5-flash-lite`).

### Security & Privacy Notes

- Never prefix API keys with `NEXT_PUBLIC_`, and never place keys in URLs, screenshots, issues, test fixtures, or Git.
- A server key on a public deployment lets visitors spend your quota. Add provider spending limits and proper rate/access controls before exposing one; the built-in in-memory throttle (`12` requests per minute per instance) only limits individual server instances.
- `/api/gemini` accepts explicit same-origin `POST` requests with `x-noticelens: consent` and caps request payloads at `650,000` bytes.
- Analysis and Q&A send all extracted pages; translation sends the selected text (chunked up to `12,000` characters per request). Text—and the session key, if supplied—is forwarded through the server to Google and processed under Google's terms. Keep sensitive or confidential documents local.
- There is no AI provider fallback, document synchronization or upload queue. Only the optional alarm schedule updates in the background. To add another backend, implement the `Provider` interface in [lib/ai/provider.ts](lib/ai/provider.ts). This release does not connect to Ollama.

---

## Evidence Rules & Known Limitations

- **Local extraction is pattern-based:** Dates, requirements, instructions, and terms are matched heuristically. An absent finding does not mean a document lacks a requirement—always compare with the displayed source.
- **Grounded AI still needs review:** Gemini responses pass Zod validation, exact page-and-quote checks (whitespace-normalized), and numeric/date/entity anchoring. Unsupported values are stripped and inconsistent prose is rejected, but explanations, eligibility notes, and translations still require human verification.
- **Reflowed vs. original view:** Highlighting works on reflowed extracted text; switch to **Original** to inspect PDF columns, unusual fonts, tables, line wrapping, or OCR results.
- **No automatic calendar conversion:** Dates remain as written. Ethiopian calendar dates (`ዓ.ም` / `E.C.` / Ge'ez months), missing years, ambiguous numeric dates, and tentative phrasing are flagged for review. **Overview** displays only clearly dated future Gregorian deadline candidates.
- **Input limits:**
  - Formats: PDF, JPEG/JPG, PNG (verified by magic bytes, extension, and MIME type)
  - File size: **12 MiB** max
  - PDF pages: **20** max (**8** OCR-scanned pages max)
  - Images: **24 megapixels** max and **12,000 px** max edge
  - Extracted text: **120,000 characters** max
  - OCR pages with confidence below `30` are treated as unreadable/empty text.
- **Browser storage & offline caveats:** Only explicitly saved copies are stored in IndexedDB for the current browser profile and origin. Deleting a copy removes it and its derivatives from that profile without touching your original file. Clearing site data, private browsing, or storage eviction can remove saved copies. First-time OCR on a new device requires downloading the bundled language files, and AI calls always require internet access.

---

## Verification

Run type checking and unit tests (evidence grounding, dates, Zod validation, provider errors, and SDK transport):

```powershell
npm.cmd run typecheck
npm.cmd test
```

Run the isolated Chromium browser checks against a running production server (`http://127.0.0.1:3210` by default). To generate the Windows fixtures, install Python with Pillow and ReportLab (using Windows Arial and Nyala fonts):

```powershell
python tests/fixtures.py
npm.cmd run test:landing
npm.cmd run test:reminders
npm.cmd run test:background
npm.cmd run test:extraction
npm.cmd run test:screenshots
npm.cmd run test:ui
npm.cmd run test:provider
npm.cmd run test:responsive
npm.cmd run test:large-text
npm.cmd run test:install
```

- Browser tests assume no server key is set. `test:provider` and `test:screenshots` intercept Gemini calls only inside the isolated test browser. The screenshot test uses real local OCR on generated light and dark images, with no personal files or API key required.
- `test:install` uses a separate Chrome profile and uninstalls its test app afterward.
- Override `CHROME_PATH` to use a different Chromium binary or `BASE_URL` to target another origin. Generated fixtures and test profiles are excluded from Git and deployment.

---

## Deployment

Deploy with the **Next.js** framework preset and `npm run build`. The build script runs:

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
