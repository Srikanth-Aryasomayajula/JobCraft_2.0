import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { applicationPath, documentName, presets, rank, safeLink, shortlist, tailor, tailorDocument } from '../public/core.js';
import { workbook, zip } from '../public/export.js';
import { samples } from './fixtures.mjs';

const crash = { ...presets.crash, skills: 'LS-DYNA, ANSA', years: '4' };

test('ranks the full description and caps conflicting, incomplete and unsupported matches', () => {
  const [target, , cad, senior] = samples;
  assert.equal(rank(target, crash).tier, 0);
  assert.match(rank(target, crash).reasons.join(' '), /LS-DYNA/);
  assert.equal(rank({ ...target, detail: 'excerpt' }, crash).tier, 1);
  assert.equal(rank(cad, crash).tier, 3);
  assert.equal(rank(cad, { ...presets.cad, skills: 'CATIA' }).tier, 0);
  assert.equal(rank(senior, crash).tier, 2);
  assert.match(rank(senior, crash).reasons.join(' '), /10 years/);
  assert.equal(rank(target, { ...crash, skills: '' }).tier, 1);
});

test('deduplicates equivalent listings, keeps the full JD and enforces the active shortlist size', () => {
  const job = samples[0];
  const results = shortlist([{ ...job, detail: 'excerpt', description: 'Excerpt' }, ...samples,
    { ...job, url: 'javascript:alert(1)' }], { ...crash, limit: 1 });
  assert.equal(results.ranked.length, samples.length);
  assert.equal(results.visible.length, 1);
  assert.equal(results.visible[0].detail, 'full');
  assert.equal(safeLink('https://user:password@hostname.test/path'), '');
});

test('uses the actual application date and the requested folder hierarchy', () => {
  const date = '2026-12-07';
  assert.equal(applicationPath('Example Automotive', 'de', 'specific', date), 'Applications/Specific Positions/Example_Automotive_071226');
  assert.equal(applicationPath('Example Automotive', 'de', 'unsolicited', date), 'Applications/Unsolicited/Example_Automotive_071226');
  assert.equal(applicationPath('Example Automotive', 'gb', 'specific', date), 'Applications/Outside Germany/Specific Positions/Example_Automotive_071226');
  assert.equal(applicationPath('../Example Automotive', 'gb', 'unsolicited', date), 'Applications/Outside Germany/Unsolicited/Example_Automotive_071226');
  assert.throws(() => applicationPath('Example', 'de', 'specific', '2026-02-31'));
});

test('preserves the master LaTeX and escapes tailored plain text', () => {
  assert.equal(tailor('\\section{CV}\nJOBCRAFT_SUMMARY', { summary: 'CAE & 10% _ #1' }), '\\section{CV}\nCAE \\& 10\\% \\_ \\#1');
  assert.equal(tailor('JOBCRAFT_LETTER', { letter: 'A\n\nB \\newcommand' }), 'A\n\nB \\textbackslash{}newcommand');
});

test('applies selected cover letter and CV changes without overwriting the surrounding LaTeX', () => {
  const letter = '\\opening{Guten Tag,}\nOld body.\n\\closing{Mit freundlichen Grüßen}';
  assert.equal(tailorDocument(letter, 'letter', '', {}), letter);
  assert.equal(tailorDocument(letter, 'letter', 'New & reviewed.', {}),
    '\\opening{Guten Tag,}\n\nNew \\& reviewed.\n\n\\closing{Mit freundlichen Grüßen}');
  assert.equal(tailorDocument('\\begin{document}\nExisting CV\\end{document}', 'cv', 'New CV summary', {}),
    '\\begin{document}\n\nNew CV summary\\par\n\nExisting CV\\end{document}');
  assert.throws(() => tailorDocument('Ambiguous old letter', 'letter', 'New text', {}), /JOBCRAFT_LETTER/);
});

test('uses the requested document filenames in both languages', () => {
  assert.deepEqual(['cv', 'letter', 'other'].map(kind => documentName(kind, 'de', 'Srikanth')),
    ['Lebenslauf_Srikanth.pdf', 'Anschreiben_Srikanth.pdf', 'Weiteren-Unterlagen_Srikanth.pdf']);
  assert.deepEqual(['cv', 'letter', 'other'].map(kind => documentName(kind, 'en', 'Srikanth')),
    ['CV_Srikanth.pdf', 'Cover_Letter_Srikanth.pdf', 'Other_Documents_Srikanth.pdf']);
});

test('updates the recipient, role, salutation and reviewed text in the application letter layout', () => {
  const original = '% ---------- Recipient ----------\n\\textbf{Old Employer}\\\\\nOld address\n' +
    '% ---------- Location and date ----------\nDate block\n% ---------- Subject ----------\n' +
    '\\textbf{Old title}\n\n\\vspace{0.5cm}\n\nDear Old Contact,\n\\vspace{0.2cm}\n' +
    '\\begin{justify}\nOld body.\n\\end{justify}\nWarm regards\n';
  const output = tailorDocument(original, 'letter', 'Reviewed body.', { company: 'New & Co', title: 'CAE Engineer', language: 'en' });
  assert.match(output, /New \\& Co/);
  assert.match(output, /Application for CAE Engineer/);
  assert.match(output, /Dear Hiring Team,/);
  assert.match(output, /Reviewed body/);
  assert.match(output, /Warm regards/);
  assert.doesNotMatch(output, /Old /);
});

function entries(buffer) {
  const result = {};
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const nameSize = buffer.readUInt16LE(offset + 26);
    const size = buffer.readUInt32LE(offset + 18);
    const name = buffer.toString('utf8', offset + 30, offset + 30 + nameSize);
    offset += 30 + nameSize;
    result[name] = buffer.toString('utf8', offset, offset + size);
    offset += size;
  }
  assert.equal(buffer.readUInt32LE(offset), 0x02014b50);
  return result;
}

test('produces UTF-8 ZIP entries and an Excel sheet with exactly eight literal-text columns', async () => {
  const archive = zip([['Applications/Unsolicited/Müller_071226/CV_DE.pdf', '%PDF-1.5']]);
  assert.equal(entries(Buffer.from(await archive.arrayBuffer()))['Applications/Unsolicited/Müller_071226/CV_DE.pdf'], '%PDF-1.5');
  const sheet = workbook([{ Category: 'Crash', Company: 'Müller & Co', Comments: '=1+2' }]);
  const files = entries(Buffer.from(await sheet.arrayBuffer()));
  const xml = files['xl/worksheets/sheet1.xml'];
  assert.match(xml, /ref="A1:H2"/);
  assert.match(xml, /Applied on/);
  assert.match(xml, /Müller &amp; Co/);
  assert.match(xml, /r="H2" t="inlineStr"><is><t xml:space="preserve">=1\+2</);
});

test('serves the local website, enforces local origin and compiles PDFs with Tectonic when enabled', async t => {
  const port = '4186';
  const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, JOBCRAFT_PORT: port }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => server.kill());
  const exit = once(server, 'exit').then(code => assert.fail(`Server exited before startup: ${code}`));
  await Promise.race([once(server.stdout, 'data'), exit]);
  const origin = `http://127.0.0.1:${port}`;
  const call = (path, body, requestOrigin = origin) => fetch(origin + path, {
    method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const page = await fetch(origin);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /JobCraft 2.0/);
  assert.equal((await fetch(origin + '/JobCraft_2.0/public/app.js')).status, 200);
  assert.equal((await fetch(origin + '/.env')).status, 404);
  assert.equal((await call('/api/compile', {}, 'https://other.invalid')).status, 403);
  assert.equal((await call('/api/compile', { main: '../outside.tex', files: [] })).status, 400);
  assert.equal((await call('/api/search', { country: 'zz' })).status, 400);
  assert.equal((await call('/api/draft', { provider: 'gemini', facts: 'Private' })).status, 400);
  if (process.env.JOBCRAFT_TEST_PDF !== '1') return;
  const source = '\\documentclass{article}\n\\begin{document}\nJobCraft PDF test. Straße, München.\\input{support/body.tex}\n\\end{document}';
  const output = await call('/api/compile', { main: 'main.tex', files: [
    { name: 'main.tex', data: Buffer.from(source).toString('base64') },
    { name: 'support/body.tex', data: Buffer.from(' Extra text.').toString('base64') }
  ] });
  if (!output.ok) assert.fail(await output.text());
  assert.equal(output.headers.get('content-type'), 'application/pdf');
  assert.equal(Buffer.from(await output.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
});
