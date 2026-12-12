import { list, matchedTerms, safeLink } from './core.js';
import { employerBoards } from './employer-boards.js';

export const inline = (value, limit = 18000) => String(value ?? '').slice(0, limit);
export function adText(html) {
  return inline(html, 60000)
    .replace(/&(?:lt|gt|quot|apos|nbsp|amp);|&#\d+;|&#x[\da-f]+;/gi, entity => {
      const named = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ', '&amp;': '&' };
      if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
      const hex = entity[2]?.toLowerCase() === 'x';
      const code = parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10);
      return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/<\/(?:p|li|h[1-6]|div)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n\n').trim().slice(0, 18000);
}

export async function providerJson(url, options = {}, timeout = 12000) {
  let response;
  try { response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(timeout) }); }
  catch { throw new Error('Provider could not be reached.'); }
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}.`);
  return response.json();
}

const officeCountries = {
  de: /\b(germany|deutschland)\b/i, at: /\b(austria|österreich)\b/i, ch: /\b(switzerland|schweiz|suisse)\b/i,
  gb: /\b(united kingdom|england|scotland|wales|northern ireland|uk)\b/i, nl: /\b(netherlands|nederland)\b/i,
  ie: /\b(?<!Northern )ireland\b/i, us: /\b(united states|usa)\b/i, ca: /\bcanada\b/i, au: /\baustralia\b/i,
  fr: /\bfrance\b/i, be: /\b(belgium|belgique|belgië)\b/i,
  other: /\b(norway|sweden|finland|denmark|spain|italy|poland|india|japan|brazil|singapore)\b/i
};
const date = value => /^\d{4}-\d{2}-\d{2}/.test(String(value)) && Number.isFinite(Date.parse(value)) ? String(value).slice(0, 10) : '';
const listedAt = job => job.posted || job.updated || '';
const validBoard = x => /^[\w-]{1,60}$/.test(x);
const countryOf = value => Object.keys(officeCountries).filter(code => officeCountries[code].test(value));

// Adapted from Stellenpilot's sources/arbeitnow.py (MIT).
async function arbeitnow(inLocation, relevant) {
  const out = [];
  const seen = new Set();
  for (let page = 1; page <= 4; page++) {
    let payload;
    try { payload = await providerJson(`https://www.arbeitnow.com/api/job-board-api?page=${page}`); }
    catch (error) {
      if (page === 1) throw error;
      break;
    }
    for (const job of payload.data || []) {
      if (!job.slug || !job.title || seen.has(job.slug)) continue;
      seen.add(job.slug);
      const location = inline(job.location, 140);
      const country = countryOf(location);
      if (country.length && !country.includes('de') || !inLocation(location)) continue;
      const listing = {
        title: inline(job.title, 200), company: inline(job.company_name, 160), location, url: safeLink(job.url),
        description: adText(job.description), contract: (job.job_types || []).join(' '), source: 'Arbeitnow',
        detail: job.description ? 'full' : 'excerpt',
        posted: Number.isFinite(job.created_at) && job.created_at > 0 && job.created_at < 1e11 ?
          new Date(job.created_at * 1000).toISOString().slice(0, 10) : ''
      };
      if (relevant(listing)) out.push(listing);
    }
    if (!payload.data?.length || !payload.links?.next) break;
  }
  return out;
}

async function employerJobs(board, country, inLocation, relevant) {
  const ashby = board.type === 'ashby';
  const endpoint = ashby ? `https://api.ashbyhq.com/posting-api/job-board/${board.token}` :
    `https://api.lever.co/v0/postings/${board.token}?mode=json`;
  const data = await providerJson(endpoint);
  return (ashby ? data.jobs || [] : Array.isArray(data) ? data : []).flatMap(job => {
    if (job.isListed === false) return [];
    const location = inline(job.location || job.categories?.location, 140);
    const countries = countryOf(`${location} ${job.address?.postalAddress?.addressCountry || ''}`);
    const explicit = String(job.address?.postalAddress?.addressCountry || '').toLowerCase();
    if ((explicit.length === 2 && explicit !== country) || (countries.length && !countries.includes(country)) || !inLocation(location)) return [];
    const description = inline(job.descriptionPlain || (ashby ? adText(job.descriptionHtml) :
      [adText(job.description), ...(job.lists || []).map(section => adText(section.content)), adText(job.additional)].filter(Boolean).join('\n')));
    const listing = {
      title: inline(job.title || job.text, 200), company: board.name, location,
      url: safeLink(job.jobUrl || job.hostedUrl), applyUrl: safeLink(job.applyUrl), description,
      detail: description ? 'full' : 'excerpt', contract: inline(job.employmentType || job.categories?.commitment, 100),
      posted: date(job.publishedAt), source: ashby ? 'Ashby' : 'Lever'
    };
    return relevant(listing) ? [listing] : [];
  });
}

function smartKeywords(input) {
  if (input.category?.toLowerCase() === 'crash') return ['Crash', 'Berechnungsingenieur', 'FEM', 'Simulation', 'Structural Analysis'];
  if (input.category?.toLowerCase() === 'cad') return ['CAD', 'Konstruktion', 'Mechanical Design', 'Teilzeit', 'Freelance'];
  return list(input.queries).slice(0, 4);
}

export function publicTasks(input) {
  const country = inline(input.country, 2).toLowerCase();
  const terms = [...list(inline(input.focus, 1000)), ...list(inline(input.queries, 1000))];
  const locationFilter = inline(input.location, 120).trim().toLowerCase();
  const inLocation = value => !locationFilter || value.toLowerCase().includes(locationFilter);
  const relevant = job => matchedTerms(`${job.title}\n${job.description}`, terms).length > 0;
  const tasks = list(inline(input.boards, 400)).slice(0, 6).map(board => ({
    name: `Greenhouse · ${board}`, run: async () => {
      if (!validBoard(board)) throw new Error('Enter a Greenhouse board token.');
      const data = await providerJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
      return (data.jobs || []).flatMap(job => {
        const jobLocation = inline(job.location?.name, 140);
        const countryMatches = Object.keys(officeCountries).filter(code => officeCountries[code].test(jobLocation));
        if ((countryMatches.length && !countryMatches.includes(country)) || !inLocation(jobLocation)) return [];
        const listing = {
          title: inline(job.title, 200), company: inline(job.company_name || board, 160), location: jobLocation,
          url: safeLink(job.absolute_url), description: adText(job.content), contract: '', source: 'Greenhouse', detail: 'full',
          posted: date(job.first_published), updated: date(job.updated_at),
          locationUnconfirmed: !countryMatches.includes(country) || countryMatches.length > 1
        };
        return relevant(listing) ? [listing] : [];
      }).slice(0, 80);
    }
  }));
  for (const board of employerBoards[country] || []) {
    tasks.push({ name: `${board.type === 'ashby' ? 'Ashby' : 'Lever'} · ${board.name}`,
      run: () => employerJobs(board, country, inLocation, relevant) });
  }
  if (country === 'de') tasks.push({ name: 'Arbeitnow', run: () => arbeitnow(inLocation, relevant) });
  for (const board of list(input.smartBoards ?? 'ALTEN, BoschGroup').slice(0, 4)) {
    tasks.push({ name: `SmartRecruiters · ${board}`, run: async () => {
      if (!validBoard(board)) throw new Error('Enter a SmartRecruiters company token.');
      const base = `https://api.smartrecruiters.com/v1/companies/${board}/postings`;
      const batches = await Promise.allSettled(smartKeywords(input).map(q => providerJson(`${base}?${new URLSearchParams({ q, country, limit: '28' })}`)));
      const successful = batches.filter(result => result.status === 'fulfilled');
      if (!successful.length && batches.length) throw batches[0].reason;
      const found = new Map(successful.flatMap(result => result.value.content || []).filter(job =>
        /^[\w-]{1,60}$/.test(job.id) && inLocation(job.location?.fullLocation || job.location?.city || '')).map(job => [job.id, job]));
      const top = [...found.values()].sort((a, b) => {
        const score = job => matchedTerms(job.name, terms).length * 2 - (/internship|apprentice/i.test(job.experienceLevel?.id) ? 5 : 0);
        return score(b) - score(a) || date(b.releasedDate).localeCompare(date(a.releasedDate));
      }).slice(0, 12);
      return (await Promise.all(top.map(async job => {
        const full = await providerJson(`${base}/${job.id}`).catch(() => null);
        const sections = full?.jobAd?.sections || {};
        const description = ['jobDescription', 'qualifications', 'additionalInformation'].map(key =>
          adText(sections[key]?.text)).filter(Boolean).join('\n\n');
        return {
          title: inline(job.name, 200), company: inline(job.company?.name || board, 160),
          location: inline(job.location?.fullLocation || job.location?.city, 140),
          url: safeLink(full?.postingUrl || `https://jobs.smartrecruiters.com/${board}/${job.id}`),
          applyUrl: safeLink(full?.applyUrl), description: inline(description),
          contract: inline(job.typeOfEmployment?.label, 100), source: 'SmartRecruiters',
          detail: description ? 'full' : 'excerpt', posted: date(job.releasedDate), language: job.language?.code
        };
      }))).filter(relevant);
    } });
  }
  if (['de', 'at', 'ch'].includes(country)) {
    tasks.push({ name: 'Aiploya', run: async () => {
      const payload = await providerJson('https://backend.aiploya.com/functions/v1/aiploya-stellen-feed?format=json');
      return (payload.jobs || []).filter(job =>
        (String(job.country).toLowerCase() === country || officeCountries[country].test(String(job.country))) &&
        inLocation(inline(job.city, 140))).map(job => ({
        title: inline(job.title, 200), company: inline(job.company, 160), location: inline(job.city, 140),
        url: safeLink(job.url), description: adText(job.description_html), source: 'Aiploya', detail: 'full',
        contract: inline(job.employment_type, 100), posted: date(job.date), updated: date(job.updated)
      })).filter(relevant);
    } });
  }
  return tasks;
}

export async function runSources(tasks) {
  const results = await Promise.allSettled(tasks.map(task => task.run()));
  return {
    jobs: results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
      .sort((a, b) => listedAt(b).localeCompare(listedAt(a))),
    sources: results.map((result, index) => ({
      name: tasks[index].name,
      count: result.status === 'fulfilled' ? result.value.length : null,
      error: result.status === 'rejected' ? (result.reason instanceof SyntaxError ? 'Provider returned invalid data.' : String(result.reason.message || 'Provider failed.')) : ''
    }))
  };
}
