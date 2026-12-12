import { applicationPath, brief, documentName, headers, latex, list, presets, safeLink, shortlist, tiers } from './core.js?v=0.0.3';
import { workbook, zip } from './export.js';
import { leads } from './research.js';
import { importWorkbook, unzip, fileSetting } from './import.js';
import { publicTasks, runSources } from './sources.js?v=0.0.3';
import { applyReview, plainLatex, portalLinks, portalSource, projectFiles, reviewPlan } from './changes.js';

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
const newSearch = preset => ({ id: crypto.randomUUID(), refresh: '0', smartBoards: 'ALTEN, BoschGroup',
  ...(presets[preset] || { ...presets.crash, name: 'Custom search', category: 'Other', contract: 'any', queries: '', focus: '', core: '', boards: '' }),
  imports: []
});
const newPerson = name => ({ id: crypto.randomUUID(), name, profiles: [newSearch('crash'), newSearch('cad')], records: [], evidence: [] });
const first = newPerson('Personal workspace');
let state = { people: [first], activePerson: first.id, activeProfile: first.profiles[0].id };
try {
  const stored = local ? JSON.parse(localStorage.getItem(storeKey)) : null;
  if (stored?.people?.length) state = stored;
  if (!local) Object.assign(first, JSON.parse(localStorage.getItem('jobcraft-public-applicant')) || {});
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
const sections = { discovery: 'Job Discovery', companies: 'Company Research', application: 'Application Studio', tracker: 'Application Tracker', profiles: 'Profiles' };
let capabilities = { local: false, jooble: [], ollama: false, gemini: false };
const searches = new Map();
const drafts = new Map();
const masters = new Map();
const supporting = new Map();
const supportingId = (ownerId, language) => `${ownerId}/supporting/${language}`;
const supportingFor = (ownerId, language) => supporting.get(supportingId(ownerId, language)) || [];
let resultLimit = 25;
const appForm = $('application-form');
const recordForm = $('record-form');
const current = () => searches.get(profile().id) || { jobs: [], message: '', sources: [] };
const appFields = () => data(appForm);
const themes = { dark: 'Light Theme', light: 'Dark Theme' };
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('theme').textContent = themes[theme];
  $('theme').setAttribute('aria-pressed', String(theme === 'light'));
  try { localStorage.setItem('jobcraft-color-theme', theme); } catch {}
}
try { setTheme(localStorage.getItem('jobcraft-color-theme') === 'light' ? 'light' : 'dark'); } catch { setTheme('dark'); }
$('theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

async function progress(label, estimate, work) {
  const host = $('operations');
  const row = make('div', '', 'operation');
  const elapsed = make('div');
  const bar = make('progress');
  bar.max = 100;
  bar.setAttribute('aria-label', label);
  elapsed.setAttribute('role', 'status');
  row.append(make('strong', label), bar, elapsed);
  host.append(row);
  host.hidden = false;
  const start = Date.now();
  function update() {
    const remaining = Math.ceil(estimate - (Date.now() - start) / 1000);
    if (remaining > 0) {
      bar.value = Math.max(2, 100 - 100 * remaining / estimate);
      elapsed.textContent = `Estimated time remaining: about ${remaining} s`;
    } else {
      bar.removeAttribute('value');
      elapsed.textContent = 'Taking longer than estimated. Waiting for completion…';
    }
  }
  update();
  const timer = setInterval(update, 1000);
  try { return await work(); }
  finally {
    clearInterval(timer);
    row.remove();
    host.hidden = !host.childElementCount;
  }
}

async function api(path, body) {
  const response = await fetch(`/api/${path}`, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : undefined);
  if (!response.ok) throw new Error((await response.json()).error || 'The local workspace request failed.');
  if (path === 'compile') return new Uint8Array(await response.arrayBuffer());
  if (path === 'master') return response.blob();
  return response.json();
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
  $('live-search').disabled = Boolean(current().pending);
  $('draft-ai').disabled = false;
  $('description-pdf').disabled = !capabilities.local;
  $('workspace-mode').textContent = capabilities.local ? 'Private local workspace' : 'Public preview';
  $('profile-storage').textContent = local ? 'Searches and tracking are separate for each person and saved in this browser.' :
    'Profiles and tracking in this preview last until you reload or close the tab.';
  $('public-note').hidden = capabilities.local;
  $('master-setup-note').hidden = !capabilities.local;
  const links = portalLinks(selected, countryNames[selected.country]);
  $('search-linkedin').href = links.linkedin;
  $('search-ba').href = links.ba;
  const keyword = list(selected.queries)[0] || selected.category;
  // Direct search templates from the user's JobFinder repository.
  $('search-ferchau').href = `https://touch.ferchau.com/de/de?${new URLSearchParams({ searchTerm: keyword })}`;
  $('search-akkodis').href = `https://karriere.akkodis.com/search?${new URLSearchParams({ query: keyword })}`;
  const identity = $('identity-form').elements;
  for (const key of ['name', 'fullName', 'preferred']) identity[key].value = person()[key] || '';
}

const masterEvidence = new WeakMap();
function suitabilityProfile() {
  const selected = profile();
  const alternate = selected.language === 'de' ? 'en' : 'de';
  const cv = masters.get(masterKey(person().id, selected.language, 'cv')) || masters.get(masterKey(person().id, alternate, 'cv'));
  const master = cv || masters.get(masterKey(person().id, selected.language, 'letter')) ||
    masters.get(masterKey(person().id, alternate, 'letter'));
  if (!master) return selected;
  if (!masterEvidence.has(master)) masterEvidence.set(master, factsFromCv(master, 50000));
  return { ...selected, masterText: masterEvidence.get(master), masterEvidenceLabel: cv ? 'CV' : 'cover letter' };
}
function renderJobs() {
  const result = current();
  const { ranked, visible } = shortlist([...result.jobs, ...profile().imports], suitabilityProfile());
  const filter = $('tier-filter').value;
  const filtered = filter === 'shortlist' ? visible : filter === 'all' ? ranked : ranked.filter(job => job.tier === Number(filter));
  const shown = filtered.slice(0, resultLimit);
  $('more-results').hidden = shown.length >= filtered.length;
  $('result-status').textContent = [
    result.message || (ranked.length ? '' : 'Search live listings or add a job description.'),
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
  $('live-search').disabled = Boolean(result.pending);
}
$('more-results').onclick = () => { resultLimit += 25; renderJobs(); };

const translations = new Map();
function germanAd(job) {
  if (job.language) return job.language === 'de';
  const corpus = `${job.title} ${job.description}`.toLowerCase();
  return /[äöüß]/.test(corpus) || (corpus.match(/\b(und|oder|mit|kenntnisse|erfahrung|für|ihre|deine|sowie)\b/g) || []).length >= 3;
}

function addTranslation(container, job) {
  if (!job.description || !germanAd(job)) return;
  const output = make('p', translations.get(job.description), 'description');
  const translate = button('Translate Into English', async () => {
    if (translations.has(job.description)) { output.textContent = translations.get(job.description); return; }
    translate.disabled = true;
    output.textContent = '';
    try {
      const text = await progress('Translating German Description', 45, async () => {
        if (typeof globalThis.Translator?.availability === 'function') {
          const options = { sourceLanguage: 'de', targetLanguage: 'en' };
          try {
            if (await Translator.availability(options) !== 'unavailable') {
              const translator = await Translator.create(options);
              try { return await translator.translate(job.description); }
              finally { translator.destroy(); }
            }
          } catch (error) {
            if (!capabilities.ollama) throw error;
          }
        }
        if (!capabilities.ollama) throw new Error('Open the private workspace or use browser translation on the source listing.');
        const parts = job.description.match(/[\s\S]{1,2500}(?:\s|$)|[\s\S]{1,2500}/g) || [];
        return (await Promise.all(parts.map(part => api('translate', { text: part })))).map(part => part.text).join('\n\n');
      });
      translations.set(job.description, text);
      output.textContent = text;
    } catch (error) { output.textContent = error.message; }
    finally { translate.disabled = false; }
  });
  container.append(translate, output);
}

function jobCard(job) {
  const card = make('article', '', 'card job');
  const heading = make('div', '', 'job-header');
  const role = make('div');
  role.append(make('p', `${job.company} · ${job.location}`, 'muted'), make('h3', job.title));
  const tier = make('span', tiers[job.tier], 'pill');
  tier.dataset.tier = job.tier;
  heading.append(role, tier);
  const match = make('div', '', 'meter');
  match.dataset.tier = job.tier;
  const label = make('div', '', 'meter-label');
  label.append(make('span', 'Match'), make('span', `${job.score}%`));
  const meter = make('progress');
  meter.max = 100;
  meter.value = job.score;
  meter.setAttribute('aria-label', `Match score for ${job.title}`);
  match.append(label, meter);
  const details = make('details');
  const reasons = make('ul');
  reasons.append(...job.reasons.map(reason => make('li', reason)));
  details.append(make('summary', 'Keyword And Description Matches'), reasons, make('p', job.description || 'No description supplied.', 'description'));
  addTranslation(details, job);
  const actions = make('div', '', 'actions');
  actions.append(button('Prepare application', () => openApplication(job)));
  actions.append(external('Source Listing ↗', job.url));
  if (job.source === 'Arbeitnow') actions.append(external('Arbeitnow ↗', 'https://www.arbeitnow.com/'));
  if (job.detail !== 'full') actions.append(button('Add full description', () => showImport(job)));
  const published = job.posted ? `Posted ${job.posted}` : job.updated ? `Updated ${job.updated} · Posting date unavailable` : 'Posting date unavailable';
  card.append(heading, make('p', `${job.source} · ${published} · ${job.detail === 'full' ? 'Full description' : 'Excerpt'}`, 'muted'), match, details, actions);
  return card;
}

async function liveSearch(selected = profile()) {
  const prior = searches.get(selected.id);
  if (prior?.pending) return;
  const next = { ...prior, pending: true, message: 'Searching configured sources…', sources: prior?.sources || [], jobs: prior?.jobs || [], time: Date.now() };
  searches.set(selected.id, next);
  if (profile().id === selected.id) renderJobs();
  try {
    const params = Object.fromEntries(['country', 'queries', 'focus', 'location', 'boards', 'smartBoards', 'category'].map(key => [key, selected[key]]));
    const result = await progress('Searching Live Job Portals', 15, () =>
      capabilities.local ? api('search', params) : runSources(publicTasks(params)));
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
setInterval(() => {
  const selected = profile();
  const minutes = Number(selected.refresh);
  if (minutes > 0 && Date.now() - (current().time || 0) >= minutes * 60_000) liveSearch(selected);
}, 60_000);
$('tier-filter').onchange = () => { resultLimit = 25; renderJobs(); };

function showImport(job) {
  const form = $('import-form');
  form.reset();
  form.querySelector('.feedback').textContent = '';
  if (job) for (const key of ['title', 'company', 'location', 'url', 'posted']) form.elements[key].value = job[key] || '';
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
  profile().imports = [...imports.filter(entry => entry.url !== job.url),
    { ...prior, ...job, posted: job.posted || prior?.posted || '', detail: 'full', source: portalSource(job.url) }];
  try { save(); } catch (error) { form.querySelector('.feedback').textContent = error.message; }
  $('tier-filter').value = String(shortlist([profile().imports.at(-1)], profile()).ranked[0]?.tier ?? 3);
  renderJobs();
  if (!form.querySelector('.feedback').textContent) hideImport();
};

function renderCompanies() {
  const selected = profile();
  const fromSearch = shortlist([...current().jobs, ...selected.imports], suitabilityProfile()).ranked
    .filter(job => job.tier < 3)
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
      location: job?.location || '', url: type === 'specific' ? job?.applyUrl || job?.url || '' : '',
      country: selected.country, type, language: selected.language, applicant: person().fullName || '', description: job?.description || ''
    },
    facts: '', changes: [], picked: new Set(), reviewMessage: '', docs: {
      cv: documentFromMaster(selected.language, 'cv'),
      letter: documentFromMaster(selected.language, 'letter')
    }, attachments: [], supporting: supportingFor(person().id, selected.language), jd: null, handedOff: false, approved: false,
    preferred: person().preferred || '', id: crypto.randomUUID(), stagedId: '', job, revision: 0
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
  maybeSuggest(draft());
}

function maybeSuggest(item) {
  if (item.details.description && item.details.company && item.details.title && (item.docs.cv.source || item.docs.letter.source) &&
      capabilities.ollama && !item.pendingReview && $('provider').value !== 'gemini') {
    $('provider').value = 'ollama';
    aiControls();
    $('draft-ai').click();
  }
}
function changeDraft(target = draft()) {
  target.approved = false;
  target.handedOff = false;
  target.stagedId = '';
  target.revision += 1;
  if (target === draft()) refreshApproval();
}
function refreshApproval() {
  const item = draft();
  const ready = item.docs.cv.pdf && item.docs.letter.pdf;
  $('approval').checked = item.approved;
  $('approval').disabled = !ready || !safeLink(item.details.url);
  $('handoff').disabled = $('approval').disabled || !item.approved;
  $('save-folder').hidden = !capabilities.archive;
  $('save-folder').disabled = !ready;
  $('handoff-status').textContent = item.handedOff ? 'Employer portal opened. Return here after submitting to record the application.' :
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
  $('facts').value = item.facts;
  $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'Cover letter'));
  renderMasterPreviews();
  if (!item.reviewed) refreshReview(item);
  else renderReview(item);
  $('batch-status').textContent = '';
  $('compile-selected').disabled = !capabilities.local;
  $('open-final').hidden = true;
  const listing = $('application-listing');
  listing.replaceChildren();
  if (item.job?.url) listing.append(external('Source Listing ↗', item.job.url));
  if (item.job) addTranslation(listing, item.job);
  $('cloud-consent').checked = false;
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
    selected.supporting.length ? `${selected.supporting.length} saved supporting PDF(s) will be included.` : '',
    selected.attachments.length ? `Supporting PDFs: ${selected.attachments.map(item => item.name).join(', ')}` : ''].filter(Boolean).join(' ');
}
appForm.addEventListener('input', () => {
  const item = draft();
  const updated = appFields();
  const previous = item.details;
  if (['company', 'title', 'location', 'description'].some(key => updated[key] !== previous[key])) {
    item.jd = null;
    renderAttachments();
  }
  if (['company', 'title', 'language', 'applicant'].some(key => updated[key] !== previous[key])) {
    if (updated.language !== previous.language) {
      item.docs.cv = documentFromMaster(updated.language, 'cv');
      item.docs.letter = documentFromMaster(updated.language, 'letter');
      item.supporting = supportingFor(person().id, updated.language);
      renderAttachments();
    } else {
      item.docs.cv.pdf = null;
      item.docs.letter.pdf = null;
    }
    $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'Cover letter'));
  }
  item.details = updated;
  changeDraft(item);
  if (updated.language !== previous.language) renderMasterPreviews();
  if (['company', 'title', 'description', 'language', 'applicant'].some(key => updated[key] !== previous[key])) {
    item.reviewed = false;
    clearTimeout(reviewTimer);
    reviewTimer = setTimeout(() => { if (draft() === item) refreshReview(item); }, 350);
  }
  renderBrief();
});
appForm.onsubmit = event => event.preventDefault();
$('facts').oninput = () => { draft().facts = $('facts').value; changeDraft(); };
let reviewTimer;
function aiControls() {
  const choice = $('provider');
  const previous = choice.value;
  choice.replaceChildren(option('Local Rules', 'manual'));
  if (capabilities.ollama) choice.append(option('Ollama (local)', 'ollama'));
  if (capabilities.gemini) choice.append(option('Gemini (cloud)', 'gemini'));
  if ([...choice.options].some(entry => entry.value === previous)) choice.value = previous;
  $('cloud-choice').hidden = choice.value !== 'gemini';
  $('draft-ai').disabled = Boolean(draft().pendingReview);
}
function factsFromCv(doc, limit = 4200) {
  const sections = [...projectFiles(doc)].filter(([name]) => /(?:erfahrung|experience|kenntnis|skills|studium|education|projec?t)/i.test(name) && name.endsWith('.tex'))
    .map(([, bytes]) => new TextDecoder().decode(bytes));
  return plainLatex((sections.length ? sections : [doc.source]).join('\n').replace(/(?<!\\)%[^\r\n]*/g, '')).slice(0, limit);
}
$('provider').onchange = () => { $('cloud-consent').checked = false; aiControls(); };

function renderMasterPreviews() {
  const owner = person();
  const target = draft();
  const language = target.details.language;
  $('master-previews').replaceChildren(...Object.entries(target.docs).map(([type, working]) => {
    const key = `${type}_${language}`;
    const title = masterLabels[key];
    const master = masters.get(masterKey(owner.id, language, type));
    const doc = master || working;
    const panel = make('article', '', 'card form');
    panel.append(make('h3', title));
    const url = masterLink(owner, key);
    if (url) panel.append(external('Open Overleaf Project ↗', url));
    if (doc.main && doc.source) {
      panel.append(make('p', master ? `Saved master · ${doc.files.size} source files` : 'LaTeX loaded for this application.', 'muted'));
      const preview = make('details');
      const entry = make('select');
      const files = projectFiles(doc);
      for (const name of files.keys()) if (name.endsWith('.tex')) entry.append(option(name, name));
      entry.value = doc.main;
      const code = make('pre', doc.source, 'source-preview');
      entry.onchange = () => { code.textContent = new TextDecoder().decode(files.get(entry.value)); };
      preview.append(make('summary', 'View LaTeX Source'), field('Source File', entry), code);
      panel.append(preview);
      if (capabilities.local) {
        const pdf = make('div');
        let pdfUrl;
        panel.append(button('Preview Master PDF', async () => {
          if (pdfUrl) URL.revokeObjectURL(pdfUrl);
          pdf.replaceChildren();
          try {
            const bytes = await compileFiles(doc.main, files);
            const previewUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            pdfUrl = previewUrl;
            const frame = Object.assign(make('iframe', '', 'pdf-preview'), { src: pdfUrl, title: `${title} PDF preview` });
            const link = Object.assign(make('a', 'Download Master PDF'), { href: pdfUrl, download: `Master_${docName(type, target)}` });
            pdf.append(link, frame);
            setTimeout(() => URL.revokeObjectURL(previewUrl), 300000);
          } catch (error) { pdf.append(make('p', error.message, 'feedback')); }
        }), pdf);
      }
    } else {
      panel.append(make('p', capabilities.local ? 'Import this source ZIP to see the master and review changes.' :
        'Open your private workspace to load your master.', 'muted'));
      if (capabilities.local) {
        const file = fileInput('.zip,.tex,application/zip');
        file.onchange = async () => {
          if (!file.files[0]) return;
          try {
            const item = await importMasterFor(owner, key, file.files[0]);
            if (draft() !== target) return;
            target.docs[type] = { files: new Map(item.files), main: item.main, source: item.source, pdf: null };
            changeDraft(target);
            refreshDocumentPanels();
            refreshReview(target);
            maybeSuggest(target);
          } catch (error) { panel.append(make('p', error.message, 'feedback')); }
        };
        panel.append(field('Import Source ZIP Or TeX File', file));
      } else panel.append(external('Open Private Workspace ↗', 'http://127.0.0.1:4173/'));
    }
    return panel;
  }));
}

function renderReview(target) {
  $('draft-status').textContent = target.reviewMessage;
  const groups = [['cv', 'CV Changes'], ['letter', 'Cover Letter Changes']];
  $('change-list').replaceChildren(...groups.map(([kind, heading]) => {
    const section = make('section', '', 'review-group');
    section.append(make('h3', heading));
    const entries = target.changes.filter(change => change.kind === kind);
    if (!entries.length) section.append(make('p', target.docs[kind].source ?
      'No safe automatic change was identified for this document. Try the assistant or review the source.' :
      'Import this document’s master above to see suggested changes.', 'muted'));
    for (const change of entries) {
      const card = make('div', '', 'card form review-card');
      const checkbox = Object.assign(make('input'), { type: 'checkbox', checked: target.picked.has(change.id) });
      checkbox.onchange = () => {
        if (checkbox.checked) target.picked.add(change.id);
        else target.picked.delete(change.id);
        target.docs[kind].pdf = null;
        const download = $('documents').children[kind === 'cv' ? 0 : 1]?.querySelector('[data-pdf-download]');
        if (download) download.disabled = true;
        changeDraft(target);
      };
      const label = make('label', '', 'checkbox');
      label.append(checkbox, make('strong', change.title));
      const proposed = Object.assign(make('textarea'), { value: change.after, rows: 3, maxLength: 2200 });
      proposed.oninput = () => {
        change.after = proposed.value;
        if (checkbox.checked) {
          target.docs[kind].pdf = null;
          const download = $('documents').children[kind === 'cv' ? 0 : 1]?.querySelector('[data-pdf-download]');
          if (download) download.disabled = true;
          changeDraft(target);
        }
      };
      const original = make('div', '', 'review-before');
      original.append(make('strong', 'Original'), make('p', change.before || 'New text at this location.'));
      card.append(label, make('p', change.reason, 'muted'), original, field('Proposed Text', proposed), make('p', change.file, 'muted'));
      section.append(card);
    }
    return section;
  }));
}

function refreshReview(target) {
  const plan = reviewPlan(target.docs, target.details, profile());
  let invalidated = false;
  for (const change of target.changes) if (target.picked.has(change.id)) {
    target.docs[change.kind].pdf = null;
    invalidated = true;
  }
  target.changes = plan.fixed;
  target.picked.clear();
  target.reviewed = true;
  if (invalidated) {
    $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'Cover Letter'));
    changeDraft(target);
  }
  target.reviewMessage = !target.details.title || !target.details.company ? 'Select a listing or enter its company and role to see suggestions.' :
    plan.fixed.length ? 'Review the original and proposed text. Only checked changes will be applied.' :
    'No suggestions yet. Load the relevant masters and add the job description.';
  renderReview(target);
  return plan;
}

$('draft-ai').onclick = async () => {
  const target = draft();
  if (target.pendingReview) return;
  const provider = $('provider').value;
  const cloudConsent = $('cloud-consent').checked;
  if (provider === 'gemini' && !cloudConsent) { $('draft-status').textContent = 'Approve sharing for these suggestions first.'; return; }
  const plan = refreshReview(target);
  if (provider === 'manual' || !plan.ai.length || !target.details.description.trim()) return;
  const revision = target.revision;
  const facts = [target.facts.trim(), factsFromCv(target.docs.cv)].filter(Boolean).join('\n').slice(0, 4500);
  target.pendingReview = true;
  aiControls();
  $('cloud-consent').checked = false;
  $('draft-status').textContent = 'Looking for further edits. The initial suggestions are ready to review.';
  try {
    const result = await progress('Suggesting Application Changes', 45, () => api('suggest', {
      provider, cloudConsent, facts, ...target.details, role: target.details.title,
      slots: plan.ai.map(({ title, before }) => ({ title, before }))
    }));
    if (target.revision !== revision || draft() !== target) return;
    const suggestions = new Map(target.changes.map(change => [change.id, change]));
    for (const proposal of result.proposals) {
      const slot = plan.ai[proposal.id];
      if (slot) suggestions.set(slot.id, { ...slot, after: proposal.after, reason: proposal.reason });
    }
    target.changes = [...suggestions.values()];
    target.reviewMessage = target.changes.length ?
      'Review the wording and check only the edits you want to apply.' : 'The assistant found no safe edits for these masters.';
    renderReview(target);
  } catch (error) {
    if (draft() === target && target.revision === revision) {
      target.reviewMessage = `${error.message} Any local suggestions are still available.`;
      renderReview(target);
    }
  } finally {
    target.pendingReview = false;
    if (draft() === target) {
      if (target.revision !== revision) $('draft-status').textContent = target.reviewMessage;
      aiControls();
    }
  }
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
const docName = (type, target) => documentName(type, target.details.language, target.preferred);

function documentEditor(type, title) {
  const target = draft();
  const doc = target.docs[type];
  const ownerId = person().id;
  const panel = make('details', '', 'card document-panel');
  panel.append(make('summary', title));
  const wrapper = make('div', '', 'form');
  const sourceFile = fileInput('.tex');
  const folder = fileInput('', true);
  folder.setAttribute('webkitdirectory', '');
  const pdfFile = fileInput('.pdf,application/pdf');
  const entry = make('select');
  const source = Object.assign(make('textarea'), { rows: 8, value: doc.source, spellcheck: false });
  const message = make('p', '', 'feedback');
  message.setAttribute('role', 'status');
  let entryRead = 0;
  const pdfButton = button('Download PDF', () => download(new Blob([doc.pdf], { type: 'application/pdf' }), docName(type, target)));
  pdfButton.dataset.pdfDownload = '';
  pdfButton.disabled = !doc.pdf;

  function invalidate() {
    doc.pdf = null;
    delete doc.compiledFiles;
    pdfButton.disabled = true;
    changeDraft(target);
    if (draft() === target) {
      renderMasterPreviews();
      refreshReview(target);
    }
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
      const loaded = new Map(await progress('Reading LaTeX Project', 4, () => Promise.all(files.map(async file => [
        directory ? file.webkitRelativePath.split('/').slice(1).join('/') : file.name, await getBytes(file)
      ]))));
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
    if (target.changes.some(change => change.kind === type && target.picked.has(change.id))) {
      message.textContent = 'Compile the checked changes or clear them before attaching a pre-made PDF.';
      return;
    }
    const revision = target.revision;
    try {
      const pdf = await progress('Reading Application PDF', 3, () => readPdf(pdfFile.files[0]));
      if (revision !== target.revision) { message.textContent = 'Materials changed. Select the current PDF again.'; return; }
      doc.pdf = pdf;
      delete doc.compiledFiles;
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
  }));
  if (type === 'letter') editActions.append(button('Use letter template', () => {
    if (doc.source && !confirm('Replace the cover-letter project with the included template?')) return;
    setProject(new Map([['main.tex', new Uint8Array()]]), 'main.tex', letterSeed(target.details.language));
  }));
  const masterActions = make('div', '', 'actions');
  const saveMaster = button('Save As Master', async () => {
    if (!doc.main || !doc.source.trim()) { message.textContent = 'Import or enter the master LaTeX first.'; return; }
    const key = masterKey(ownerId, target.details.language, type);
    if (masters.has(key) && !confirm('Replace the saved master for this language?')) return;
    const item = { files: projectFiles(doc), main: doc.main, source: doc.source };
    try {
      await fileSetting(key, item, true);
      masters.set(key, item);
      renderMasterPreviews();
      message.textContent = 'Master saved for this person and language.';
    } catch (error) { message.textContent = error.message; }
  });
  saveMaster.disabled = !capabilities.local;
  masterActions.append(saveMaster, button('Load Saved Master', () => {
    const master = masters.get(masterKey(ownerId, target.details.language, type));
    if (!master) { message.textContent = 'There is no saved master for this person and language.'; return; }
    if (doc.source && !confirm('Replace the current project with the saved session master?')) return;
    setProject(new Map(master.files), master.main, master.source);
    message.textContent = 'Master loaded as a working copy.';
  }));
  const actions = make('div', '', 'actions');
  actions.append(pdfButton, button('Download Project ZIP', () => {
    if (!doc.main || !doc.source.trim()) { message.textContent = 'Import or enter LaTeX first.'; return; }
    const files = doc.pdf && doc.compiledFiles ? doc.compiledFiles : projectFiles(doc);
    download(zip([...files]), `JobCraft_${type}_${target.details.language.toUpperCase()}.zip`);
  }));
  wrapper.append(field('Overleaf project folder', folder), field('Single .tex file', sourceFile),
    field('Main .tex file', entry), field('LaTeX source', source), masterActions, editActions, actions, field('Or attach a ready PDF', pdfFile), message);
  entryOptions();
  panel.append(wrapper);
  return panel;
}

function compileFiles(main, files) {
  return progress('Compiling PDF Locally', 20, () => api('compile', { main, files: [...files].map(([name, bytes]) => ({ name, data: binary64(bytes) })) }));
}

$('compile-selected').onclick = async () => {
  const target = draft();
  const revision = target.revision;
  const control = $('compile-selected');
  const status = $('batch-status');
  const selection = target.changes.filter(change => target.picked.has(change.id));
  control.disabled = true;
  try {
    status.textContent = 'Preparing application PDFs…';
    const updated = [];
    for (const [type, doc] of Object.entries(target.docs)) {
      const changes = selection.filter(change => change.kind === type);
      if (doc.pdf && !changes.length) continue;
      if (!doc.main || !doc.source) continue;
      if (changes.some(change => !change.after.trim())) throw new Error('Enter replacement text for each checked change.');
      const files = applyReview(doc, changes);
      if ([...files].some(([name, bytes]) => name.endsWith('.tex') && /JOBCRAFT_(SUMMARY|LETTER|COMPANY|ROLE|APPLICANT)/.test(new TextDecoder().decode(bytes)))) {
        throw new Error(`The ${type === 'cv' ? 'CV' : 'cover letter'} has an unfilled marker. Check the corresponding edit or update the source.`);
      }
      updated.push({ doc, files, pdf: await compileFiles(doc.main, files) });
      if (target !== draft() || target.revision !== revision) throw new Error('The application changed during compilation. Run it again.');
    }
    let jd = target.jd;
    if (!jd && target.details.description.trim()) jd = await compileDescription(target);
    if (target !== draft() || target.revision !== revision) throw new Error('The application changed during compilation. Run it again.');
    for (const result of updated) Object.assign(result.doc, { pdf: result.pdf, compiledFiles: result.files });
    target.jd = jd;
    changeDraft(target);
    $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'cover letter'));
    renderAttachments();
    const ready = Object.entries(target.docs).filter(([, doc]) => doc.pdf).map(([type]) => docName(type, target));
    status.textContent = ready.length ? `${ready.join(' and ')} ready. ${selection.length} checked changes applied.` :
      'Load a CV or cover-letter master to compile its PDF.';
    if (ready.length === 2 && capabilities.archive) {
      try {
        const { folder } = await saveDraftFolder(target);
        if (target === draft()) status.textContent += ` Draft folder: ${folder}`;
      } catch (error) {
        if (target === draft()) status.textContent += ` ${error.message}`;
      }
    }
  } catch (error) { if (draft() === target) status.textContent = error.message; }
  finally { control.disabled = !capabilities.local; }
};

function compileDescription(target) {
  const { title, company, location, description } = target.details;
  const source = genericTex([`\\section*{${latex(title || 'Job description')}}`, latex(`${company} · ${location}`), '', latex(description)]);
  return compileFiles('description.tex', new Map([['description.tex', utf8.encode(source)]]));
}

$('description-pdf').onclick = async () => {
  const target = draft();
  const { description } = target.details;
  if (!description.trim()) { renderAttachments('Enter the job description first.'); return; }
  const revision = target.revision;
  $('description-pdf').disabled = true;
  renderAttachments('Compiling the job description…');
  try {
    const pdf = await compileDescription(target);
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
    const pdf = await progress('Reading Job Description PDF', 3, () => readPdf(jdUpload.files[0]));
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
    const attachments = await progress('Reading Supporting PDFs', 4, () =>
      Promise.all(selection.map(async file => ({ name: file.name, bytes: await readPdf(file) }))));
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
  if (!target.approved || !address || !target.docs.cv.pdf || !target.docs.letter.pdf) return;
  const link = external('Open employer website', address);
  document.body.append(link);
  link.click();
  link.remove();
  target.handedOff = true;
  if (!recordForm.elements.date.value) recordForm.elements.date.value = today();
  refreshApproval();
};

function detailsFile(target, submission) {
  return JSON.stringify({
    ...target.details,
    category: profile().category, profile: profile().name, listingUrl: target.job?.url || target.details.url,
    posted: target.job?.posted || '', ...submission
  }, null, 2);
}
function packEntries(target, path, submission = {}, evidence) {
  const entries = [
    [`${path}/Application_Details.json`, detailsFile(target, submission)]
  ];
  for (const [type, doc] of Object.entries(target.docs)) {
    if (doc.pdf) entries.push([`${path}/${docName(type, target)}`, doc.pdf]);
  }
  const supportingName = docName('other', target);
  for (const [index, document] of target.supporting.entries()) {
    const name = index ? supportingName.replace(/\.pdf$/i, `_${index + 1}.pdf`) : supportingName;
    entries.push([`${path}/${name}`, document.bytes]);
  }
  if (target.jd) entries.push([`${path}/Stellenbeschreibung.pdf`, target.jd]);
  if (evidence) entries.push([`${path}/Submission_Confirmation.pdf`, evidence]);
  const used = new Set(entries.map(([name]) => name.toLowerCase()));
  for (const [index, file] of target.attachments.entries()) {
    const stem = file.name.replace(/\.pdf$/i, '').normalize('NFKC').replace(/[^\p{L}\p{N}_. -]/gu, '_')
      .replace(/^[. ]+|[. ]+$/g, '').slice(0, 100) || 'Attachment';
    const safeStem = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? `Attachment_${stem}` : stem;
    let name = `${path}/${index === 0 && !target.supporting.length ? supportingName : `${safeStem}.pdf`}`;
    let count = 2;
    while (used.has(name.toLowerCase())) name = `${path}/${safeStem}_${count++}.pdf`;
    used.add(name.toLowerCase());
    entries.push([name, file.bytes]);
  }
  return entries;
}
$('draft-pack').onclick = () => download(zip(packEntries(draft(), 'Draft', { status: 'Draft' })), 'JobCraft_Draft.zip');

async function saveOnDisk(destination, entries) {
  return progress('Saving Application Files', 4, () => api('archive', {
    ...destination, files: entries.map(([path, value]) => ({
      name: path.split('/').pop(), data: binary64(typeof value === 'string' ? utf8.encode(value) : value)
    }))
  }));
}
const archiveDestination = (target, date) => ({
  id: date ? target.id : target.stagedId, country: target.details.country, type: target.details.type, company: target.details.company, date
});
const openArchiveFolder = destination => progress('Opening Application Folder', 3, () => api('open-archive', destination));
async function saveDraftFolder(target) {
  target.stagedId ||= crypto.randomUUID();
  const destination = archiveDestination(target);
  const result = await saveOnDisk(destination, packEntries(target, 'Draft', { applicationId: destination.id, status: 'Draft' }));
  if (capabilities.windows) await openArchiveFolder(destination);
  return result;
}
$('save-folder').onclick = async () => {
  const target = draft();
  const control = $('save-folder');
  control.disabled = true;
  try {
    const result = await saveDraftFolder(target);
    if (target === draft()) $('handoff-status').textContent = `Draft files saved to ${result.folder}`;
  } catch (error) { if (target === draft()) $('handoff-status').textContent = error.message; }
  finally { control.disabled = false; }
};

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
recordForm.elements.date.max = today();
function trackerKey(row) {
  return [row.Company, row.Description, row['Applied on'], row.Link].map(value => String(value ?? '').trim().toLowerCase()).join('|');
}
recordForm.onsubmit = async event => {
  event.preventDefault();
  const target = draft();
  const owner = person();
  const revision = target.revision;
  const feedback = recordForm.querySelector('.feedback');
  const control = recordForm.querySelector('button');
  control.disabled = true;
  try {
    if (!appForm.reportValidity()) throw new Error('Complete the application details first.');
    if (!target.approved || !target.handedOff) throw new Error('Approve and open the employer page before recording the submission.');
    if (!target.docs.cv.pdf || !target.docs.letter.pdf || (target.details.type === 'specific' && !target.jd)) {
      throw new Error('Add the CV, cover letter and, for a specific position, the job description PDF.');
    }
    const { date, proof, comments, submitted } = data(recordForm);
    if (!submitted) throw new Error('Confirm that you submitted the application.');
    if (date > today()) throw new Error('The application date cannot be in the future.');
    const { company, country, type, title, location, url } = target.details;
    const path = applicationPath(company, country, type, date);
    const evidence = proof?.size ? await progress('Reading Confirmation PDF', 2, () => readPdf(proof)) : null;
    if (target !== draft() || revision !== target.revision || person() !== owner) throw new Error('Materials changed. Review the current draft and try again.');
    const row = {
      Category: profile().category, Company: company, Location: location, Description: title, Link: safeLink(url),
      Status: evidence ? 'Confirmation attached' : 'Applied (self-reported)', 'Applied on': date, Comments: comments
    };
    row.id = trackerKey(row);
    const files = packEntries(target, path, { applicationId: target.id, status: row.Status, appliedOn: date, comments,
      confirmation: evidence ? 'Applicant-supplied employer PDF' : 'Applicant reported submission' }, evidence);
    const previous = owner.records;
    owner.records = [row, ...previous.filter(record => trackerKey(record) !== row.id)];
    try { save(); } catch (error) { owner.records = previous; throw error; }
    const destination = archiveDestination(target, date);
    const downloadArchive = () => download(zip(files), `${path.split('/').pop()}.zip`);
    if (!capabilities.archive) {
      downloadArchive();
      feedback.textContent = `Application recorded. Download started for ${path}.`;
      return;
    }
    try {
      const { folder } = await saveOnDisk(destination, files);
      if (target === draft()) {
        feedback.textContent = `Application recorded. Files saved to ${folder}.`;
        $('open-final').hidden = !capabilities.windows;
        $('open-final').onclick = () => openArchiveFolder(destination).catch(error => { feedback.textContent = error.message; });
        if (capabilities.windows) await openArchiveFolder(destination);
      }
    } catch (error) {
      downloadArchive();
      feedback.textContent = `Application recorded. A ZIP was downloaded. ${error.message}`;
    }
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
        if (header === 'Status') control.append(...[...new Set([value || '', 'Applied (self-reported)', 'Confirmation attached', 'Interview', 'Offer', 'Rejected', 'Withdrawn'])].map(status => option(status, status)));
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
$('import-tracker').onclick = () => $('tracker-file').click();
$('tracker-file').onchange = async () => {
  const file = $('tracker-file').files[0];
  if (!file) return;
  const owner = person();
  const feedback = $('tracker-feedback');
  $('import-tracker').disabled = true;
  try {
    const records = await progress('Importing Application Tracker', 6, () => importWorkbook(file));
    const seen = new Set(owner.records.map(trackerKey));
    const added = records.flatMap(row => {
      const id = trackerKey(row);
      if (seen.has(id)) return [];
      seen.add(id);
      return [{ ...row, id }];
    });
    const previous = owner.records;
    owner.records = [...previous, ...added];
    try { save(); } catch (error) { owner.records = previous; throw error; }
    if (person() === owner) {
      renderTracker();
      feedback.textContent = `Imported ${added.length} records. Skipped ${records.length - added.length} duplicates.`;
    }
  } catch (error) { feedback.textContent = error.message; }
  finally { $('tracker-file').value = ''; $('import-tracker').disabled = false; }
};

const masterLabels = { cv_de: 'German CV', cv_en: 'English CV', letter_de: 'German Cover Letter', letter_en: 'English Cover Letter' };
const masterLink = (owner, key) => owner.masterLinks?.[key] || (owner.configured ? capabilities.applicant?.masters?.[key] : '');
function masterId(owner, key) {
  const [type, language] = key.split('_');
  return masterKey(owner.id, language, type);
}
function setMasterOnIdleDraft(owner, type, language, master) {
  for (const search of owner.profiles) {
    const item = drafts.get(search.id);
    if (!item || item.details.language !== language || item.docs[type].source || item.docs[type].pdf) continue;
    item.docs[type] = { files: new Map(master.files), main: master.main, source: master.source, pdf: null };
    item.reviewed = false;
  }
}
function refreshDocumentPanels() {
  $('documents').replaceChildren(documentEditor('cv', 'CV'), documentEditor('letter', 'Cover Letter'));
  renderMasterPreviews();
  renderAttachments();
}
async function importMasterFor(owner, key, file) {
  const files = await progress(`Importing ${masterLabels[key]}`, 6, async () =>
    file.name?.toLowerCase().endsWith('.tex') ? new Map([['main.tex', await getBytes(file)]]) : unzip(file, 16 * 1024 * 1024));
  if (files.size > 100) throw new Error('This LaTeX project contains more than 100 files.');
  const tex = [...files.keys()].filter(name => name.endsWith('.tex'));
  const main = tex.find(name => name === 'main.tex') || tex.find(name => /(?:^|\/)main\.tex$/.test(name)) ||
    tex.find(name => /\\documentclass\b/.test(new TextDecoder().decode(files.get(name)))) || tex[0];
  if (!main) throw new Error('This source upload has no LaTeX entry file.');
  const item = { files, main, source: new TextDecoder().decode(files.get(main)) };
  const id = masterId(owner, key);
  await fileSetting(id, item, true);
  const [type, language] = key.split('_');
  masters.set(id, item);
  setMasterOnIdleDraft(owner, type, language, item);
  return item;
}

async function loadPrivateFiles() {
  await progress('Loading Private Master Documents', 3, () => Promise.all(state.people.map(async owner => {
      await Promise.all(Object.keys(masterLabels).map(async key => {
        const id = masterId(owner, key);
        const item = await fileSetting(id);
        if (!item && owner.configured) {
          const localZip = await api('master', { key }).catch(() => null);
          if (localZip) await importMasterFor(owner, key, localZip);
        }
        if (!item) return;
        const [type, language] = key.split('_');
        masters.set(id, item);
        setMasterOnIdleDraft(owner, type, language, item);
      }));
      const legacy = await fileSetting(`${owner.id}/supporting`);
      for (const language of ['de', 'en']) {
        const key = supportingId(owner.id, language);
        const docs = await fileSetting(key) ?? (language === 'de' && legacy ? [{ name: 'Supporting.pdf', bytes: legacy }] : []);
        updateSupporting(owner, language, docs);
      }
  })));
}

function updateSupporting(owner, language, docs) {
  supporting.set(supportingId(owner.id, language), docs);
  for (const search of owner.profiles) {
    const item = drafts.get(search.id);
    if (item?.details.language === language) { item.supporting = docs; changeDraft(item); }
  }
}

function supportingPanel(owner, language, feedback) {
  const panel = make('div', '', 'card form');
  const key = supportingId(owner.id, language);
  const current = supportingFor(owner.id, language);
  const input = fileInput('.pdf,application/pdf', true);
  const title = language === 'de' ? 'German Supporting Documents' : 'English Supporting Documents';
  panel.append(make('h3', title), field(current.length ? 'Replace Supporting PDFs' : 'Upload Supporting PDFs', input));
  if (current.length) {
    const names = make('ul');
    names.append(...current.map(item => make('li', item.name)));
    panel.append(names, button('Clear This Language', async () => {
      try {
        await fileSetting(key, [], true);
        updateSupporting(owner, language, []);
        if (person() === owner) { renderMasterSettings(); renderAttachments(); }
      } catch (error) { feedback.textContent = error.message; }
    }));
  } else panel.append(make('p', 'These PDFs are optional and will be included automatically for this language.', 'muted'));
  input.onchange = async () => {
    const files = [...input.files];
    if (!files.length) return;
    try {
      if (files.length > 6 || files.reduce((total, file) => total + file.size, 0) > 24 * 1024 * 1024) {
        throw new Error('Select up to six PDFs with a total size of 24 MB per language.');
      }
      const docs = await progress(`Saving ${title}`, 4, () =>
        Promise.all(files.map(async file => ({ name: file.name, bytes: await readPdf(file) }))));
      await fileSetting(key, docs, true);
      updateSupporting(owner, language, docs);
      if (person() === owner) {
        renderMasterSettings();
        renderAttachments();
        feedback.textContent = `${title} saved.`;
      }
    } catch (error) { feedback.textContent = error.message; }
  };
  return panel;
}

function masterEditor(owner, key, saved, feedback) {
  const id = masterId(owner, key);
  const panel = make('details');
  const selector = make('select');
  const textarea = Object.assign(make('textarea'), { rows: 14, spellcheck: false, className: 'source-preview' });
  const edits = new Map();
  for (const name of saved.files.keys()) if (name.endsWith('.tex')) selector.append(option(name, name));
  selector.value = saved.main;
  const decoder = new TextDecoder();
  const refresh = () => { textarea.value = edits.get(selector.value) ?? decoder.decode(saved.files.get(selector.value)); };
  selector.onchange = refresh;
  textarea.oninput = () => edits.set(selector.value, textarea.value);
  refresh();
  panel.append(make('summary', 'Edit Saved LaTeX'), field('LaTeX File To Edit', selector), field('Saved Master Source', textarea),
    button('Save Master Edits', async () => {
      if (!edits.size) return;
      try {
        const latest = masters.get(id);
        const files = new Map(latest.files);
        for (const [name, content] of edits) {
          if (!content.trim()) throw new Error('The saved LaTeX file cannot be empty.');
          if (!files.has(name)) throw new Error('This master was replaced. Reopen its editor.');
          files.set(name, utf8.encode(content));
        }
        const item = { files, main: latest.main, source: decoder.decode(files.get(latest.main)) };
        await fileSetting(id, item, true);
        masters.set(id, item);
        saved = item;
        edits.clear();
        refresh();
        if (person() === owner) {
          refreshDocumentPanels();
          renderJobs();
          feedback.textContent = `${masterLabels[key]} saved for new applications.`;
        }
      } catch (error) { feedback.textContent = error.message; }
    }), button('Download Saved Source ZIP', () => {
      const latest = masters.get(id);
      download(zip([...projectFiles(latest)]), `JobCraft_Master_${key}.zip`);
    }));
  return panel;
}

function renderMasterSettings() {
  const owner = person();
  const feedback = $('master-feedback');
  if (!capabilities.local) {
    $('master-files').replaceChildren(external('Open Private Workspace For Master Documents ↗', 'http://127.0.0.1:4173/'));
    return;
  }
  const items = Object.entries(masterLabels).map(([key, label]) => {
    const id = masterId(owner, key);
    const master = masters.get(id);
    const panel = make('div', '', 'card form');
    const input = fileInput('.zip,.tex,application/zip');
    const choose = make('select');
    const url = Object.assign(make('input'), { type: 'url', value: masterLink(owner, key) || '' });
    if (master) {
      for (const name of master.files.keys()) if (name.endsWith('.tex')) choose.append(option(name, name));
      choose.value = master.main;
    }
    panel.append(make('h3', label));
    if (masterLink(owner, key)) panel.append(external('Open Overleaf Project ↗', masterLink(owner, key)));
    const linkSettings = make('details');
    linkSettings.append(make('summary', 'Change Overleaf Link'), field('Overleaf Project URL', url));
    panel.append(linkSettings);
    url.onchange = () => {
      try {
        const address = safeLink(url.value);
        if (!address || new URL(address).hostname !== 'www.overleaf.com') throw new Error('Enter an Overleaf project URL from www.overleaf.com.');
        (owner.masterLinks ||= {})[key] = address;
        save();
        renderMasterSettings();
        feedback.textContent = `${label} link saved.`;
      } catch (error) { feedback.textContent = error.message; }
    };
    panel.append(field(master ? 'Replace Source ZIP Or TeX File' : 'Import Source ZIP Or TeX File', input));
    if (master) panel.append(field('Main LaTeX File', choose), masterEditor(owner, key, master, feedback));
    else panel.append(make('p', 'Source file needed. Overleaf → File → Download as source (.zip).', 'muted'));
    choose.onchange = async () => {
      const replaced = { ...master, main: choose.value, source: new TextDecoder().decode(master.files.get(choose.value)) };
      try {
        await fileSetting(id, replaced, true);
        masters.set(id, replaced);
        if (person() === owner) feedback.textContent = `${label} entry file saved for new applications.`;
      } catch (error) { feedback.textContent = error.message; }
    };
    input.onchange = async () => {
      if (!input.files[0]) return;
      try {
        await importMasterFor(owner, key, input.files[0]);
        if (person() === owner) {
          refreshDocumentPanels();
          refreshReview(draft());
          renderMasterSettings();
          renderJobs();
          feedback.textContent = `${label} saved. JobCraft will load it for new applications.`;
        }
      } catch (error) { feedback.textContent = error.message; }
    };
    return panel;
  });
  $('master-files').replaceChildren(...items, ...['de', 'en'].map(language => supportingPanel(owner, language, feedback)));
}

$('identity-form').onsubmit = event => {
  event.preventDefault();
  const values = data(event.currentTarget);
  const owner = person();
  const previous = owner.fullName || '';
  Object.assign(owner, values);
  try {
    save();
    if (!local) localStorage.setItem('jobcraft-public-applicant', JSON.stringify(values));
    syncApplicant(owner, previous);
    controls();
    renderDraft();
    $('master-feedback').textContent = 'Applicant saved.';
  } catch (error) { $('master-feedback').textContent = error.message; }
};

function syncApplicant(owner, previous = '') {
  for (const search of owner.profiles) {
    const item = drafts.get(search.id);
    if (!item) continue;
    if (!item.details.applicant || item.details.applicant === previous) item.details.applicant = owner.fullName || '';
    item.preferred = owner.preferred || '';
    item.reviewed = false;
  }
}

function switchContext() {
  try { save(); } catch (error) { alert(error.message); }
  $('tier-filter').value = 'shortlist';
  resultLimit = 25;
  hideImport();
  controls();
  renderJobs();
  renderDraft();
  renderCompanies();
  renderTracker();
  renderMasterSettings();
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
  if (['queries', 'focus', 'country', 'location', 'boards', 'smartBoards'].some(key => selected[key] !== changes[key])) searches.delete(selected.id);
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
renderMasterSettings();
if (local) api('status').then(async result => {
  capabilities = result;
  const configured = result.applicant;
  if (configured?.preferred) {
    let owner = state.people.find(entry => entry.configured) || state.people.find(entry =>
      [entry.name, entry.preferred].some(name => name?.toLowerCase() === configured.preferred.toLowerCase()));
    if (!owner && state.people[0].name === 'Personal workspace') owner = state.people[0];
    if (!owner) {
      owner = newPerson(configured.preferred);
      state.people.unshift(owner);
      state.activePerson = owner.id;
      state.activeProfile = owner.profiles[0].id;
    }
    if (owner.name === 'Personal workspace') owner.name = configured.preferred;
    owner.configured = true;
    owner.preferred ||= configured.preferred;
    owner.fullName ||= configured.name;
    syncApplicant(owner);
    save();
  }
  for (const owner of state.people) for (const search of owner.profiles) search.smartBoards ??= 'ALTEN, BoschGroup';
  controls();
  aiControls();
  try { await loadPrivateFiles(); } catch (error) { $('master-feedback').textContent = error.message; }
  renderDraft();
  renderMasterSettings();
  renderJobs();
  if (location.hash === '#application') maybeSuggest(draft());
  if (Number(profile().refresh)) liveSearch();
}).catch(error => { $('result-status').textContent = error.message; });
