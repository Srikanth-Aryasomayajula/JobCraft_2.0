import { applicationPath, brief, headers, latex, list, presets, safeLink, shortlist, tailor, tiers } from './core.js';
import { workbook, zip } from './export.js';
import { leads, samples } from './samples.js';

const $ = id => document.getElementById(id);
const make = (tag, text, cls) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (cls) element.className = cls;
  return element;
};
const external = (text, url) => Object.assign(make('a', text), { href: safeLink(url), target: '_blank', rel: 'noopener noreferrer' });
const button = (text, action, cls = 'secondary') => {
  const control = make('button', text, cls);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
};
const option = (text, value) => Object.assign(make('option', text), { value });
const data = form => Object.fromEntries(new FormData(form));
const local = location.hostname === '127.0.0.1' && location.protocol === 'http:';
const storeKey = 'jobcraft-2-workspace-v1';
const newSearch = preset => ({ id: crypto.randomUUID(), refresh: '0',
  ...(presets[preset] || { ...presets.crash, name: 'Custom search', category: 'Other', contract: 'any', queries: '', focus: '', core: '', boards: '' }),
  imports: []
});
const newPerson = name => ({ id: crypto.randomUUID(), name, profiles: [newSearch('crash'), newSearch('cad')], records: [], evidence: [] });
const first = newPerson('Personal workspace');
let state = { people: [first], activePerson: first.id, activeProfile: first.profiles[0].id };
try {
  const stored = local ? JSON.parse(localStorage.getItem(storeKey)) : null;
  if (stored?.people?.length) state = stored;
} catch {
  $('workspace-mode').textContent = 'Browser storage unavailable';
}
const person = () => state.people.find(entry => entry.id === state.activePerson) || state.people[0];
const profile = () => person().profiles.find(entry => entry.id === state.activeProfile) || person().profiles[0];
function save() {
  if (!local) return;
  try { localStorage.setItem(storeKey, JSON.stringify(state)); }
  catch { throw new Error('Browser storage is full or disabled. Export your tracker before closing this page.'); }
}

const countryNames = { de: 'Germany', at: 'Austria', ch: 'Switzerland', gb: 'United Kingdom', nl: 'Netherlands', ie: 'Ireland', us: 'United States', ca: 'Canada', au: 'Australia', fr: 'France', be: 'Belgium' };
for (const select of document.querySelectorAll('.country')) {
  select.replaceChildren(...Object.entries(countryNames).map(([code, name]) => option(name, code)));
}
const sections = { discovery: 'Job discovery', companies: 'Company research', application: 'Application studio', tracker: 'Application tracker', profiles: 'Profiles' };
let capabilities = { local: false, jooble: [], ollama: false, gemini: false };
const searches = new Map();
const drafts = new Map();
const masters = new Map();
const appForm = $('application-form');
const recordForm = $('record-form');
const current = () => searches.get(profile().id) || { jobs: [], message: '', sources: [] };
const appFields = () => data(appForm);
const sampleUrl = url => safeLink(url) && new URL(url).hostname === 'example.com';

async function api(path, body) {
  const response = await fetch(`/api/${path}`, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : undefined);
  if (!response.ok) throw new Error((await response.json()).error || 'The local workspace request failed.');
  return path === 'compile' ? new Uint8Array(await response.arrayBuffer()) : response.json();
}

function route() {
  const page = Object.hasOwn(sections, location.hash.slice(1)) ? location.hash.slice(1) : 'discovery';
  for (const id of Object.keys(sections)) $(id).hidden = id !== page;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('breadcrumb').textContent = sections[page];
  if (page === 'companies') renderCompanies();
  if (page === 'tracker') renderTracker();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

function controls() {
  $('person-select').replaceChildren(...state.people.map(entry => option(entry.name, entry.id)));
  $('person-select').value = person().id;
  $('profile-select').replaceChildren(...person().profiles.map(entry => option(entry.name, entry.id)));
  $('profile-select').value = profile().id;
  const selected = profile();
  $('profile-caption').textContent = `${selected.name} · ${selected.location ? `${selected.location}, ` : ''}${countryNames[selected.country]} · Up to ${selected.limit} roles`;
  for (const [key, value] of Object.entries(selected)) {
    const field = $('settings-form').elements.namedItem(key);
    if (field) field.value = value;
  }
  $('live-search').disabled = !capabilities.local || Boolean(current().pending);
  $('draft-ai').disabled = $('provider').value === 'manual';
  $('description-pdf').disabled = !capabilities.local;
  $('workspace-mode').textContent = capabilities.local ? 'Private local workspace' : 'Public preview';
  $('profile-storage').textContent = local ? 'Searches and tracking are separate for each person and saved in this browser.' :
    'Profiles and tracking in this preview last until you reload or close the tab.';
  $('public-note').hidden = capabilities.local;
}

function renderJobs() {
  const result = current();
  const { ranked, visible } = shortlist([...result.jobs, ...profile().imports], profile());
  const filter = $('tier-filter').value;
  const shown = filter === 'shortlist' ? visible : ranked.filter(job => job.tier === Number(filter)).slice(0, Number(profile().limit));
  $('result-status').textContent = [
    result.message || (ranked.length ? '' : 'Search live listings, add a job description, or try the fictional samples.'),
    ...result.sources.map(source => source.error ? `${source.name}: ${source.error}` : `${source.name}: ${source.count} listings`),
    ranked.length ? `${shown.length} shown · ${ranked.length} ranked` : ''
  ].filter(Boolean).join('\n');
  $('tier-summary').replaceChildren(...tiers.map((tier, i) => {
    const card = make('div', '', 'stat');
    card.append(make('strong', String(ranked.filter(job => job.tier === i).length)), make('span', tier));
    return card;
  }));
  $('jobs').replaceChildren(...shown.map(jobCard));
  if (!shown.length) $('jobs').append(make('p', ranked.length ? 'No listings in this view. Try a different tier.' : 'Your shortlist will appear here.', 'empty'));
  $('live-search').disabled = !capabilities.local || Boolean(result.pending);
}

function jobCard(job) {
  const card = make('article', '', 'card job');
  const heading = make('div', '', 'job-header');
  const role = make('div');
  role.append(make('p', `${job.company} · ${job.location}`, 'muted'), make('h3', job.title));
  const score = make('span', `${tiers[job.tier]} · ${job.score}/100`, 'pill');
  score.dataset.tier = job.tier;
  heading.append(role, score);
  const details = make('details');
  const reasons = make('ul');
  reasons.append(...job.reasons.map(reason => make('li', reason)));
  details.append(make('summary', 'Match evidence and description'), reasons, make('p', job.description || 'No description supplied.', 'description'));
  const actions = make('div', '', 'actions');
  actions.append(button('Prepare application', () => openApplication(job)));
  if (!sampleUrl(job.url)) actions.append(external('Source listing ↗', job.url));
  if (job.detail !== 'full') actions.append(button('Add full description', () => showImport(job)));
  card.append(heading, make('p', `${job.source} · ${job.detail === 'full' ? 'Full description' : 'Excerpt'}`, 'muted'), details, actions);
  return card;
}

async function liveSearch(selected = profile()) {
  const prior = searches.get(selected.id);
  if (!capabilities.local || prior?.pending) return;
  const next = { ...prior, pending: true, message: 'Searching configured sources…', sources: prior?.sources || [], jobs: prior?.jobs || [], time: Date.now() };
  searches.set(selected.id, next);
  if (profile().id === selected.id) renderJobs();
  try {
    const result = await api('search', selected);
    const usable = result.sources.some(source => !source.error);
    next.jobs = usable ? result.jobs : next.jobs;
    next.sources = result.sources;
    next.message = usable ? 'Live search complete' : 'Live search failed. Any previous results are still shown.';
  } catch (error) {
    next.message = error.message;
    next.sources = [];
  } finally {
    next.pending = false;
    if (profile().id === selected.id) {
      renderJobs();
      if (location.hash === '#companies') renderCompanies();
    }
  }
}
$('live-search').onclick = () => liveSearch();
$('load-example').onclick = () => {
  if (current().pending) return;
  searches.set(profile().id, { jobs: samples, message: 'Showing fictional listings for a test run.', sources: [], time: Date.now() });
  renderJobs();
};
setInterval(() => {
  const selected = profile();
  const minutes = Number(selected.refresh);
  if (minutes > 0 && Date.now() - (current().time || 0) >= minutes * 60_000) liveSearch(selected);
}, 60_000);
$('tier-filter').onchange = renderJobs;

function showImport(job) {
  const form = $('import-form');
  form.reset();
  form.querySelector('.feedback').textContent = '';
  if (job) for (const key of ['title', 'company', 'location', 'url']) form.elements[key].value = job[key];
  form.hidden = false;
  $('import-toggle').setAttribute('aria-expanded', 'true');
  form.elements[job ? 'description' : 'title'].focus();
}
function hideImport() {
  $('import-form').hidden = true;
  $('import-toggle').setAttribute('aria-expanded', 'false');
}
$('import-toggle').onclick = () => $('import-form').hidden ? showImport() : hideImport();
$('import-cancel').onclick = hideImport;
$('import-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const job = data(form);
  job.url = safeLink(job.url);
  if (!job.url) { form.querySelector('.feedback').textContent = 'Use a valid HTTP or HTTPS listing address.'; return; }
  const imports = profile().imports;
  const prior = [...current().jobs, ...imports].find(entry => entry.url === job.url);
  profile().imports = [...imports.filter(entry => entry.url !== job.url), { ...prior, ...job, detail: 'full', source: 'Manual import' }];
  try { save(); } catch (error) { form.querySelector('.feedback').textContent = error.message; }
  $('tier-filter').value = String(shortlist([profile().imports.at(-1)], profile()).ranked[0]?.tier ?? 3);
  renderJobs();
  if (!form.querySelector('.feedback').textContent) hideImport();
};

function renderCompanies() {
  const selected = profile();
  const fromSearch = shortlist([...current().jobs, ...selected.imports], selected).ranked
    .filter(job => job.source !== 'Fictional sample' && job.tier < 3)
    .map(job => ({ company: job.company, kind: 'Job listing', note: `${job.title} · ${job.location}`, url: job.url }));
  const relevantLeads = list(selected.focus).some(term => /crash|ls.dyna|berechnungsingenieur/i.test(term)) ? leads : [];
  const groups = new Map();
  for (const item of [...person().evidence, ...fromSearch, ...relevantLeads]) {
    const key = item.company.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    const group = groups.get(key);
    if (!group.some(entry => entry.url === item.url)) group.push(item);
  }
  $('company-list').replaceChildren(...[...groups.values()].map(group => {
    const card = make('article', '', 'card job');
    card.append(make('h3', group[0].company));
    for (const item of group.slice(0, 5)) {
      const evidence = make('p', `${item.note} · `, 'muted');
      evidence.append(external(`${item.kind} ↗`, item.url));
      card.append(evidence);
    }
    card.append(button('Prepare unsolicited application', () => openApplication(group[0], 'unsolicited')));
    return card;
  }));
  if (!groups.size) $('company-list').append(make('p', 'Company evidence will appear here after a search or manual addition.', 'empty'));
  const terms = list(selected.queries).slice(0, 2).join(' OR ');
  $('research-link').href = `https://www.google.com/search?q=${encodeURIComponent(`${terms} conference speaker biography career experience -site:linkedin.com`)}`;
}
$('company-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const entry = data(form);
  entry.url = safeLink(entry.url);
  const feedback = form.querySelector('.feedback');
  if (!entry.url) { feedback.textContent = 'Use a valid public web address.'; return; }
  person().evidence.unshift(entry);
  try { save(); form.reset(); feedback.textContent = 'Company evidence saved.'; }
  catch (error) { feedback.textContent = error.message; }
  renderCompanies();
};

const masterKey = (personId, language, type) => `${personId}/${language}/${type}`;
function documentFromMaster(language, type) {
  const master = masters.get(masterKey(person().id, language, type));
  return { files: new Map(master?.files), main: master?.main || '', source: master?.source || '', pdf: null };
}
function freshDraft(job, type = 'specific') {
  const selected = profile();
  return {
    details: {
      company: job?.company || '', title: job?.title || (type === 'unsolicited' ? selected.category : ''),
      location: job?.location || '', url: type === 'specific' ? job?.url || '' : '',
      country: selected.country, type, language: selected.language, applicant: '', description: job?.description || ''
    },
    facts: '', summary: '', letter: '', docs: {
      cv: documentFromMaster(selected.language, 'cv'),
      letter: documentFromMaster(selected.language, 'letter')
    }, attachments: [], jd: null, handedOff: false, approved: false, sample: sampleUrl(job?.url),
    revision: 0
  };
}
function draft() {
  const id = profile().id;
  if (!drafts.has(id)) drafts.set(id, freshDraft());
  return drafts.get(id);
}
function openApplication(job, type) {
  const currentDraft = drafts.get(profile().id);
  if (currentDraft && currentDraft.details.company && !confirm('Start a new application and replace the current draft for this search profile?')) return;
  drafts.set(profile().id, freshDraft(job, type));
  renderDraft();
  location.hash = 'application';
}
function changeDraft(target = draft()) {
  target.approved = false;
  target.handedOff = false;
  target.revision += 1;
  if (target === draft()) refreshApproval();
}
function refreshApproval() {
  const item = draft();
  const ready = item.docs.cv.pdf && item.docs.letter.pdf;
  $('approval').checked = item.approved;
  $('approval').disabled = !ready || !safeLink(item.details.url) || item.sample;
  $('handoff').disabled = $('approval').disabled || !item.approved;
  $('handoff-status').textContent = item.sample ? 'Sample listings cannot be handed off.' :
    item.handedOff ? 'Employer page requested. Submit there and attach the employer’s confirmation below.' :
    !ready ? 'Compile or attach the CV and cover-letter PDFs before approving.' : '';
}
function renderBrief() {
  const lines = brief({ description: draft().details.description }, profile());
  const container = $('job-brief');
  container.replaceChildren();
  if (lines.length) {
    const details = make('details');
    const items = make('ul');
    items.append(...lines.map(line => make('li', line)));
    details.append(make('summary', 'Relevant lines from the description'), items);
    container.append(details);
  }
}
function renderDraft() {
  const item = draft();
  for (const [name, value] of Object.entries(item.details)) appForm.elements[name].value = value;
  for (const name of ['facts', 'summary', 'letter']) $(name).value = item[name];
  $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'Cover letter'));
  $('cloud-consent').checked = false;
  $('draft-status').textContent = '';
  $('attachments').value = '';
  renderAttachments();
  recordForm.reset();
  recordForm.querySelector('.feedback').textContent = '';
  renderBrief();
  refreshApproval();
}
function renderAttachments(message = '') {
  const selected = draft();
  $('description-status').textContent = [message, selected.jd ? 'Job description PDF ready.' : '',
    selected.attachments.length ? `Supporting PDFs: ${selected.attachments.map(item => item.name).join(', ')}` : ''].filter(Boolean).join(' ');
}
appForm.addEventListener('input', () => {
  const item = draft();
  const updated = appFields();
  if (['company', 'title', 'location', 'description'].some(key => updated[key] !== item.details[key])) {
    item.jd = null;
    renderAttachments();
  }
  if (['company', 'title', 'language', 'applicant'].some(key => updated[key] !== item.details[key])) {
    item.docs.cv.pdf = null;
    item.docs.letter.pdf = null;
    $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'Cover letter'));
  }
  item.details = updated;
  item.sample = sampleUrl(updated.url);
  changeDraft(item);
  renderBrief();
});
appForm.onsubmit = event => event.preventDefault();
for (const name of ['facts', 'summary', 'letter']) {
  $(name).addEventListener('input', () => {
    draft()[name] = $(name).value;
    changeDraft();
  });
}
function aiControls() {
  const choice = $('provider');
  const previous = choice.value;
  choice.replaceChildren(option('Manual review', 'manual'));
  if (capabilities.ollama) choice.append(option('Ollama (local)', 'ollama'));
  if (capabilities.gemini) choice.append(option('Gemini (cloud)', 'gemini'));
  if ([...choice.options].some(entry => entry.value === previous)) choice.value = previous;
  $('cloud-choice').hidden = choice.value !== 'gemini';
  $('draft-ai').disabled = choice.value === 'manual';
}
$('provider').onchange = () => { $('cloud-consent').checked = false; aiControls(); };
$('draft-ai').onclick = async () => {
  const target = draft();
  const revision = target.revision;
  const provider = $('provider').value;
  const cloudConsent = $('cloud-consent').checked;
  const output = $('draft-status');
  if (provider === 'gemini' && !cloudConsent) { output.textContent = 'Approve sharing for this draft first.'; return; }
  if (!target.facts.trim()) { output.textContent = 'Enter facts the draft can use.'; return; }
  const control = $('draft-ai');
  control.disabled = true;
  $('cloud-consent').checked = false;
  output.textContent = 'Generating a draft for review…';
  try {
    const result = await api('draft', {
      provider, cloudConsent, facts: target.facts, language: target.details.language, company: target.details.company,
      role: target.details.title, description: target.details.description
    });
    if (target.revision !== revision || draft() !== target) {
      if (draft() === target) output.textContent = 'Materials changed while drafting. Generate a new draft for the current details.';
      return;
    }
    target.summary = $('summary').value = result.summary;
    target.letter = $('letter').value = result.letter;
    changeDraft(target);
    output.textContent = 'Review the wording and verify every factual claim before compiling.';
  } catch (error) { if (draft() === target) output.textContent = error.message; }
  finally { aiControls(); }
};

const genericTex = body => [
  '\\documentclass[11pt,a4paper]{article}', '\\usepackage[margin=24mm]{geometry}',
  '\\setlength{\\parindent}{0pt}', '\\setlength{\\parskip}{0.7em}',
  '\\begin{document}', ...body, '\\end{document}'
].join('\n');

function letterSeed(language) {
  return genericTex([
    '\\textbf{JOBCRAFT_APPLICANT}\\par', 'JOBCRAFT_COMPANY\\par', '\\vspace{8mm}',
    language === 'en' ? '\\textbf{Application for JOBCRAFT_ROLE}\\par' : '\\textbf{Bewerbung: JOBCRAFT_ROLE}\\par',
    language === 'en' ? 'Dear Hiring Team,' : 'Guten Tag,', '', 'JOBCRAFT_LETTER', '',
    language === 'en' ? 'Kind regards,' : 'Mit freundlichen Grüßen', '', 'JOBCRAFT_APPLICANT'
  ]);
}
function field(label, input) {
  const wrapper = make('label', label);
  wrapper.append(input);
  return wrapper;
}
function fileInput(accept, multiple = false) {
  return Object.assign(make('input'), { type: 'file', accept, multiple });
}
const utf8 = new TextEncoder();
function binary64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
async function getBytes(file) {
  if (file.size > 15 * 1024 * 1024) throw new Error('Each file must be 15 MB or smaller.');
  return new Uint8Array(await file.arrayBuffer());
}
async function readPdf(file) {
  if (!file) throw new Error('Select a PDF file.');
  const bytes = await getBytes(file);
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('The selected file is not a PDF.');
  return bytes;
}
const docName = (type, language) => type === 'cv' ? `CV_${language.toUpperCase()}.pdf` : language === 'en' ? 'Cover_Letter_EN.pdf' : 'Anschreiben_DE.pdf';

function documentEditor(type, title) {
  const target = draft();
  const doc = target.docs[type];
  const ownerId = person().id;
  const wrapper = make('div', '', 'card form');
  const sourceFile = fileInput('.tex');
  const folder = fileInput('', true);
  folder.setAttribute('webkitdirectory', '');
  const pdfFile = fileInput('.pdf,application/pdf');
  const entry = make('select');
  const source = Object.assign(make('textarea'), { rows: 8, value: doc.source, spellcheck: false });
  const message = make('p', '', 'feedback');
  message.setAttribute('role', 'status');
  let entryRead = 0;
  const pdfButton = button('Download PDF', () => download(new Blob([doc.pdf], { type: 'application/pdf' }), docName(type, target.details.language)));
  const compileButton = button('Compile PDF', async () => {
    if (!doc.main || !doc.source.trim()) { message.textContent = 'Import or create a LaTeX entry file first.'; return; }
    const revision = target.revision;
    compileButton.disabled = true;
    message.textContent = 'Compiling with Tectonic…';
    try {
      const files = new Map(doc.files);
      files.set(doc.main, utf8.encode(doc.source));
      const pdf = await compileFiles(doc.main, files);
      if (revision !== target.revision) { message.textContent = 'Materials changed. Compile again to use the current version.'; return; }
      doc.pdf = pdf;
      changeDraft(target);
      message.textContent = 'PDF compiled. Download and review it.';
    } catch (error) { message.textContent = error.message; }
    finally { compileButton.disabled = !capabilities.local; pdfButton.disabled = !doc.pdf; }
  });
  compileButton.disabled = !capabilities.local;
  pdfButton.disabled = !doc.pdf;

  function invalidate() {
    doc.pdf = null;
    pdfButton.disabled = true;
    changeDraft(target);
  }
  function entryOptions() {
    const options = [...doc.files.keys()].filter(name => name.toLowerCase().endsWith('.tex'));
    entry.replaceChildren(...options.map(name => option(name, name)));
    if (!options.length) entry.append(option('No project loaded', ''));
    entry.value = doc.main;
    entry.disabled = !options.length;
  }
  function setProject(files, main, contents) {
    doc.files = files;
    doc.main = main;
    doc.source = source.value = contents;
    invalidate();
    entryOptions();
  }
  async function importProject(files, directory) {
    const task = ++entryRead;
    try {
      if (!files.length) return;
      if (files.length > 100 || files.reduce((total, file) => total + file.size, 0) > 16 * 1024 * 1024) {
        throw new Error('The project can contain up to 100 files and 16 MB.');
      }
      const loaded = new Map(await Promise.all(files.map(async file => [
        directory ? file.webkitRelativePath.split('/').slice(1).join('/') : file.name, await getBytes(file)
      ])));
      const main = loaded.has('main.tex') ? 'main.tex' : [...loaded.keys()].find(name => name.endsWith('.tex') && !name.includes('/')) ||
        [...loaded.keys()].find(name => name.endsWith('.tex'));
      if (!main) throw new Error('No .tex entry file was found.');
      if (task !== entryRead) return;
      setProject(loaded, main, new TextDecoder().decode(loaded.get(main)));
      message.textContent = 'Project loaded. Select the Overleaf main document and edit the source as needed.';
    } catch (error) { if (task === entryRead) message.textContent = error.message; }
  }
  sourceFile.onchange = () => importProject([...sourceFile.files], false);
  folder.onchange = () => importProject([...folder.files], true);
  entry.onchange = () => {
    if (doc.main) doc.files.set(doc.main, utf8.encode(doc.source));
    doc.main = entry.value;
    doc.source = source.value = new TextDecoder().decode(doc.files.get(doc.main));
    invalidate();
  };
  source.oninput = () => {
    if (!doc.main) { doc.main = 'main.tex'; doc.files.set(doc.main, new Uint8Array()); entryOptions(); }
    doc.source = source.value;
    invalidate();
  };
  pdfFile.onchange = async () => {
    const revision = target.revision;
    try {
      const pdf = await readPdf(pdfFile.files[0]);
      if (revision !== target.revision) { message.textContent = 'Materials changed. Select the current PDF again.'; return; }
      doc.pdf = pdf;
      pdfButton.disabled = false;
      changeDraft(target);
      message.textContent = 'PDF attached.';
    } catch (error) { message.textContent = error.message; }
  };
  const marker = type === 'cv' ? 'JOBCRAFT_SUMMARY' : 'JOBCRAFT_LETTER';
  const editActions = make('div', '', 'actions');
  editActions.append(button(`Insert ${type === 'cv' ? 'summary' : 'letter'} marker`, () => {
    source.setRangeText(marker, source.selectionStart, source.selectionEnd, 'end');
    source.oninput();
    source.focus();
  }), button('Insert tailored text', () => {
    const patched = tailor(source.value, { ...target.details, role: target.details.title, summary: target.summary, letter: target.letter });
    if (patched === source.value) { message.textContent = 'Add a marker to the source and enter the tailored text first.'; return; }
    source.value = patched;
    source.oninput();
    message.textContent = 'Tailored text inserted. Review it in the source, then compile.';
  }));
  if (type === 'letter') editActions.append(button('Use letter template', () => {
    if (doc.source && !confirm('Replace the cover-letter project with the included template?')) return;
    setProject(new Map([['main.tex', new Uint8Array()]]), 'main.tex', letterSeed(target.details.language));
  }));
  const masterActions = make('div', '', 'actions');
  masterActions.append(button('Save as session master', () => {
    if (!doc.main || !doc.source.trim()) { message.textContent = 'Import or enter the master LaTeX first.'; return; }
    const key = masterKey(ownerId, target.details.language, type);
    if (masters.has(key) && !confirm('Replace the saved session master for this language?')) return;
    masters.set(key, { files: new Map(doc.files), main: doc.main, source: doc.source });
    message.textContent = 'Master saved for this person and language until this tab closes.';
  }), button('Load session master', () => {
    const master = masters.get(masterKey(ownerId, target.details.language, type));
    if (!master) { message.textContent = 'There is no session master for this person and language.'; return; }
    if (doc.source && !confirm('Replace the current project with the saved session master?')) return;
    setProject(new Map(master.files), master.main, master.source);
    message.textContent = 'Master loaded as a working copy.';
  }));
  const actions = make('div', '', 'actions');
  actions.append(compileButton, pdfButton, button('Download project ZIP', () => {
    if (!doc.main || !doc.source.trim()) { message.textContent = 'Import or enter LaTeX first.'; return; }
    const files = new Map(doc.files);
    files.set(doc.main, utf8.encode(doc.source));
    download(zip([...files]), `JobCraft_${type}_${target.details.language.toUpperCase()}.zip`);
  }));
  wrapper.append(make('h3', title), field('Overleaf project folder', folder), field('Single .tex file', sourceFile),
    field('Main .tex file', entry), field('LaTeX source', source), masterActions, editActions, actions, field('Or attach a ready PDF', pdfFile), message);
  entryOptions();
  return wrapper;
}

function compileFiles(main, files) {
  return api('compile', { main, files: [...files].map(([name, bytes]) => ({ name, data: binary64(bytes) })) });
}

$('description-pdf').onclick = async () => {
  const target = draft();
  const { title, company, location, description } = target.details;
  if (!description.trim()) { renderAttachments('Enter the job description first.'); return; }
  const revision = target.revision;
  $('description-pdf').disabled = true;
  renderAttachments('Compiling the job description…');
  try {
    const source = genericTex([`\\section*{${latex(title || 'Job description')}}`, latex(`${company} · ${location}`), '', latex(description)]);
    const pdf = await compileFiles('description.tex', new Map([['description.tex', utf8.encode(source)]]));
    if (target.revision !== revision) { if (target === draft()) renderAttachments('Materials changed. Compile the current description again.'); return; }
    target.jd = pdf;
    changeDraft(target);
    if (target === draft()) renderAttachments();
  } catch (error) { if (target === draft()) renderAttachments(error.message); }
  finally { $('description-pdf').disabled = !capabilities.local; }
};

const jdUpload = fileInput('.pdf,application/pdf');
$('description-pdf').parentElement.before(field('Or attach a ready job description PDF', jdUpload));
jdUpload.onchange = async () => {
  const target = draft();
  const revision = target.revision;
  try {
    const pdf = await readPdf(jdUpload.files[0]);
    if (target.revision !== revision || target !== draft()) return;
    target.jd = pdf;
    changeDraft(target);
    renderAttachments();
  } catch (error) { if (target === draft()) renderAttachments(error.message); }
  finally { jdUpload.value = ''; }
};

$('attachments').onchange = async () => {
  const target = draft();
  const selection = [...$('attachments').files];
  try {
    if (selection.length > 12 || selection.reduce((sum, file) => sum + file.size, 0) > 36 * 1024 * 1024) {
      throw new Error('Select up to 12 supporting PDFs, totaling at most 36 MB.');
    }
    const attachments = await Promise.all(selection.map(async file => ({ name: file.name, bytes: await readPdf(file) })));
    if (target !== draft()) return;
    target.attachments = attachments;
    changeDraft(target);
    renderAttachments();
  } catch (error) { if (target === draft()) renderAttachments(error.message); }
};

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(make('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

$('approval').onchange = () => {
  draft().approved = $('approval').checked;
  if (!draft().approved) draft().handedOff = false;
  refreshApproval();
};
$('handoff').onclick = () => {
  const target = draft();
  const address = safeLink(target.details.url);
  if (!target.approved || !address || target.sample || !target.docs.cv.pdf || !target.docs.letter.pdf) return;
  const link = external('Open employer website', address);
  document.body.append(link);
  link.click();
  link.remove();
  target.handedOff = true;
  refreshApproval();
};

function detailsFile(target, submission) {
  return JSON.stringify({
    ...target.details,
    category: profile().category, profile: profile().name, ...submission
  }, null, 2);
}
function pack(target, path, submission = {}, evidence) {
  const { language } = target.details;
  const entries = [
    [`${path}/Application_Details.json`, detailsFile(target, submission)]
  ];
  for (const [type, doc] of Object.entries(target.docs)) {
    if (doc.pdf) entries.push([`${path}/${docName(type, language)}`, doc.pdf]);
  }
  if (target.jd) entries.push([`${path}/Stellenbeschreibung.pdf`, target.jd]);
  if (evidence) entries.push([`${path}/Submission_Confirmation.pdf`, evidence]);
  const used = new Set(entries.map(([name]) => name.toLowerCase()));
  for (const file of target.attachments) {
    const stem = file.name.replace(/\.pdf$/i, '').normalize('NFKC').replace(/[^\p{L}\p{N}_. -]/gu, '_')
      .replace(/^[. ]+|[. ]+$/g, '').slice(0, 100) || 'Attachment';
    const safeStem = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? `Attachment_${stem}` : stem;
    let name = `${path}/${safeStem}.pdf`;
    let count = 2;
    while (used.has(name.toLowerCase())) name = `${path}/${safeStem}_${count++}.pdf`;
    used.add(name.toLowerCase());
    entries.push([name, file.bytes]);
  }
  return zip(entries);
}
$('draft-pack').onclick = () => download(pack(draft(), 'Draft', { status: 'Draft' }), 'JobCraft_Draft.zip');

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
recordForm.elements.date.max = today();
recordForm.onsubmit = async event => {
  event.preventDefault();
  const target = draft();
  const owner = person();
  const revision = target.revision;
  const feedback = recordForm.querySelector('.feedback');
  const control = recordForm.querySelector('button');
  control.disabled = true;
  try {
    if (target.sample) throw new Error('Sample submissions cannot be recorded.');
    if (!appForm.reportValidity()) throw new Error('Complete the application details first.');
    if (!target.approved || !target.handedOff) throw new Error('Approve and open the employer page before recording the submission.');
    if (!target.docs.cv.pdf || !target.docs.letter.pdf || (target.details.type === 'specific' && !target.jd)) {
      throw new Error('Add the CV, cover letter and, for a specific position, the job description PDF.');
    }
    const { date, proof, comments } = data(recordForm);
    if (date > today()) throw new Error('The application date cannot be in the future.');
    const { company, country, type, title, location, url } = target.details;
    const path = applicationPath(company, country, type, date);
    const evidence = await readPdf(proof);
    if (target !== draft() || revision !== target.revision || person() !== owner) throw new Error('Materials changed. Review the current draft and try again.');
    const row = {
      id: [country, type, company.trim().toLowerCase(), title.trim().toLowerCase(), date, safeLink(url)].join('|'),
      Category: profile().category, Company: company, Location: location, Description: title, Link: safeLink(url),
      Status: 'Confirmation attached', 'Applied on': date, Comments: comments
    };
    const archive = pack(target, path, { status: row.Status, appliedOn: date, comments, confirmation: 'Applicant-supplied employer PDF' }, evidence);
    const previous = owner.records;
    owner.records = [row, ...previous.filter(record => record.id !== row.id)];
    try { save(); } catch (error) { owner.records = previous; throw error; }
    download(archive, `${path.split('/').pop()}.zip`);
    feedback.textContent = `Confirmation recorded. Download started for ${path}.`;
  } catch (error) { feedback.textContent = error.message; }
  finally { control.disabled = false; }
};

function renderTracker() {
  const owner = person();
  const target = $('tracker-list');
  target.replaceChildren();
  if (!owner.records.length) { target.append(make('p', 'Recorded applications will appear here.', 'empty')); return; }
  const table = make('table');
  const head = table.createTHead().insertRow();
  head.append(...headers.map(header => Object.assign(make('th', header), { scope: 'col' })));
  const body = table.createTBody();
  for (const record of owner.records) {
    const tr = body.insertRow();
    for (const header of headers) {
      const cell = tr.insertCell();
      const value = record[header];
      if (header === 'Link' && safeLink(value)) cell.append(external('Employer page ↗', value));
      else if (header === 'Status' || header === 'Comments') {
        const control = header === 'Status' ? make('select') : make('input');
        if (header === 'Status') control.append(...['Confirmation attached', 'Interview', 'Offer', 'Rejected', 'Withdrawn'].map(status => option(status, status)));
        else control.maxLength = 2000;
        control.value = value || '';
        control.setAttribute('aria-label', `${header} for ${record.Company}, ${record.Description}`);
        control.onchange = () => {
          record[header] = control.value;
          try { save(); }
          catch (error) { control.value = record[header] = value; alert(error.message); }
        };
        cell.append(control);
      } else cell.textContent = value || '';
    }
  }
  target.append(table);
}
$('export-tracker').onclick = () => download(workbook(person().records), 'JobCraft_Applications.xlsx');

function switchContext() {
  try { save(); } catch (error) { alert(error.message); }
  $('tier-filter').value = 'shortlist';
  hideImport();
  controls();
  renderJobs();
  renderDraft();
  renderCompanies();
  renderTracker();
}
$('person-select').onchange = () => {
  state.activePerson = $('person-select').value;
  state.activeProfile = person().profiles[0].id;
  switchContext();
};
$('profile-select').onchange = () => {
  state.activeProfile = $('profile-select').value;
  switchContext();
};
$('person-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = data(form).name.trim();
  if (!name) return;
  const entry = newPerson(name);
  state.people.push(entry);
  state.activePerson = entry.id;
  state.activeProfile = entry.profiles[0].id;
  form.reset();
  switchContext();
};
$('profile-form').onsubmit = event => {
  event.preventDefault();
  const entry = newSearch(data(event.currentTarget).preset);
  person().profiles.push(entry);
  state.activeProfile = entry.id;
  switchContext();
  $('settings-form').elements.name.focus();
};
$('settings-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const selected = profile();
  const changes = data(form);
  if (['queries', 'focus', 'country', 'location', 'boards'].some(key => selected[key] !== changes[key])) searches.delete(selected.id);
  Object.assign(selected, changes);
  try { save(); form.querySelector('.feedback').textContent = 'Search profile saved.'; }
  catch (error) { form.querySelector('.feedback').textContent = error.message; }
  controls();
  renderJobs();
};

controls();
renderDraft();
renderJobs();
route();
if (local) api('status').then(result => {
  capabilities = result;
  controls();
  aiControls();
  $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'Cover letter'));
  if (Number(profile().refresh)) liveSearch();
}).catch(error => { $('result-status').textContent = error.message; });
