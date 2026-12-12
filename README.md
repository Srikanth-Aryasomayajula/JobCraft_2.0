# JobCraft 2.0 · v0.0.3

The [published website](https://srikanth-aryasomayajula.github.io/JobCraft_2.0/) searches public job feeds directly from the browser. Choose a search profile, click **Search Live Jobs**, and open a listing’s **Keyword And Description Matches**. The match percentage represents rule-based fit. Source dates appear as posted, updated, or unavailable according to the provider’s metadata.

## Open the private workspace

On Windows, download or clone the repository once, extract it if necessary, and double-click **Start JobCraft.cmd**. The launcher starts the private service and opens JobCraft in your default browser. It requires Node.js 22 or later. PDF compilation requires [Tectonic](https://tectonic-typesetting.github.io/book/latest/installation/) on PATH or the executable location set in the private `.env` file. First-time compilation can take longer while Tectonic downloads packages. Ollama drafting and translation require a running local Ollama installation with a configured model. Developer startup is also available with `npm start`.

The launcher uses `Documents\Applications` by default, based on the Windows Documents location. If you already have an Applications folder elsewhere, set `JOBCRAFT_ARCHIVE_ROOT` to that folder in `.env`. The service listens only on `127.0.0.1:4173`. Keep `.env`, source ZIPs and application folders private. Personal defaults and Overleaf project links belong in `.env`, never in the published site.

## Search and Translate

- **Greenhouse** searches selected employer boards through its [public Job Board API](https://developers.greenhouse.io/job-board.html).
- **SmartRecruiters** searches the public ALTEN and Bosch boards by default, then retrieves relevant descriptions and published dates. You can edit the employer tokens in Profiles. [Public Posting API](https://developers.smartrecruiters.com/docs/posting-api)
- **Aiploya** provides a public syndicated feed for Germany, Austria and Switzerland. [Public job feed](https://aiploya.com/en/job-board-api)
- **Arbeitnow** reads up to four pages of the German job feed. **Ashby** and **Lever** add selected employers from the career-ops directory. The broad results view shows every deduplicated ad returned by the configured sources. The shortlist stays capped. [Upstream components and licenses](third-party/README.md)
- **Jooble** adds regional coverage in the private workspace with a country-specific API key such as `JOOBLE_KEY_DE`. It supplies excerpts for ranking and the option to add the full description. [Jooble REST API](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation)

Search results depend on advertised vacancies and which sources are available. Add a listing manually when a portal has no authorized feed. The shortlist is capped by profile. For German descriptions, **Translate Into English** uses the browser’s local Translator API when available, or configured local Ollama. Some browsers require downloading the translation model first. Prepared applications keep the original job description. Run automatic refresh by selecting a refresh interval in Profiles and keeping the tab open.

**Search LinkedIn** and **Search Arbeitsagentur** open keyword searches for your selected profile. Use **Add A Listing** to bring over the URL, description, and posting date for ranking. LinkedIn requires authorization for automated collection. The Bundesagentur für Arbeit's documented third-party distribution uses its HR-BA-XML cooperation model. These sources appear as manually imported listings when added through JobCraft. [LinkedIn's automation policy](https://www.linkedin.com/help/recruiter/answer/a1341387) · [Bundesagentur HR-BA-XML](https://www.arbeitsagentur.de/unternehmen/arbeitskraefte/hr-ba-xml-schnittstelle)

## Set Up Masters Once

1. Open **Profiles → Applicant And Master Documents** in the private workspace.
2. Open each Overleaf project and select **File → Download as source (.zip)**. Upload the four source ZIPs into their corresponding slots in JobCraft. Pick the appropriate main `.tex` file if the app selected a different one. Overleaf requires access to the project. JobCraft uses the exported source and keeps master files in private browser storage. [Overleaf export guide](https://docs.overleaf.com/managing-projects-and-files/downloading-a-project)
3. Use **Edit Saved LaTeX** to update a source file. Changes carry forward to new applications. Upload **German Supporting Documents** and **English Supporting Documents** separately. The application package automatically includes the saved PDFs for its selected language.

## Prepare And Record An Application

1. Select **Prepare Application** on a result. JobCraft fills in the listing details and the selected profile’s saved full name. **Master Documents** shows both language-specific masters, when available. Choose **View LaTeX Source** to inspect an individual file or **Preview Master PDF** to typeset the original.
2. Compare **Original** and **Proposed Text** in the separate CV and cover-letter sections. With Ollama enabled, you can get additional CV bullet or summary edits and letter paragraph edits grounded in the saved CV and any verified facts you add. Check the edits you want and select **Apply Checked Changes And Compile PDFs**. JobCraft applies those changes to application copies, preserves unchecked text, and keeps both master projects intact. You can download the edited source ZIPs from the document panels. For a custom layout, text markers such as `JOBCRAFT_SUMMARY` and `JOBCRAFT_LETTER` identify otherwise ambiguous areas.
3. JobCraft saves the compiled PDFs to a draft folder when folder saving is enabled on Windows. The CV is `Lebenslauf_<PreferredName>.pdf` or `CV_<PreferredName>.pdf`. The letter is `Anschreiben_<PreferredName>.pdf` or `Cover_Letter_<PreferredName>.pdf`. A combined supporting PDF is `Weiteren-Unterlagen_<PreferredName>.pdf` or `Other_Documents_<PreferredName>.pdf`.
4. Approve the handoff and click **Open Employer Portal**. Complete the portal steps and upload your PDFs. Return to JobCraft, confirm that you submitted, enter the actual application date, and attach the employer’s confirmation PDF if available. The tracker distinguishes an applicant-reported submission from one with a confirmation attachment.
5. The final archive uses the actual date and the matching `Applications/Specific Positions`, `Applications/Unsolicited`, or `Applications/Outside Germany` folder. Windows opens the saved folder. The ZIP export works as a fallback whenever direct folder saving is unavailable.

## Import And Export Excel

In **Application Tracker**, click **Upload Excel (.xlsx)** and choose your existing workbook. A worksheet must contain **Category, Company, Location, Description, Link, Status, Applied on, Comments**. JobCraft appends records to the active person, skips duplicates, and leaves the original workbook intact. **Download Excel (.xlsx)** exports the combined tracker. Use the private workspace for persistence across browser sessions.

## Provider Settings And Tests

Copy `.env.example` to `.env` if you need to configure providers or an alternate archive location. Local Ollama is optional. Gemini requires individual consent before sending application facts to a free-tier project. Configure its key and model only with the provider’s billing and data policies understood. [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

Run `npm test` for ranking, document names, safe LaTeX changes, ZIP/Excel exports, and local API checks. Set `JOBCRAFT_TEST_PDF=1` to exercise actual Tectonic compilation.
