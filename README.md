# JobCraft 2.0

JobCraft helps prepare and track job applications. It starts with two editable German searches, one for full-time crash and CAE roles and one for freelance or part-time CAD work. You can also create a search for other keywords, countries, and applicants.

The [GitHub Pages site](https://srikanth-aryasomayajula.github.io/JobCraft_2.0/) is a public preview with fictional listings, manual imports, ranking, company research, and browser-side exports. Preview data lasts until the tab reloads. Run the private workspace for live discovery, LaTeX compilation, optional AI, and saved profiles and tracker rows.

## Run the private workspace

1. Install Node.js 22 or later. For PDF compilation, install [Tectonic](https://tectonic-typesetting.github.io/book/latest/installation/) and add it to your PATH, or set its executable path in `.env`. The first compilation needs internet access to cache LaTeX resources. If you have a compatible local bundle, set `TECTONIC_BUNDLE` to its path.
2. Clone this repository, then run `npm start` from its folder. No npm dependencies need to be installed.
3. Open [the local workspace](http://127.0.0.1:4173). The app listens only on this computer and uses that exact address. For a different port, set `JOBCRAFT_PORT` before starting.
4. Copy `.env.example` to `.env` and restart the app when changing provider settings.

Profiles are separate sets of data in the local browser. Use separate OS accounts or browser profiles if different people need privacy from one another. Live results, uploaded projects, drafts, and PDFs stay in tab memory until you download or close them. Imported job descriptions, company evidence, search settings, and tracker rows are saved in that browser. Keep `.env`, the exported archives, and your master documents private.

## Search and prospect

- **Jooble** searches regional job listings through the [official REST API](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation). Obtain a regional key and set its variable, such as `JOOBLE_KEY_DE` for Germany or `JOOBLE_KEY_GB` for the United Kingdom. A request searches up to five query variants. The local process caps calls at 40 per country per UTC day. Jooble returns excerpts. Open the source listing and paste the full description to reevaluate the match.
- **Greenhouse** searches selected employers through the [public Job Board API](https://developers.greenhouse.io/job-board.html). Enter board tokens in the search profile. The crash preset includes the Isar Aerospace board for adjacent engineering roles. Scan employers' own boards and verify location and current availability on each source listing. The search reports an error for each unavailable source and still shows results from sources that succeeded.
- **Manual imports** work for any listing you are permitted to use. Supply its public link and complete description. Use the listing form to replace an API excerpt with the full description.
- **Company research** groups companies from matching job ads, includes sourced examples for German crash work, and lets you add public career histories such as conference biographies with a source and role. Use the public search link for discovery and add relevant evidence yourself. A career-history lead can indicate past work or client relationships and should be checked against the employer’s current career page.

Add your actual skills, experience, and German proficiency under **Profiles**. Each match explains what it found in the title and description, including contract or language concerns and evidence gaps. Higher tiers require more support. The shortlist is capped, and the archive can be opened separately. Optional refresh repeats the selected profile’s live search while the app tab stays open. It uses no background service after the tab closes.

## Prepare and record an application

1. Start from a listing or a company lead, or open **Application studio** directly. Check the recipient, type, country, link, and job description.
2. Download your own Overleaf project as source, unzip it locally, then select the extracted folder in the CV or letter editor. Choose the same main file as in Overleaf. For a self-contained document, upload a single `.tex` file. Use **Save as session master** before tailoring to reuse a clean copy for this person and document language while the tab remains open. JobCraft keeps the original files unchanged and can export the complete edited project as a ZIP. The included cover letter template works while you prepare a master letter.
3. Write or review a German B2 or English CV summary and letter body using your verified experience. Put `JOBCRAFT_SUMMARY` or `JOBCRAFT_LETTER` in the relevant part of your LaTeX source and click **Insert tailored text**. The letter template also supports `JOBCRAFT_APPLICANT`, `JOBCRAFT_COMPANY`, and `JOBCRAFT_ROLE`. Insert markers as plain text in the body of the document. Review the result and compile it using Tectonic. Projects that require shell escape, proprietary system fonts, or another TeX engine can be compiled separately and attached as ready PDFs.
4. Attach supporting PDFs such as `Zeugnisse.pdf` and compile or attach the job description PDF. Download and review the CV and cover letter. You can export a draft pack anytime.
5. Explicitly approve the handoff and open the employer page. Complete fields, attach the documents, and submit on the employer’s site. JobCraft has no authorized employer credential for direct portal autofill or submission. Changes to the application revoke its current handoff approval.
6. Once the employer confirms receipt, attach the confirmation PDF and enter the actual application date. JobCraft records **Confirmation attached**, based on the PDF supplied by the applicant, and offers the application ZIP. Extract it into your chosen parent folder. JobCraft does not confirm the document’s authenticity with the employer.

The ZIP uses the requested structure, with `Company_DDMMYY` below the relevant folder.

```text
Applications/
├── Specific Positions/
│   └── ExampleAutomotive_071226/
│       ├── CV_DE.pdf
│       ├── Anschreiben_DE.pdf
│       ├── Zeugnisse.pdf
│       ├── Stellenbeschreibung.pdf
│       ├── Application_Details.json
│       └── Submission_Confirmation.pdf
├── Unsolicited/
└── Outside Germany/
    ├── Specific Positions/
    └── Unsolicited/
```

The tracker exports the selected person’s rows as an Excel workbook with the columns **Category, Company, Location, Description, Link, Status, Applied on, Comments**. Status and comments are editable in the app. Download the workbook whenever you need a snapshot. The app does not open or modify an existing Excel file.

## Optional AI drafting

- **Ollama** runs on your computer. Start [Ollama](https://docs.ollama.com/api/generate), install a suitable model, and set `OLLAMA_MODEL`. The default endpoint is its loopback server.
- **Gemini** is opt-in. Configure `JOBCRAFT_GEMINI_KEY` and `JOBCRAFT_GEMINI_MODEL` using a free-tier project with billing disabled. Check [model availability and data usage](https://ai.google.dev/gemini-api/docs/pricing) before enabling it. An explicit checkbox authorizes sharing the facts, company, role, and job description for one draft. Master files, attachments, and applicant name fields are not sent by the assistant.

The app defaults to manual editing. Drafting limits per call and a local UTC-day cap (`AI_DAILY_LIMIT`, default 8, max 20) bound requests while the process runs. The cap resets on restart. The app cannot detect your cloud project's billing status. Review all AI text and verify each factual claim before compiling.

## Test

Run `npm test` for the ranking, paths, exports, and local API checks. To exercise compilation with a multi-file LaTeX project, set `JOBCRAFT_TEST_PDF=1` before running the same command. Open the finished PDF to review line wrapping, fonts, and page count before sending any application.
