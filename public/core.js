import { coverage, makeMatcher } from './auto-job-keywords.js';

export const tiers = ['Apply first', 'Worth reviewing', 'Stretch match', 'Archive'];
export const headers = ['Category', 'Company', 'Location', 'Description', 'Link', 'Status', 'Applied on', 'Comments'];

export const presets = {
  crash: {
    name: 'Crash / CAE · Full-time', category: 'Crash', country: 'de', location: '',
    contract: 'full', german: 'B2', language: 'de',
    queries: 'Berechnungsingenieur Crash, Crash Simulation LS-DYNA, CAE Crash, FEA Structural Analysis',
    focus: 'crash, ls-dyna, crashsimulation, crashberechnung, berechnungsingenieur, fahrzeugsicherheit, passive sicherheit, cae, fem, fea, strukturanalyse, structural analysis, structures analysis, finite element, occupant safety, nvh, festigkeit, ansys, ansa',
    core: 'crash, crashsimulation, crashberechnung, ls-dyna, fahrzeugsicherheit, passive sicherheit, occupant safety',
    skills: '', years: '', boards: 'isaraerospace', limit: 8
  },
  cad: {
    name: 'CAD · Freelance / Part-time', category: 'CAD', country: 'de', location: '',
    contract: 'flex', german: 'B2', language: 'de',
    queries: 'CAD Konstrukteur Teilzeit, CAD Konstrukteur freiberuflich, mechanical CAD freelance',
    focus: 'cad, konstrukteur, catia, solidworks, siemens nx, mechanical design, konstruktion',
    core: 'cad, konstrukteur, catia, solidworks, siemens nx', skills: '', years: '', boards: '', limit: 8
  }
};

const engineeringSkills = ['LS-DYNA', 'ANSA', 'Animator', 'HyperMesh', 'HyperWorks', 'Abaqus', 'ANSYS', 'Nastran',
  'PAM-CRASH', 'Altair Radioss', 'Oasys PRIMER', 'MIDAS', 'SCALE SDM', 'Python', 'MATLAB', 'Simulink', 'CATIA',
  'SolidWorks', 'Siemens NX', 'Creo', 'Inventor', 'AutoCAD', 'PTC Windchill', 'Teamcenter', 'GD&T', 'Euro NCAP',
  'FMVSS', 'CFD', 'NVH', 'FEA', 'FEM', 'Crash Simulation', 'Crashsimulation', 'Fahrzeugsicherheit',
  'Passive Sicherheit', 'Strukturmechanik', 'Structural Analysis', 'Mechanical Design'];

export function masterSkillCoverage(description, masterText, confirmed = '') {
  const mentioned = makeMatcher(description);
  const requested = [...new Set([...engineeringSkills, ...list(confirmed)])].filter(mentioned);
  return coverage(requested, `${masterText}\n${confirmed}`);
}

const fold = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[‐‑–—]/g, '-');
export const list = value => [...new Set(String(value ?? '').split(/[,\n]+/).map(x => x.trim()).filter(Boolean))];
const words = value => fold(value).match(/[\p{L}\p{N}]+/gu) || [];
const tokens = value => ` ${words(value).join(' ')} `;
const includes = (haystack, value) => tokens(value).length > 2 && haystack.includes(tokens(value));
export function matchedTerms(value, terms) {
  const text = tokens(value);
  return terms.filter(term => includes(text, term));
}

export function safeLink(value) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return '';
}

export function rank(job, profile) {
  const title = tokens(job.title);
  const jd = tokens(job.description);
  const focus = list(profile.focus);
  const core = list(profile.core);
  const titleHits = focus.filter(x => includes(title, x));
  const jdHits = focus.filter(x => includes(jd, x));
  const exact = core.filter(x => includes(title, x) || includes(jd, x));
  const cvEvidence = profile.masterText ? masterSkillCoverage(job.description, profile.masterText, profile.skills) : null;
  const evidenceLabel = profile.masterEvidenceLabel || 'CV';
  const skills = cvEvidence?.matched ?? list(profile.skills).filter(x => includes(jd, x));
  const reasons = [];
  let score = Math.min(42, titleHits.length * 22) + Math.min(29, jdHits.length * 8) + Math.min(20, exact.length * 10) + Math.min(20, skills.length * 7);
  reasons.push(titleHits.length ? `Title keywords: ${titleHits.join(', ')}` : 'No title keywords matched');
  reasons.push(jdHits.length ? `Description keywords: ${jdHits.join(', ')}` : 'No description keywords matched');
  if (skills.length) reasons.push(`${cvEvidence ? `Skills in the saved ${evidenceLabel} or profile` : 'Your skills mentioned in the description'}: ${skills.join(', ')}`);
  if (cvEvidence?.missing.length) reasons.push(`Listed skills without evidence in the saved ${evidenceLabel} or profile: ${cvEvidence.missing.slice(0, 8).join(', ')}`);
  if (!skills.length) reasons.push(profile.skills || cvEvidence ? 'No verified skills matched in the available text' : 'Load your master CV or add verified skills to assess your experience');
  const text = fold(`${job.title} ${job.contract || ''} ${job.description}`);
  const full = /\b(vollzeit|full[ -]time)\b/.test(text);
  const flex = /\b(teilzeit|part[ -]time|freelanc\w*|freiberuf\w*|selbststandig)\b/.test(text);
  const student = /\b(intern(ship)?|praktikum|werkstudent\w*|working student|apprentice\w*|ausbildung)\b/.test(fold(job.title));
  const lang = fold(job.description).match(/(?:deutsch(?:kenntnisse)?|german)[^.;\n]{0,40}\b(c[12])\b|\b(c[12])\b[^.;\n]{0,30}(?:deutsch|german)|(?:verhandlungssicher\w* deutsch|native (?:level )?german|flie[sz]+end\w* deutsch|fluent german|german fluency|deutsch.*muttersprach)/);
  const level = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(profile.german);
  const jobLevel = lang ? ((lang[1] || lang[2]) === 'c2' ? 5 : 4) : -1;
  const languageGap = lang && level >= 0 && level < jobLevel;
  const years = fold(job.description).match(/(?:at least |minimum(?: of)? |mindestens )?(\d{1,2})\s*\+?\s*(?:years?|jahr\w*)\s*(?:of\s+|an\s+)?(?:professional\s+|relevant\s+|einschlagig\w*\s+)?(?:experience|erfahrung|berufserfahrung)/);
  const experienceGap = years && String(profile.years ?? '').trim() !== '' && Number(profile.years) < Number(years[1]);
  const contractGap = student || (profile.contract === 'full' && flex && !full) || (profile.contract === 'flex' && full && !flex);
  const contractUnknown = profile.contract === 'flex' ? !flex : profile.contract === 'full' && !full;
  if (contractGap) reasons.push('The advertised employment type conflicts with this search');
  else if (contractUnknown) reasons.push('Preferred employment type is unconfirmed');
  if (languageGap) reasons.push(`Check the apparent German requirement: ${lang[0].trim()}`);
  if (experienceGap) reasons.push(`Description mentions ${years[1]} years of experience`);
  if (job.detail !== 'full') reasons.push('Only an excerpt is available. Review or paste the full description.');
  if (words(job.description).length < 20) reasons.push('The available description provides limited evidence');
  if (profile.location && !includes(tokens(job.location), profile.location)) reasons.push('Check location against this search');
  if (job.locationUnconfirmed) reasons.push('The selected country is unclear in the listing location');
  if (!titleHits.length && jdHits.length < 2) score = Math.min(score, 28);
  if (contractGap) score = Math.min(score, 24);
  else if (profile.contract === 'flex' && contractUnknown) score = Math.min(score, 48);
  if (languageGap || experienceGap) score = Math.min(score, 48);
  if (job.detail !== 'full' || words(job.description).length < 20 || !skills.length || contractUnknown ||
      (core.length && !exact.length) || job.locationUnconfirmed ||
      (profile.location && !includes(tokens(job.location), profile.location))) score = Math.min(score, 74);
  const tier = score >= 75 ? 0 : score >= 50 ? 1 : score >= 25 ? 2 : 3;
  return { ...job, score: Math.min(score, 100), tier, reasons, titleHits, jdHits };
}

export function shortlist(jobs, profile) {
  const unique = new Map();
  for (const job of jobs) {
    if (!job.title || !job.company || !safeLink(job.url)) continue;
    const key = tokens(`${job.company} | ${job.title} | ${job.location}`);
    const prior = unique.get(key);
    if (!prior || (job.detail === 'full' && prior.detail !== 'full') ||
        (job.detail === prior.detail && job.description.length > prior.description.length)) unique.set(key, job);
  }
  const ranked = [...unique.values()].map(job => rank(job, profile))
    .sort((a, b) => b.score - a.score || (b.posted || '').localeCompare(a.posted || '') || a.title.localeCompare(b.title));
  return { ranked, visible: ranked.filter(job => job.tier !== 3).slice(0, Math.max(1, Math.min(20, Number(profile.limit) || 8))) };
}

export function applicationPath(company, country, type, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Enter the actual application date.');
  const name = company.normalize('NFKC').trim().replace(/[^\p{L}\p{N}-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 100);
  if (!name) throw new Error('Enter a company name.');
  return ['Applications', ...(country === 'de' ? [] : ['Outside Germany']),
    type === 'unsolicited' ? 'Unsolicited' : 'Specific Positions',
    `${name}_${date.slice(8)}${date.slice(5, 7)}${date.slice(2, 4)}`].join('/');
}

export const latex = value => String(value ?? '').replace(/[\\{}$&#_%~^\u0000-\u0009\u000b-\u001f]/g, char => ({
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#',
  '_': '\\_', '%': '\\%', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}'
})[char] ?? ' ');

export function tailor(source, edits) {
  return source.replace(/JOBCRAFT_(SUMMARY|LETTER|COMPANY|ROLE|APPLICANT)/g,
    (marker, key) => edits[key.toLowerCase()] ? latex(edits[key.toLowerCase()]) : marker);
}

export function tailorDocument(source, kind, value, details) {
  const marker = kind === 'cv' ? 'JOBCRAFT_SUMMARY' : 'JOBCRAFT_LETTER';
  const edits = { company: details.company, applicant: details.applicant, role: details.title };
  if (kind === 'letter' && !source.includes(marker)) {
    const recipient = /(^%[^\r\n]*[-]{2,}\s*Recipient\s*[-]{2,}[^\r\n]*\r?\n)[\s\S]*?(?=^%[^\r\n]*[-]{2,}\s*Location and date\b)/m;
    const subject = /(^%[^\r\n]*[-]{2,}\s*Subject\s*[-]{2,}[^\r\n]*\r?\n)\s*\\textbf\{[^{}]*\}/m;
    const greeting = /^(?:Dear\s+[^\r\n]+|Sehr geehrte?\s+[^\r\n]+),\s*$/m;
    const justified = /^(\\begin\{justify\})[\s\S]*?^(\\end\{justify\})/m;
    if (recipient.test(source) && subject.test(source) && greeting.test(source) && justified.test(source)) {
      const english = details.language === 'en';
      const title = english ? `Subject: Application for ${edits.role}` : `Bewerbung als ${edits.role}`;
      let updated = source
        .replace(recipient, (_, header) => `${header}\\textbf{${latex(edits.company)}}\\par\n\n`)
        .replace(subject, (_, header) => `${header}\\textbf{${latex(title)}}`)
        .replace(greeting, english ? 'Dear Hiring Team,\n' : 'Sehr geehrte Damen und Herren,\n');
      if (value) updated = updated.replace(justified, (_, open, close) => `${open}\n${latex(value)}\n${close}`);
      return updated;
    }
  }
  if (!value) return tailor(source, edits);
  if (source.includes(marker)) return tailor(source, { ...edits, [kind === 'cv' ? 'summary' : 'letter']: value });
  if (kind === 'cv') {
    const begin = source.match(/\\makecvtitle\b|\\input\{[^{}]*1_Angaben\}|\\begin\{document\}/g)?.at(-1);
    if (!begin) throw new Error('Add JOBCRAFT_SUMMARY where the summary belongs in this CV.');
    const spot = source.indexOf(begin) + begin.length;
    return tailor(`${source.slice(0, spot)}\n\n${latex(value)}\\par\n${source.slice(spot)}`, edits);
  }
  const body = /(\\makelettertitle\b|\\opening\s*\{[^{}]*\})([\s\S]*?)(\\makeletterclosing\b|\\closing\s*\{)/;
  if (!body.test(source)) throw new Error('Replace the old letter body with JOBCRAFT_LETTER once so JobCraft can safely update it.');
  return tailor(source.replace(body, (_, open, contents, close) => `${open}\n\n${latex(value)}\n\n${close}`), edits);
}

export function documentName(kind, language, preferred) {
  const name = String(preferred || 'Applicant').normalize('NFKC').replace(/[^\p{L}\p{N}-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'Applicant';
  const stems = language === 'de' ? { cv: 'Lebenslauf', letter: 'Anschreiben', other: 'Weiteren-Unterlagen' } :
    { cv: 'CV', letter: 'Cover_Letter', other: 'Other_Documents' };
  return `${stems[kind]}_${name}.pdf`;
}

export function brief(job, profile) {
  const needles = [...list(profile.focus), ...list(profile.skills)];
  const lines = job.description.split(/\n+|(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
  return lines.filter(line => needles.some(x => includes(tokens(line), x))).slice(0, 4);
}
