# Research an opportunity

Open a notice and choose **Research this opportunity**. Research is optional. The original notice and its eligibility checks, requirements and roadmap stay separate from outside claims.

## Find a source

1. **Check a provider page** offers five public pages. A name in the notice may suggest a page. Confirm the programme, year and campus. Nothing is fetched until you choose **Check page**.
2. Read the linked original and select only the passages that apply to you. The site may describe another application round or give general guidance. A page being reachable says nothing about whether applications are open.
3. **Save excerpts** keeps the selected passages and citation with the notice. Checking the page again lets you compare earlier excerpts. Replacing them needs an explicit action.
4. For other programmes, expand **Find public sources**. Edit the suggested terms to remove private information. Opening a search sends the chosen query to ordinary Google Search in another tab. Open the provider’s own website and check who published the information.
5. **Add source** accepts an HTTPS URL with a title and excerpt. You can also import a saved HTML page up to 2 MB, or read a PDF, JPEG or PNG locally. Check the recognized text, source, date and publisher classification. A manually marked source reflects your own assessment.

### Provider directory

The directory includes past application rounds. Check current availability and deadlines on each provider’s site.

- [University of Gondar on the Mastercard Foundation website](https://mastercardfdn.org/en/what-we-do/our-programs/mastercard-foundation-scholars-program/where-to-apply/university-of-gondar/)
- [East Hararghe University scholarships](https://ehu.edu.et/home/scholarships/)
- [MfM-ATTC scholarship announcement for the 2026 cycle](https://mfmattc.edu.et/full-scholarship-opportunity-2026-mfm-attc/)
- [Ashinaga Africa Initiative](https://www.ashinaga.org/en/our-work/ashinaga-africa-initiative/)
- [Erasmus Mundus Joint Masters](https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/erasmus-mundus-joint-masters)

For Addis Ababa University, open the [admissions FAQ](https://admission.aau.edu.et/faq) in your browser and add the relevant text yourself. That site requires JavaScript to display the content.

## Read the report

The report separates the uploaded document, any previously saved AI explanation, external passages, differences to review and sources. The source domain, title and link remain visible. A retrieval date records when the page was checked. A publication date is shown separately when available.

The report groups excerpts by subject. Compare both sources before relying on a match. Different wording can describe the same rule. A different GPA, level, grade, document requirement or closing date may refer to another cohort. The comparison can miss exceptions and does not establish that a source is authentic, complete or current. Dates from outside sources are for review. They never silently replace a document deadline or schedule an automatic alarm.

## Privacy and limits

- The lookup sends a fixed page ID to `GET /api/research`. It excludes the uploaded file, extracted text, personal details and search terms. The server only requests the configured HTTPS page, omits credentials, refuses redirects and reads at most 2 MB. It checks the title and returns up to seven short passages. Failed or changed pages produce an error. The server may share a check of the same public page for up to one minute.
- Imported pages are read as text. Scripts, forms and embedded resources never run. Only use material you have permission to share, especially if enabling [sync](accounts.md).
- Save up to 12 sources per notice. Each saved excerpt is limited to 12,000 characters. The report considers the first 120 distinct passages per source. Results come from selected text and local rules. Findings are limited to those sources and still need human review.
- The service worker excludes API responses. IndexedDB keeps saved citations and excerpts with their notice. Offline, reopen the report or import an already saved file. Live checks and external links need a connection. There is no automatic recheck or upload on reconnect for unlinked guest notices.
