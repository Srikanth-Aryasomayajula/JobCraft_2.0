import { headers, safeLink } from './core.js';

const decode = bytes => new TextDecoder().decode(bytes);

export async function unzip(file, limit = 32 * 1024 * 1024) {
  if (file.size > limit) throw new Error('This ZIP file is too large.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const u32 = offset => view.getUint32(offset, true);
  const u16 = offset => view.getUint16(offset, true);
  const floor = Math.max(0, bytes.length - 65557);
  let end = bytes.length - 22;
  while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  if (end < floor || u16(end + 4) || u16(end + 6) || u16(end + 10) > 1024) throw new Error('This ZIP format is unsupported.');
  const files = new Map();
  let offset = u32(end + 16);
  let total = 0;
  for (let i = 0; i < u16(end + 10); i++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) throw new Error('The ZIP directory is invalid.');
    const flags = u16(offset + 8);
    const method = u16(offset + 10);
    const packed = u32(offset + 20);
    const size = u32(offset + 24);
    const length = u16(offset + 28);
    const position = u32(offset + 42);
    const name = decode(bytes.subarray(offset + 46, offset + 46 + length));
    offset += 46 + length + u16(offset + 30) + u16(offset + 32);
    if (name.endsWith('/') || name.startsWith('__MACOSX/') || name.split('/').pop() === '.DS_Store') continue;
    if (!name || name.includes('\\') || name.includes(':') || name.split('/').some(part => !part || part === '.' || part === '..') || files.has(name)) {
      throw new Error('The ZIP contains an invalid file path.');
    }
    total += size;
    if (total > limit || flags & 1 || ![0, 8].includes(method) || position + 30 > end || u32(position) !== 0x04034b50) throw new Error('The ZIP entry is unsupported or too large.');
    const start = position + 30 + u16(position + 26) + u16(position + 28);
    if (start + packed > end) throw new Error('The ZIP entry falls outside the archive.');
    const payload = bytes.subarray(start, start + packed);
    if (method === 0) {
      if (payload.length !== size) throw new Error('The ZIP entry size is invalid.');
      files.set(name, payload);
      continue;
    }
    const reader = new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const result = new Uint8Array(size);
    let written = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (written + value.length > size) { await reader.cancel(); throw new Error('The ZIP entry exceeded its declared size.'); }
      result.set(value, written);
      written += value.length;
    }
    if (written !== size) throw new Error('The ZIP entry size is invalid.');
    files.set(name, result);
  }
  return files;
}

const nodes = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const texts = node => nodes(node, 't').map(text => text.textContent).join('');
function xml(files, path) {
  if (!files.has(path)) throw new Error('This workbook part is missing.');
  const document = new DOMParser().parseFromString(decode(files.get(path)), 'application/xml');
  if (nodes(document, 'parsererror').length) throw new Error('The workbook contains invalid XML.');
  return document;
}

const normalized = value => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
function excelDate(value, date1904) {
  if (/^\d+(?:\.\d+)?$/.test(value) && Number(value) < 100000) {
    const days = Math.floor(Number(value));
    const base = Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : days < 60 ? 31 : 30);
    return new Date(base + days * 86400000).toISOString().slice(0, 10);
  }
  const iso = value.match(/^\d{4}-\d{2}-\d{2}(?=$|T)/);
  if (iso) return iso[0];
  const german = value.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/);
  return german ? `${german[3]}-${german[2].padStart(2, '0')}-${german[1].padStart(2, '0')}` : value;
}

export async function importWorkbook(file) {
  const files = await unzip(file);
  const workbook = xml(files, 'xl/workbook.xml');
  const relations = xml(files, 'xl/_rels/workbook.xml.rels');
  const shared = files.has('xl/sharedStrings.xml') ? nodes(xml(files, 'xl/sharedStrings.xml'), 'si').map(texts) : [];
  const date1904 = ['1', 'true'].includes(nodes(workbook, 'workbookPr')[0]?.getAttribute('date1904'));
  for (const sheet of nodes(workbook, 'sheet')) {
    const id = [...sheet.attributes].find(attribute => attribute.localName === 'id')?.value;
    const target = nodes(relations, 'Relationship').find(entry => entry.getAttribute('Id') === id)?.getAttribute('Target');
    const path = target?.startsWith('/') ? target.slice(1) : `xl/${target}`;
    if (!files.has(path)) continue;
    const sheetXml = xml(files, path);
    const rows = nodes(sheetXml, 'row');
    const sheetParts = path.split('/');
    const relPath = [...sheetParts.slice(0, -1), '_rels', `${sheetParts.at(-1)}.rels`].join('/');
    const linkTargets = files.has(relPath) ? new Map(nodes(xml(files, relPath), 'Relationship')
      .filter(rel => rel.getAttribute('Type')?.endsWith('/hyperlink')).map(rel => [rel.getAttribute('Id'), safeLink(rel.getAttribute('Target'))])) : new Map();
    const links = new Map(nodes(sheetXml, 'hyperlink').map(link => [
      link.getAttribute('ref'), linkTargets.get([...link.attributes].find(attribute => attribute.localName === 'id')?.value)
    ]));
    let columns;
    const records = [];
    for (const row of rows) {
      const cells = new Map(nodes(row, 'c').map(cell => {
        const reference = cell.getAttribute('r');
        const col = reference?.match(/^[A-Z]+/)?.[0];
        const type = cell.getAttribute('t');
        const value = nodes(cell, 'v')[0]?.textContent || '';
        return [col, { value: type === 'inlineStr' ? texts(cell) : type === 's' ? shared[Number(value)] || '' : value, url: links.get(reference) }];
      }));
      if (!columns) {
        const keys = new Map([...cells].map(([col, cell]) => [normalized(cell.value), col]));
        if (headers.every(header => keys.has(normalized(header)))) columns = headers.map(header => keys.get(normalized(header)));
        continue;
      }
      const record = Object.fromEntries(headers.map((header, i) => {
        const cell = cells.get(columns[i]);
        return [header, String((header === 'Link' && cell?.url) || cell?.value || '').trim().slice(0, 5000)];
      }));
      if (!record.Company) continue;
      record['Applied on'] = excelDate(record['Applied on'], date1904);
      records.push(record);
      if (records.length > 5000) throw new Error('Import up to 5,000 application rows at a time.');
    }
    if (columns) return records;
  }
  throw new Error('No worksheet has all eight application tracker headers.');
}

export function privateStore() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('jobcraft-private-documents', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onerror = () => reject(new Error('Private browser storage is unavailable.'));
    request.onsuccess = () => resolve(request.result);
  });
}

export async function fileSetting(key, value, write = false) {
  const db = await privateStore();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('files', write ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('files');
      const request = write ? (value == null ? store.delete(key) : store.put(value, key)) : store.get(key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error('The private file could not be saved.'));
    });
  } finally { db.close(); }
}
