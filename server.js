const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

// Read a local .env file without adding a dependency. Existing shell variables win.
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && !match[1].startsWith('#') && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'bolo-asha.sqlite'));
const GEMINI_CHAT_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
function aiSettings() {
  const configuredKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || '';
  const key = configuredKey.trim().toLowerCase() === 'your-gemini-api-key' ? '' : configuredKey;
  const geminiKey = Boolean(process.env.AI_API_KEY || process.env.GEMINI_API_KEY || key.startsWith('AIza'));
  const model = process.env.AI_MODEL || process.env.GEMINI_MODEL || (geminiKey ? 'gemini-3.5-flash-lite' : process.env.OPENAI_MODEL || 'gpt-4o-mini');
  const url = process.env.AI_API_URL || process.env.GEMINI_API_URL || (geminiKey ? GEMINI_CHAT_URL : process.env.OPENAI_BASE_URL || GEMINI_CHAT_URL);
  return { key, model, url };
}
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS patients(id TEXT PRIMARY KEY, householdId TEXT, name TEXT, age TEXT, sex TEXT, village TEXT, language TEXT, registeredAt TEXT);
CREATE TABLE IF NOT EXISTS visits(id TEXT PRIMARY KEY, patientId TEXT, visitDate TEXT, purpose TEXT, language TEXT, original TEXT, translation TEXT, summary TEXT, warnings TEXT, followup TEXT, nextVisit TEXT, status TEXT, extracted TEXT, translationProvider TEXT, translationStatus TEXT);
CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY, patientId TEXT, updatedAt TEXT, payload TEXT);`);

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
};
const readBody = req => new Promise((resolve, reject) => {
  let text = '';
  req.on('data', chunk => { text += chunk; if (text.length > 1_000_000) reject(new Error('Request too large')); });
  req.on('end', () => { try { resolve(JSON.parse(text || '{}')); } catch { reject(new Error('Invalid JSON')); } });
});
const all = sql => db.prepare(sql).all();
const parse = text => { try { return JSON.parse(text || '{}'); } catch { return {}; } };
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);
const column = number => { let result = ''; for (let n = number + 1; n; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result; return result; };

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (~crc) >>> 0;
}
function zip(files) {
  const local = [], central = []; let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const filename = Buffer.from(name), data = Buffer.from(content), crc = crc32(data), header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(filename.length, 26);
    local.push(header, filename, data);
    const index = Buffer.alloc(46); index.writeUInt32LE(0x02014b50); index.writeUInt16LE(20, 4); index.writeUInt16LE(20, 6);
    index.writeUInt32LE(crc, 16); index.writeUInt32LE(data.length, 20); index.writeUInt32LE(data.length, 24);
    index.writeUInt16LE(filename.length, 28); index.writeUInt32LE(offset, 42); central.push(index, filename);
    offset += header.length + filename.length + data.length;
  }
  const directory = Buffer.concat(central), footer = Buffer.alloc(22);
  footer.writeUInt32LE(0x06054b50); footer.writeUInt16LE(Object.keys(files).length, 8); footer.writeUInt16LE(Object.keys(files).length, 10);
  footer.writeUInt32LE(directory.length, 12); footer.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, footer]);
}
function makeWorkbook(sheets) {
  const names = Object.keys(sheets), files = {};
  files['[Content_Types].xml'] = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  files['_rels/.rels'] = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  files['xl/_rels/workbook.xml.rels'] = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  files['xl/workbook.xml'] = `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((name, i) => `<sheet name="${esc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  files['xl/styles.xml'] = '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF126B60"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>';
  names.forEach((name, index) => {
    const data = sheets[name], headers = data[0] || [];
    const rowsXml = data.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, colIndex) => `<c r="${column(colIndex)}${rowIndex + 1}" t="inlineStr"${rowIndex === 0 ? ' s="1"' : ''}><is><t>${esc(value)}</t></is></c>`).join('')}</row>`).join('');
    const widths = headers.map((_, colIndex) => Math.min(48, Math.max(14, ...data.map(row => String(row[colIndex] ?? '').length + 2))));
    files[`xl/worksheets/sheet${index + 1}.xml`] = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rowsXml}</sheetData><autoFilter ref="A1:${column(Math.max(0, headers.length - 1))}${Math.max(1, data.length)}"/></worksheet>`;
  });
  return zip(files);
}
function exportSheets() {
  const patients = all('SELECT * FROM patients ORDER BY registeredAt DESC'), visits = all('SELECT * FROM visits ORDER BY visitDate DESC');
  const byId = Object.fromEntries(patients.map(patient => [patient.id, patient]));
  const patientRows = patients.map(patient => [patient.id, patient.name, patient.age, patient.village, patient.language, visits.find(visit => visit.patientId === patient.id)?.visitDate || '']);
  const visitRows = visits.map(visit => {
    const person = byId[visit.patientId] || {}, details = parse(visit.extracted);
    return [visit.patientId, person.name, details.ashaWorkerId, visit.visitDate, visit.language, details.pregnancyWeeks || details.pregnancyMonths || details.gestationalWeeks || '', details.lmp, details.edd, details.ancCount, details.mcpCard, details.ifaStatus, details.tdStatus, details.reportedSymptoms || details.symptoms, details.referral, visit.followup, visit.nextVisit, visit.translation];
  });
  const followRows = visits.filter(visit => visit.followup === 'Yes').map(visit => [visit.patientId, byId[visit.patientId]?.name, visit.visitDate, visit.summary, visit.nextVisit, visit.status]);
  return {
    'Patients': [['Patient ID', 'Name', 'Age', 'Village', 'Preferred language', 'Last visit'], ...patientRows],
    'Antenatal visits': [['Patient ID', 'Patient', 'ASHA worker ID', 'Visit date', 'Language', 'Pregnancy duration', 'LMP', 'EDD', 'ANC visits', 'MCP card', 'IFA', 'Td vaccination', 'Reported concerns', 'Referral / action', 'Follow-up', 'Next visit', 'English summary'], ...visitRows],
    'Follow-ups': [['Patient ID', 'Patient', 'Visit date', 'Reason / summary', 'Due date', 'Status'], ...followRows]
  };
}

async function translateAndExtract(body) {
  const settings = aiSettings();
  if (!settings.key) return { status: 503, error: 'AI key not set. Add AI_API_KEY or GEMINI_API_KEY to the .env file beside server.js, then restart the app.' };
  if (!body.consent) return { status: 403, error: 'Confirm patient consent before sending transcript to the translation service.' };
  if (!body.text?.trim() || !body.language) return { status: 400, error: 'Choose a language and provide a transcript.' };
  const prompt = `Translate this ${body.language} ASHA antenatal home-visit conversation into English. Extract only facts the patient stated or the worker explicitly recorded. Do not diagnose, infer dates, or invent missing data. Keep unknown fields empty. Return JSON only with keys english, summary, pregnancyStatus, pregnancyWeeks, pregnancyMonths, lmp, edd, ancCount, mcpCard, ifaStatus, tdStatus, reportedSymptoms, referral, followup, nextVisit. Use short plain-language values; followup is Yes or No only when explicit, otherwise blank. Conversation: ${body.text}`;
  const response = await fetch(settings.url, {
    method: 'POST', headers: { Authorization: `Bearer ${settings.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: settings.model, temperature: 0, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'You translate and structure a health visit record. You are not a medical decision maker.' }, { role: 'user', content: prompt }] })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || `Translation service returned ${response.status}`);
  return { status: 200, data: JSON.parse(result.choices?.[0]?.message?.content || '{}') };
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/health') return send(res, 200, { ok: true, storage: 'SQLite', translationReady: Boolean(aiSettings().key) });
    if (url.pathname === '/api/config') { const settings = aiSettings(); return send(res, 200, { translationReady: Boolean(settings.key), model: settings.model }); }
    if (url.pathname === '/api/patients' && req.method === 'GET') return send(res, 200, all('SELECT * FROM patients ORDER BY registeredAt DESC'));
    if (url.pathname === '/api/visits' && req.method === 'GET') return send(res, 200, all('SELECT * FROM visits ORDER BY visitDate DESC'));
    if (url.pathname === '/api/drafts' && req.method === 'GET') return send(res, 200, all('SELECT id,patientId,updatedAt,payload FROM drafts ORDER BY updatedAt DESC').map(draft => ({ ...draft, payload: parse(draft.payload) })));
    if (url.pathname === '/api/drafts' && req.method === 'POST') {
      const body = await readBody(req); if (!body.id || !body.patientId || !body.payload) return send(res, 400, { error: 'Draft ID, patient ID, and data are required.' });
      const updatedAt = new Date().toISOString();
      db.prepare('INSERT INTO drafts(id,patientId,updatedAt,payload) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET patientId=excluded.patientId,updatedAt=excluded.updatedAt,payload=excluded.payload').run(body.id, body.patientId, updatedAt, JSON.stringify(body.payload));
      return send(res, 200, { ok: true, updatedAt });
    }
    if (url.pathname === '/api/process' && req.method === 'POST') {
      const result = await translateAndExtract(await readBody(req));
      return send(res, result.status, result.data || { error: result.error });
    }
    if (url.pathname === '/api/save' && req.method === 'POST') {
      const body = await readBody(req), patient = body.patient, visit = body.visit, now = new Date().toISOString();
      if (!patient?.id || !patient.language || !visit?.original?.trim()) return send(res, 400, { error: 'Patient language and conversation text are required.' });
      db.exec('BEGIN');
      try {
        db.prepare('INSERT INTO patients VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,age=excluded.age,sex=excluded.sex,village=excluded.village,language=excluded.language').run(patient.id, patient.householdId || '', patient.name || 'Name not shared', patient.age || '', patient.sex || 'Female', patient.village || '', patient.language, patient.registeredAt || now);
        db.prepare('INSERT INTO visits VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(visit.id, patient.id, visit.visitDate || now, visit.purpose || 'Antenatal home visit', patient.language, visit.original, visit.translation || '', visit.summary || '', visit.warnings || '', visit.followup || '', visit.nextVisit || '', 'Confirmed', JSON.stringify(visit.extracted || {}), visit.translationProvider || 'Manual / browser', visit.translationStatus || 'Worker reviewed');
        db.prepare('DELETE FROM drafts WHERE patientId=?').run(patient.id); db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      return send(res, 200, { ok: true, patientId: patient.id, visitId: visit.id });
    }
    if (url.pathname === '/api/export.xlsx') {
      const workbook = makeWorkbook(exportSheets());
      res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="asha-antenatal-register.xlsx"', 'Content-Length': workbook.length, 'Cache-Control': 'no-store' });
      return res.end(workbook);
    }
    if (url.pathname === '/api/export.csv') {
      const rows = exportSheets()['Antenatal visits'];
      const csv = rows.map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
      return send(res, 200, '\uFEFF' + csv, 'text/csv; charset=utf-8');
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'API route not found.' });
    const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const filepath = path.resolve(ROOT, relative);
    if (!filepath.startsWith(ROOT + path.sep) && filepath !== path.join(ROOT, 'index.html')) return send(res, 403, 'Forbidden', 'text/plain');
    if (!fs.existsSync(filepath) || !fs.statSync(filepath).isFile()) return send(res, 404, 'Not found', 'text/plain');
    const type = path.extname(filepath) === '.html' ? 'text/html; charset=utf-8' : path.extname(filepath) === '.css' ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8';
    res.writeHead(200, { 'Content-Type': type }); fs.createReadStream(filepath).pipe(res);
  } catch (error) { console.error(error); send(res, 500, { error: error.message || 'Server error.' }); }
});

let port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
function listen() { server.listen(port, host, () => console.log(`Bolo Asha is ready at http://localhost:${port}`)); }
server.on('error', error => {
  if (error.code === 'EADDRINUSE' && host === '127.0.0.1') { console.warn(`Port ${port} is busy. Trying ${port + 1}.`); port++; return listen(); }
  console.error(`Could not start server on ${host}:${port}: ${error.message}`);
  process.exitCode = 1;
});
listen();
