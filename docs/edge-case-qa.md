# NoticeLens edge-case verification

This report covers the earlier release through `83b66bd`. See [deployment verification](deployment-verification.md) for the stale session reproduction, new reminder options and numeric GPA comparison.

I tested the original three-page fellowship PDF, workshop PNG and earlier scholarship PDF on a local server. The repeatable fixtures add different wrap points, date wording and bilingual alternatives. No original files or test profiles are in the repository.

| Issue | Cause | Change and observed result |
| --- | --- | --- |
| Contact details | The PDF reader split the instruction after “or email” and could drop a hyphen inside an address. | Page spacing, alignment and contact syntax now control the join. Requirements and Evidence show the complete Page 3 URL, email and subject. Selecting the finding highlights the passage. Passed. |
| Missing essay | The packet relied on a vocabulary of known documents. | A packet heading gives context to numbered items. All four appear in order, including the 600-word essay and optional proof of income. Passed. |
| False findings | Classification treated structural labels as instructions or facts. | Standalone headings set context. Page 2 and Page 3 headings produced no facts or dates. An actual deadline label followed by a date still works. Passed. |
| Residency and GPA | The extractor missed “reside in”, treated a country list as a rule exception and used the numeric match as the heading. | Residency accepts a self-assessment. The heading keeps 3.5/4.0 and the 88% alternative. The alternative still needs manual review. Passed. |
| Sponsor-only Overview | The numbered program summary was missed and the fallback chose metadata. | The Page 1 explanation shows tuition, equipment, mentorship and the intended students. Passed. |
| Primary date | Short previews sorted by day alone and deadline matching accepted nearby keywords. | The Page 3 final submission at 11:59 PM EAT leads Overview. The Page 2 age cutoff on the same August 10, 2027 remains separate. The interview range and conflicting calendars stay visible. Passed. |
| Bilingual Planner | Bare weekdays went undetected and times were applied to the entire message. | The title retains the Amharic text and year and ends in “Register”. Neither candidate is preselected. February 14 sets 14:30. Choosing Friday clears that time. Passed. |
| OCR past dates | The review flag returned before the local day comparison. | November 15, 2026 displays **Past · Check source** with the OCR warning. Passed. |
| Amharic headings | Date cards displayed the source string directly. | The example shows **15 ማርች 2027 እ.ኤ.አ.** in Overview and Dates. English quotations and underlying dates remain unchanged. Passed. |

## Additional checks

- All 86 unit tests and 31 browser and integration suites passed, including targeted reruns. TypeScript, lint, formatting and the Next.js production build passed. The account tests now wait for the local chooser to load, the popup to close and the mobile menu to become interactive.
- The new edge cases passed in Chrome, Firefox and WebKit on Windows. At 00:01 on November 16 in Addis Ababa, UTC was still November 15. The original PNG showed the previous workshop as past and continued to require checking the image.
- The actual six calendar downloads cover off, on and off again in both the notice and Settings. Each file contains one private all-day event, a stable UID and three alerts. Off uses “NoticeLens”. On includes the title. No application email, document URL, essay content or disputed July deadline was exported. The notice retains the exact submission time. The calendar file uses the existing all-day reminder format.
- The installed Chrome PWA reopened after a full browser restart using the same profile. The test disabled browser networking and shut down the app’s local HTTP listener. Both offline launches had a controlling service worker, standalone display mode, and a failed uncached request. Reminder catch-up, source navigation, dismissal, search and persisted checklist changes all passed.
- Existing routes, history, themes, localization, reminders, stored notices and the earlier scholarship regression passed. Local Firebase emulators covered Google entry points, retry and cancellation, same-tab return, guest access, offline sign-out, sync and account isolation.
- The first production check reached Google but also found a 404 for `/__/firebase/init.json`. The [Firebase sign-in helper](https://firebase.google.com/docs/auth/web/redirect-best-practices) now gets the account endpoint’s validated public client fields on the registered HTTPS domain. Tests check the field list, no-store response, invalid configuration, emulator exclusion and rejection on other origins.

## Reproduce

Follow the [verification setup](../README.md#verification). Run `npm test`, `npm run test:qa` and `npm run test:install` against the local production build. The edge-case browser test uses generated examples by default. Set `FELLOWSHIP_PDF` and `WORKSHOP_SCAN` to the original local files to repeat that check on loopback. Run the [account tests](accounts.md#local-verification) separately.

These checks use isolated browser profiles and mobile viewports. I did not test a physical phone or sign in with a real Google account. The offline test disconnects the application and browser without changing the computer’s network settings. OCR and ambiguous calendar entries still require source review.
