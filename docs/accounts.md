# Optional accounts and sync

NoticeLens works without Firebase. Choose **Sign in** on the landing page, in its mobile menu, in the workspace header or under **Settings → Account and sync**. Guests can use the reader, compare eligibility, prepare applications, build research reports and work offline.

## What gets saved

| Choice | On this device | Firebase |
| --- | --- | --- |
| Save a notice | Original, text, analysis and application work in IndexedDB | Nothing until you select and confirm |
| Sign in with Google | The local library and copies of this account’s synced records | Google sign-in through Firebase Auth. No automatic guest migration. |
| Select notices and confirm | Keeps offline copies. They are hidden on sign-out. | Extracted pages, facts and evidence, previous explanations, translations, sources and excerpts, answers, notes, progress, tasks, dates and application stage |
| Enable original file backup | Preserves the original on this device | Selected files in Cloud Storage. Other devices download them at their next successful sync. |
| Sync preferences | Keeps device defaults separate | First name and interface language |
| Standalone Planner items, alert settings and theme | Browser only | Nothing |

Even after signing in, new notices stay local until selected. Text-only sync includes potentially sensitive extracted text. The limits are 12 MiB per file and 850,000 UTF-8 bytes per structured record. Invalid and oversized copies remain on the device. Original backups can use extra storage and mobile data.

The Firebase SDK manages browser session credentials. A local viewer marker keeps copies available offline across restarts. A new session may need another Google sign-in to resume sync. The marker cannot authorize any network operation. **Sign out** hides the account library across tabs. Anyone with control of the browser profile can access its local database. Use a separate profile on a shared device.

**Remove notice** deletes a local record and queues deletion elsewhere if it was linked. A minimal deletion marker prevents stale devices restoring the removed record. **Delete cloud data** removes synced records, preferences, deletion markers and backed-up files. This keeps local copies, stops syncing them and leaves the Google account and Firebase sign-in identity in place. Remove retained copies from **My Notices** on each device. Browser storage can be cleared or evicted. Keep a separate copy of important files.

## Hosted NoticeLens

On [NoticeLens](https://noticelens-psi.vercel.app/#settings), choose **Continue with Google** to connect an account or **Continue without an account** to stay on this device. Desktop browsers normally open a Google window. If it is blocked or unsupported, NoticeLens switches to same-tab sign-in when the host supports it and your work is saved. Closing the window cancels the attempt and leaves a same-tab retry available. Mobile browsers and installed apps prefer the same tab. Firebase checks the result before NoticeLens restores the session. A tab-local marker remembers the internal route, such as a saved notice’s Dates tab.

Save any drafts before using same-tab sign-in. The popup remains available while you have unsaved work. If site storage is blocked, allow it for this site or continue as a guest. If the link opened inside a messaging app, use the app’s menu to open NoticeLens in your usual browser. Google may reject embedded browsers.

The hosted app uses a Standard Firestore database in Frankfurt, Germany (`europe-west3`). Cloud records include extracted text and any application work you choose to sync. Original PDF and image backups are disabled on this deployment. Guest notices stay on the device until you explicitly select and confirm them for sync.

## Firebase setup

1. Register a Firebase web app. Enable [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) and add the exact application host to the authorized domains in Authentication. Use a dedicated test project first.
2. Create a **Standard** Firestore database with private access. The repository pins the default database location to Frankfurt in `firebase.json`. For a separate deployment, choose the intended location before first provisioning. Review [firestore.rules](../firestore.rules) and [firestore.indexes.json](../firestore.indexes.json).
3. To offer original backups, configure a private Firebase Storage bucket and review [storage.rules](../storage.rules). Allow the app's HTTPS origin in [bucket CORS](https://firebase.google.com/docs/storage/web/download-files#cors_configuration) for authenticated browser downloads. Check storage costs before enabling backups.
4. Verify the rules locally. Apply the reviewed rules and index configuration to the intended Firebase project separately from deploying the website. Apply just the Firestore configuration for a text-only setup. Preserve unrelated indexes on existing databases.
5. Set the following in the ignored `.env.local` file or the host environment before building. Rebuild after changing the project ID so the security policy permits the correct sign-in frame.

| Variable | Value |
| --- | --- |
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_APP_ID` | Web application ID |
| `FIREBASE_WEB_API_KEY` | Dedicated [Firebase web client identifier](https://firebase.google.com/docs/projects/api-keys). Restrict it to the required Firebase APIs and approved app origins. Never reuse a server credential. |
| `FIREBASE_AUTH_DOMAIN` | Optional exact production hostname without a scheme or port. Register it with Firebase Auth and authorize `https://<hostname>/__/auth/handler` with the Google OAuth client before enabling same-tab sign-in. Next.js routes `/__/auth/` to the project's own Firebase helper, following [Firebase's redirect guidance](https://firebase.google.com/docs/auth/web/redirect-best-practices). Hosts that do not match continue using the Firebase popup. Rebuild after changes. |
| `FIREBASE_STORAGE_BUCKET` | Optional bucket name without protocol or path |

`GET /api/account` returns only public web configuration with private, no-store headers. No service account or administrative credentials are required. Security rules enforce ownership on the service. The service worker excludes documents, credentials and API calls.

## Local verification

Use Node 24, a compatible JDK, Firebase CLI, Chromium and the [browser fixtures](../README.md#verification). In the project root, start the [Firebase emulator suite](https://firebase.google.com/docs/emulator-suite/connect_firestore) in a separate terminal. The demo project listens on loopback and does not use a real Firebase account.

```sh
npx firebase-tools emulators:start --project demo-noticelens --only auth,firestore,storage
```

In a second PowerShell terminal, use the same local environment for build and start.

```powershell
$env:NOTICELENS_EMULATORS = '1'
npm.cmd run build
npm.cmd run start -- -H 127.0.0.1 -p 3210
```

Run `npm run test:cloud` in a third terminal. This runner refuses a non-loopback host or live project. It uses synthetic accounts in the Auth emulator. The popup may fetch Google’s public iframe library. No personal credentials are required. Use disposable profiles and fictional test data. After testing, close the demo sessions and build again without `NOTICELENS_EMULATORS`. Never set that flag on the host.

If the browser replaces the local Storage emulator’s PDF response with an empty HTTP 204 during the two-device test, check the same test using an isolated Playwright Chromium executable via `CHROME_PATH`. The expected response to a valid file range request is HTTP 206 with the original bytes. Leave the emulator rules and browser security checks enabled.

## How the data is protected

- Dexie version 5 adds a `links` table indexed by account and record. Existing notices remain readable. Each local edit and queue change share an IndexedDB transaction. A local version check rejects stale tab writes.
- Firestore stores one private document per notice at `users/{uid}/records/{id}`. The reserved `settings` ID holds preferences. Rules verify the signed-in UID, immutable owner, revision, server timestamp, kind, bounded serialized body and filename. Strict Zod schemas check the inner JSON before transfer and after download. The rules never use that JSON for authorization.
- Storage uses `users/{uid}/files/{id}` for one original per selected notice. Rules check ownership, size, content type and ID, and deny overwrites. Clients also check the file signature. If a download fails, students can read the synced text and edit their roadmap while waiting for a retry.
- Authenticated sessions sync on reconnect, edits, focus, periodic foreground checks and **Sync now**. [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions) compare the accepted revision. A conflict requires a choice, and a later edit invalidates an old choice.
- The tests cover unauthenticated and other-user access, invalid fields and revisions, immutable originals, migration, multiple browsers, offline edits, conflicts, sign-out and deletion. Before sharing, separately review the provider terms, production domain, Google consent, Storage CORS, retention and quotas. Test deployed rules using dedicated test accounts.
