import { latex, list, matchedTerms, safeLink } from './core.js';

const decode = new TextDecoder();
const encode = new TextEncoder();
const labelOf = { cv: 'CV', letter: 'Cover Letter' };

export function projectFiles(doc) {
  const files = new Map(doc.files);
  if (doc.main && doc.source) files.set(doc.main, encode.encode(doc.source));
  return files;
}

export function plainLatex(source) {
  return source.replace(/\\(?:textbackslash|textasciitilde|textasciicircum)\{\}/g, ' ')
    .replace(/\\([&%_#$])/g, '$1').replace(/\\\\/g, ' ')
    .replace(/\\[a-zA-Z@]+\*?(?:\[[^\]\n]*\])?/g, ' ').replace(/[{}]/g, ' ')
    .replace(/\s+/gu, ' ').trim();
}

function slot(kind, file, source, start, end, key, title, format = 'plain') {
  const expected = source.slice(start, end);
  return { id: `${kind}:${key}`, kind, file, start, end, expected,
    title: `${labelOf[kind]} · ${title}`, before: expected.startsWith('JOBCRAFT_') ? '' : plainLatex(expected), format,
    anchor: start === end ? source.slice(Math.max(0, start - 80), start) : '' };
}

function span(kind, file, source, expression, key, title, format) {
  const match = source.match(expression);
  if (!match) return null;
  const [start, end] = match.indices[1];
  return slot(kind, file, source, start, end, key, title, format);
}

function fixed(slot, after, reason) {
  return slot && after && slot.before !== after ? { ...slot, after, reason } : null;
}

function reviewable(text) {
  return !/[{}%\\]/.test(text.replace(/\\[&_%#$]/g, '')) && plainLatex(text).length >= 35;
}

function cvPlan(doc, details, terms) {
  if (!doc.main || !doc.source) return { fixed: [], ai: [] };
  const files = projectFiles(doc);
  const source = doc.source;
  let summary = span('cv', doc.main, source, /(JOBCRAFT_SUMMARY)/d, 'summary', 'Professional Summary');
  if (!summary) {
    const anchors = [...source.matchAll(/^[ \t]*(?!%)(?:\\makecvtitle\b|\\input\{[^{}]*1_Angaben\}|\\begin\{document\})[^\r\n]*/gm)];
    const anchor = anchors.at(-1);
    if (anchor) {
      const offset = anchor.index + anchor[0].length;
      summary = slot('cv', doc.main, source, offset, offset, 'summary', 'Professional Summary', 'insert');
    }
  }
  const relevant = [];
  const facts = [];
  for (const [file, bytes] of files) {
    if (!file.endsWith('.tex') || /(?:^|\/)[^/]*(?:Angaben|contact|packages|commands|preamble)/i.test(file)) continue;
    const text = decode.decode(bytes);
    facts.push(plainLatex(text.replace(/(?<!\\)%[^\r\n]*/g, '')));
    const bullets = /^(?![ \t]*%)[ \t]*\\item[ \t]+([^\r\n]+?)(?=\r?$)/gmd;
    for (const match of text.matchAll(bullets)) {
      const [start, end] = match.indices[1];
      const excerpt = match[1];
      const hits = matchedTerms(excerpt, terms);
      if (hits.length && reviewable(excerpt) && excerpt.length < 500) {
        relevant.push({ ...slot('cv', file, text, start, end, `bullet:${file}:${start}`, 'Experience Bullet'), hits });
      }
    }
  }
  const termsInMaster = matchedTerms(facts.join(' '), terms).slice(0, 5);
  const summaryText = termsInMaster.length ? (details.language === 'en' ?
    `Relevant experience includes ${termsInMaster.join(', ')}.` : `Relevante Erfahrung mit ${termsInMaster.join(', ')}.`) : '';
  return {
    ai: [summary, ...relevant.sort((a, b) => b.hits.length - a.hits.length).slice(0, 3)].filter(Boolean),
    fixed: [fixed(summary, summaryText, 'Use keywords found in both the listing and the saved CV.')].filter(Boolean)
  };
}

function letterPlan(doc, details) {
  if (!doc.main || !doc.source) return { fixed: [], ai: [] };
  const source = doc.source;
  const english = details.language === 'en';
  const greeting = english ? 'Dear Hiring Team,' : 'Sehr geehrte Damen und Herren,';
  const subject = english ? `Application for ${details.title}` : `Bewerbung als ${details.title}`;
  const opening = english ? `I am applying for the ${details.title} position at ${details.company}.` :
    `Ich bewerbe mich bei ${details.company} für die Position ${details.title}.`;
  const locate = (expression, key, title, format) => span('letter', doc.main, source, expression, key, title, format);
  const edits = [
    fixed(locate(/(JOBCRAFT_COMPANY)/d, 'company', 'Recipient') ||
      locate(/^%[^\r\n]*[-]{2,}\s*Recipient\s*[-]{2,}[^\r\n]*\r?\n([\s\S]*?)(?=^%[^\r\n]*[-]{2,}\s*Location and date\b)/md,
        'company', 'Recipient', 'recipient'), details.company, 'Use the company from this application.'),
    fixed(locate(/(JOBCRAFT_ROLE)/d, 'subject', 'Subject') ||
      locate(/^%[^\r\n]*[-]{2,}\s*Subject\s*[-]{2,}[^\r\n]*\r?\n\s*\\textbf\{([^{}]*)\}/md,
        'subject', 'Subject'), source.includes('JOBCRAFT_ROLE') ? details.title : subject, 'Name the target position.'),
    fixed(locate(/(JOBCRAFT_APPLICANT)/d, 'applicant', 'Applicant Name', 'applicant'), details.applicant, 'Use your saved applicant name.'),
    fixed(locate(/^((?:Dear\s+|Sehr geehrte?\s+)[^\r\n]+,)\s*$/md, 'greeting', 'Salutation') ||
      locate(/\\opening\s*\{([^{}]*)\}/d, 'greeting', 'Salutation'), greeting, 'Use a general salutation when the contact is unknown.')
  ].filter(Boolean);
  const marker = locate(/(JOBCRAFT_LETTER)/d, 'body', 'Letter Body');
  const body = source.match(/\\begin\{justify\}[ \t]*\r?\n([\s\S]*?)^[ \t]*\\end\{justify\}/md) ||
    source.match(/(?:\\makelettertitle\b|\\opening\s*\{[^{}]*\})([\s\S]*?)(?:\\makeletterclosing\b|\\closing\s*\{)/d);
  const paragraphs = [];
  if (body && !marker) {
    const [start] = body.indices[1];
    for (const part of body[1].matchAll(/\S[\s\S]*?(?=\r?\n[ \t]*\r?\n|$)/g)) {
      const trimmed = part[0].trimEnd();
      const prefix = trimmed.match(/^\\noindent[ \t]+/)?.[0].length || 0;
      const content = trimmed.slice(prefix).replace(/\\\\\s*$/, '').trimEnd();
      if (!reviewable(content) || content.length > 2200) continue;
      const offset = start + part.index + prefix;
      paragraphs.push(slot('letter', doc.main, source, offset, offset + content.length,
        `paragraph:${offset}`, `Paragraph ${paragraphs.length + 1}`));
      if (paragraphs.length >= 5) break;
    }
  }
  const ai = marker ? [marker] : paragraphs;
  return {
    ai,
    fixed: [...edits, fixed(ai[0], opening, 'Open with this role and company.')].filter(Boolean)
  };
}

export function reviewPlan(documents, details, profile) {
  if (!details.title?.trim() || !details.company?.trim()) return { fixed: [], ai: [] };
  const terms = matchedTerms(details.description, [...new Set([...list(profile.focus), ...list(profile.skills)])]);
  const cv = cvPlan(documents.cv, details, terms);
  const letter = letterPlan(documents.letter, details);
  return { fixed: [...cv.fixed, ...letter.fixed], ai: [...cv.ai, ...letter.ai] };
}

export function applyReview(doc, changes) {
  const files = projectFiles(doc);
  for (const name of new Set(changes.map(change => change.file))) {
    if (!files.has(name)) throw new Error('The saved project changed. Generate fresh suggestions.');
    let source = decode.decode(files.get(name));
    const selected = changes.filter(change => change.file === name).sort((a, b) => b.start - a.start);
    let previous = source.length + 1;
    for (const change of selected) {
      if (change.end > previous || source.slice(change.start, change.end) !== change.expected ||
          change.anchor && source.slice(change.start - change.anchor.length, change.start) !== change.anchor) {
        throw new Error('The source no longer matches a selected change. Generate fresh suggestions.');
      }
      const escaped = latex(change.after);
      const replacement = change.format === 'insert' ? `\n\n${escaped}\\par\n` :
        change.format === 'recipient' ? `\\textbf{${escaped}}\\par\n\n` : escaped;
      source = source.slice(0, change.start) + replacement + source.slice(change.end);
      previous = change.start;
    }
    if (selected.some(change => change.format === 'applicant')) {
      const nameChange = selected.find(change => change.format === 'applicant');
      source = source.replaceAll('JOBCRAFT_APPLICANT', latex(nameChange.after));
    }
    files.set(name, encode.encode(source));
  }
  return files;
}

export function portalLinks(profile, countryName) {
  const primary = list(profile.queries)[0] || profile.category || '';
  const baParams = new URLSearchParams({ suchbereich: 'jobs', was: primary });
  if (profile.location && profile.country === 'de') baParams.set('wo', profile.location);
  if (profile.contract === 'full') baParams.set('arbeitszeit', 'vz');
  const linkedIn = new URLSearchParams({ keywords: primary, location: [profile.location, countryName].filter(Boolean).join(', ') });
  return { linkedin: `https://www.linkedin.com/jobs/search/?${linkedIn}`, ba: `https://www.arbeitsagentur.de/jobsuche/suche?${baParams}` };
}

export function portalSource(url) {
  const address = safeLink(url);
  const host = address ? new URL(address).hostname : '';
  if (/(^|\.)linkedin\.com$/.test(host)) return 'LinkedIn · Manually Imported';
  if (/(^|\.)arbeitsagentur\.de$/.test(host)) return 'Arbeitsagentur · Manually Imported';
  return 'Manual Import';
}

export function proposalGrounded(after, slot, applicantFacts, targetCompany) {
  const support = `${slot.before}\n${applicantFacts}`.toLowerCase();
  const company = targetCompany.trim().toLowerCase();
  const text = after.toLowerCase();
  if (company && text.includes(company) && !support.includes(company)) {
    if (/^cv\b/i.test(slot.title)) return false;
    for (const sentence of text.split(/[.!?;\n]+/)) {
      if (!sentence.includes(company)) continue;
      const before = sentence.slice(0, sentence.indexOf(company));
      if (/\b(?:work|worked|working|employed|employer|career|serve|served|arbeite|arbeitete|beschäftigt|angestellt|tätig)\b[^.!?;]{0,80}\b(?:at|for|by|bei|für|von)\s+$/i.test(before)) return false;
      if (/\b(?:i am (?:currently )?an? |ich bin (?:derzeit )?als )[^.!?;]{1,80}\b(?:at|bei)\s+$/i.test(before)) return false;
    }
  }
  const claims = value => [...value.matchAll(/\b\d+(?:[.,]\d+)?\s*(?:%|years?\b|jahr(?:e|en)?\b)/g)]
    .map(match => match[0].replace(/\s+/g, ''));
  const supportedClaims = new Set(claims(support));
  return claims(text).every(claim => supportedClaims.has(claim));
}
