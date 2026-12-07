# JobCraft 2.0

The [published website](https://srikanth-aryasomayajula.github.io/JobCraft_2.0/) searches public job feeds directly from the browser. Choose a search profile, click **Search Live Jobs**, and open a listing’s **Keyword And Description Matches**. The match percentage represents rule-based fit. Source dates appear as posted, updated, or unavailable according to the provider’s metadata.

## Open the private workspace

On Windows, download or clone the repository once, extract it if necessary, and double-click **Start JobCraft.cmd**. The launcher starts the private service and opens JobCraft in your default browser. It requires Node.js 22 or later. PDF compilation requires [Tectonic](https://tectonic-typesetting.github.io/book/latest/installation/) on PATH or the executable location set in the private `.env` file. First-time compilation can take longer while Tectonic downloads packages. Ollama drafting and translation require a running local Ollama installation with a configured model. Developer startup is also available with `npm start`.

The launcher uses `Documents\Applications` by default, based on the Windows Documents location. If you already have an Applications folder elsewhere, set `JOBCRAFT_ARCHIVE_ROOT` to that folder in `.env`. The service listens only on `127.0.0.1:4173`. Keep `.env`, source ZIPs and application folders private. Personal defaults and Overleaf project links belong in `.env`, never in the published site.

## Search and Translate

- **Greenhouse** searches selected employer boards through its [public Job Board API](https://developers.greenhouse.io/job-board.html).
- **SmartRecruiters** searches the public ALTEN and Bosch boards by default, then retrieves relevant descriptions and published dates. You can edit the employer tokens in Profiles. [Public Posting API](https://developers.smartrecruiters.com/docs/posting-api)
- **Aiploya** provides a public syndicated feed for Germany, Austria and Switzerland. [Public job feed](https://aiploya.com/en/job-board-api)
- **Jooble** adds regional coverage in the private workspace with a country-specific API key such as `JOOBLE_KEY_DE`. It supplies excerpts for ranking and the option to add the full description. [Jooble REST API](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation)

Search results depend on advertised vacancies and which sources are available. Add a listing manually when a portal has no authorized feed. The shortlist is capped by profile. For German descriptions, **Translate Into English** uses the browser’s local Translator API when available, or configured local Ollama. Some browsers require downloading the translation model first. Prepared applications keep the original job description. Run automatic refresh by selecting a refresh interval in Profiles and keeping the tab open.

## Set Up Masters Once

1. Open **Profiles → Applicant And Master Documents** in the private workspace.
2. Open each Overleaf project and select **File → Download as source (.zip)**. Upload the four source ZIPs into their corresponding slots in JobCraft. Pick the appropriate main `.tex` file if the app selected a different one. Overleaf requires access to the project. JobCraft uses the exported source and keeps master files in private browser storage. [Overleaf export guide](https://docs.overleaf.com/managing-projects-and-files/downloading-a-project)
3. Upload your combined **Supporting PDF**. Set your full name and preferred filename name in the applicant settings. You can replace masters or the supporting PDF later.

## Prepare And Record An Application

1. Select **Prepare Application** on a result. JobCraft fills in the role, company, location, source, application link, description, and your applicant name, then loads the language-appropriate masters. With Ollama configured, it drafts suggestions using text from the CV master unless you provide verified facts. Review the suggestions before selecting them.
2. Tick the CV and/or letter changes you want and click **Compile Application PDFs**. JobCraft works on local copies of the LaTeX projects and compiles the chosen wording, along with a job-description PDF. The master project stays intact. A custom CV can use `JOBCRAFT_SUMMARY` at the intended location. Custom letters can use `JOBCRAFT_LETTER` for the text body, `JOBCRAFT_COMPANY`, `JOBCRAFT_ROLE`, and `JOBCRAFT_APPLICANT` for the corresponding fields. Standard LaTeX opening/closing commands also identify supported letter body boundaries. If the letter layout is ambiguous, mark the body once in the master.
3. JobCraft saves the compiled PDFs to a draft folder when folder saving is enabled on Windows. The CV is `Lebenslauf_<PreferredName>.pdf` or `CV_<PreferredName>.pdf`. The letter is `Anschreiben_<PreferredName>.pdf` or `Cover_Letter_<PreferredName>.pdf`. A combined supporting PDF is `Weiteren-Unterlagen_<PreferredName>.pdf` or `Other_Documents_<PreferredName>.pdf`.
4. Approve the handoff and click **Open Employer Portal**. Complete the portal steps and upload your PDFs. Return to JobCraft, confirm that you submitted, enter the actual application date, and attach the employer’s confirmation PDF if available. The tracker distinguishes an applicant-reported submission from one with a confirmation attachment.
5. The final archive uses the actual date and the matching `Applications/Specific Positions`, `Applications/Unsolicited`, or `Applications/Outside Germany` folder. Windows opens the saved folder. The ZIP export works as a fallback whenever direct folder saving is unavailable.

## Import And Export Excel

In **Application Tracker**, click **Upload Excel (.xlsx)** and choose your existing workbook. A worksheet must contain **Category, Company, Location, Description, Link, Status, Applied on, Comments**. JobCraft appends records to the active person, skips duplicates, and leaves the original workbook intact. **Download Excel (.xlsx)** exports the combined tracker. Use the private workspace for persistence across browser sessions.

## Provider Settings And Tests

Copy `.env.example` to `.env` if you need to configure providers or an alternate archive location. Local Ollama is optional. Gemini requires individual consent before sending application facts to a free-tier project. Configure its key and model only with the provider’s billing and data policies understood. [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

Run `npm test` for ranking, document names, safe LaTeX changes, ZIP/Excel exports, and local API checks. Set `JOBCRAFT_TEST_PDF=1` to exercise actual Tectonic compilation.
