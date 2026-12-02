const $ = selector => document.querySelector(selector);
const languages = { 'kn-IN': 'Kannada', 'hi-IN': 'Hindi', 'te-IN': 'Telugu', 'ta-IN': 'Tamil', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi', 'bn-IN': 'Bengali', 'en-IN': 'English' };
const ids = ['name', 'age', 'village', 'worker', 'visit-date', 'duration', 'duration-unit', 'lmp', 'edd', 'anc-count', 'mcp', 'ifa', 'td', 'concerns', 'action', 'followup', 'next-date'];
let patients = [], visits = [], drafts = [], current = null, selectedPatient = null, draftTimer = null, liveTimer = null, recognition = null, listening = false, translationReady = false, liveBusy = false, lastLiveText = '', speechBase = '', speechFinal = '';

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]); }
function localDateTime() { const date = new Date(); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
function dateLabel(value) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
function toast(message) { const element = $('#toast'); element.textContent = message; element.classList.add('show'); clearTimeout(element.timer); element.timer = setTimeout(() => element.classList.remove('show'), 3200); }
function setTab(name) {
  document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.toggle('hidden', panel.id !== `${name}-panel`));
  document.querySelectorAll('.nav-link').forEach(link => link.classList.toggle('active', link.dataset.tab === name));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => setTab(button.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach(button => button.addEventListener('click', () => setTab(button.dataset.goto)));

function fillPatientSelect() {
  const select = $('#patient-select'), previous = select.value;
  select.innerHTML = '<option value="">New patient conversation</option>' + patients.map(patient => `<option value="${escapeHtml(patient.id)}">${escapeHtml(patient.name || 'Name not shared')} · ${escapeHtml(patient.language || '')}</option>`).join('');
  if (patients.some(patient => patient.id === previous)) select.value = previous;
  $('#patient-count').textContent = String(patients.length);
}
function renderTables() {
  $('#patients-table').innerHTML = patients.map(patient => {
    const lastVisit = visits.find(visit => visit.patientId === patient.id);
    return `<tr><td><strong>${escapeHtml(patient.name || 'Name not shared')}</strong><small>${escapeHtml(patient.id)}</small></td><td>${escapeHtml(patient.language)}</td><td>${escapeHtml(patient.village || '—')}</td><td>${dateLabel(lastVisit?.visitDate)}</td><td><button class="table-action" data-visit="${escapeHtml(patient.id)}">Start visit</button></td></tr>`;
  }).join('') || '<tr><td colspan="5" class="empty">No patients yet. Start a conversation to add one.</td></tr>';
  $('#history-table').innerHTML = visits.map(visit => `<tr><td>${escapeHtml(patientName(visit.patientId))}</td><td>${dateLabel(visit.visitDate)}</td><td>${escapeHtml(visit.language)}</td><td>${escapeHtml(visit.summary || 'Visit recorded')}</td><td>${escapeHtml(visit.followup === 'Yes' ? `Yes · ${dateLabel(visit.nextVisit)}` : 'No')}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">No confirmed visits yet.</td></tr>';
  document.querySelectorAll('[data-visit]').forEach(button => button.addEventListener('click', () => startForPatient(button.dataset.visit)));
}
function patientName(id) { return patients.find(patient => patient.id === id)?.name || 'Name not shared'; }
async function refresh() {
  [patients, visits, drafts] = await Promise.all([api('/api/patients'), api('/api/visits'), api('/api/drafts')]);
  fillPatientSelect(); renderTables();
}
function setStatus(text, color = '') { $('#save-status').textContent = text; $('#save-status').className = color; }
function languageChanged() {
  const language = $('#language').value;
  $('#speech-language').textContent = languages[language] || 'Choose language';
  if (recognition) recognition.lang = language;
  if (current && !selectedPatient) current.language = languages[language];
  queueDraftSave();
}
$('#language').addEventListener('change', languageChanged);

function resetVisit() {
  clearTimeout(liveTimer); lastLiveText = ''; liveBusy = false;
  $('#live-mode').checked = false;
  ids.forEach(id => { const element = $('#' + id); if (element) element.value = ''; });
  $('#visit-date').value = localDateTime();
  $('#duration-unit').value = 'weeks'; $('#mcp').value = 'Not asked'; $('#ifa').value = 'Not discussed'; $('#followup').value = 'No';
  $('#transcript').value = ''; $('#english').value = ''; $('#summary').textContent = ''; $('#translation-state').textContent = 'Not processed';
  $('#consent').checked = false; $('#patient-select').value = '';
}
function createNewPatient() {
  selectedPatient = null;
  current = { id: `BA-${Date.now().toString().slice(-8)}`, householdId: '', sex: 'Female', language: languages[$('#language').value], registeredAt: new Date().toISOString() };
  resetVisit();
  current.language = languages[$('#language').value];
  $('#patient-select').value = '';
  queueDraftSave();
}
function startForPatient(id) {
  const patient = patients.find(item => item.id === id); if (!patient) return;
  selectedPatient = patient; current = { ...patient }; resetVisit();
  $('#patient-select').value = patient.id;
  $('#language').value = Object.keys(languages).find(code => languages[code] === patient.language) || 'en-IN';
  $('#name').value = patient.name === 'Name not shared' ? '' : patient.name;
  $('#age').value = patient.age || ''; $('#village').value = patient.village || '';
  const saved = drafts.find(draft => draft.patientId === patient.id);
  if (saved) restoreDraft(saved.payload);
  else queueDraftSave();
  setTab('visit'); languageChanged();
}
$('#new-patient').addEventListener('click', () => { createNewPatient(); toast('New conversation ready. Start with the language she speaks.'); });
$('#patient-select').addEventListener('change', () => {
  if ($('#patient-select').value) startForPatient($('#patient-select').value);
  else createNewPatient();
});

function collectDraft() {
  if (!current) return null;
  return { patient: current, language: $('#language').value, fields: Object.fromEntries(ids.map(id => [id, $('#' + id).value])), transcript: $('#transcript').value, english: $('#english').value, summary: $('#summary').textContent };
}
function restoreDraft(payload) {
  if (!payload) return;
  current = payload.patient || current;
  if (payload.language) $('#language').value = payload.language;
  for (const [id, value] of Object.entries(payload.fields || {})) if ($('#' + id)) $('#' + id).value = value;
  $('#transcript').value = payload.transcript || ''; $('#english').value = payload.english || ''; $('#summary').textContent = payload.summary || '';
  $('#translation-state').textContent = payload.english ? 'Draft restored' : 'Not processed';
  setStatus('Unfinished visit restored.', 'saved');
}
async function saveDraft() {
  const payload = collectDraft(); if (!payload) return;
  try {
    const result = await api('/api/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: `DRAFT-${current.id}`, patientId: current.id, payload }) });
    setStatus(`Draft saved locally at ${new Date(result.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`, 'saved');
    drafts = [{ id: `DRAFT-${current.id}`, patientId: current.id, payload }, ...drafts.filter(draft => draft.patientId !== current.id)];
  } catch { setStatus('Draft could not save. Check the app server.', 'error'); }
}
function queueDraftSave() { if (!current) return; setStatus('Saving draft…', 'saving'); clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 450); }
document.querySelectorAll('#visit-panel input,#visit-panel select,#visit-panel textarea').forEach(control => control.addEventListener('input', queueDraftSave));
document.querySelectorAll('#visit-panel select').forEach(control => control.addEventListener('change', queueDraftSave));
$('#transcript').addEventListener('input', () => { if ($('#transcript').value.trim()) $('#translation-state').textContent = 'Transcript ready'; queueLiveTranslation(); });

async function loadConfig() {
  try {
    const config = await api('/api/config');
    translationReady = config.translationReady;
    $('#service-copy').textContent = config.translationReady ? `AI translation is ready (${config.model}). Use the consent checkbox before sending patient text.` : 'AI key not set. Speech-to-text or typing and local saving work; translation can be entered manually.';
    $('#service-notice').classList.toggle('ready', config.translationReady);
  } catch { $('#service-copy').textContent = 'Local app status unavailable. Check that the server is running.'; }
}
async function processConversation() {
  const text = $('#transcript').value.trim();
  if (!text) return toast('Capture or type the patient’s words first.');
  if (!$('#consent').checked) return toast('Ask the patient for consent before sending text for translation.');
  const button = $('#translate'); button.disabled = true; button.textContent = 'Translating…';
  try {
    const result = await api('/api/process', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, language: languages[$('#language').value], consent: true }) });
    applyTranslation(result);
    queueDraftSave(); toast('Translation ready. Review every field before saving.');
  } catch (error) { toast(error.message); $('#translation-state').textContent = error.message.includes('key not set') ? 'AI key not set' : 'Could not translate'; }
  finally { button.disabled = false; button.innerHTML = 'Translate and prepare notes <span>→</span>'; }
}
$('#translate').addEventListener('click', processConversation);

function applyTranslation(result) {
  if (result.english) $('#english').value = result.english;
  if (result.summary) $('#summary').textContent = result.summary;
  const fieldMap = { 'lmp': 'lmp', 'edd': 'edd', 'anc-count': 'ancCount', 'mcp': 'mcpCard', 'ifa': 'ifaStatus', 'td': 'tdStatus', 'concerns': 'reportedSymptoms', 'action': 'referral', 'followup': 'followup', 'next-date': 'nextVisit' };
  for (const [inputId, key] of Object.entries(fieldMap)) if (result[key]) $('#' + inputId).value = result[key];
  if (result.pregnancyMonths) { $('#duration').value = result.pregnancyMonths; $('#duration-unit').value = 'months'; }
  else if (result.pregnancyWeeks) { $('#duration').value = result.pregnancyWeeks; $('#duration-unit').value = 'weeks'; }
  $('#translation-state').textContent = 'AI translation · review before saving';
}
function queueLiveTranslation() {
  if (!$('#live-mode').checked || !$('#consent').checked || !translationReady) return;
  const text = $('#transcript').value.trim();
  if (!text || text === lastLiveText) return;
  clearTimeout(liveTimer);
  $('#translation-state').textContent = 'Listening · translation follows a pause';
  liveTimer = setTimeout(runLiveTranslation, 1800);
}
async function runLiveTranslation() {
  if (liveBusy) { liveTimer = setTimeout(runLiveTranslation, 500); return; }
  const sentText = $('#transcript').value.trim();
  if (!sentText || sentText === lastLiveText || !$('#live-mode').checked || !$('#consent').checked) return;
  liveBusy = true;
  try {
    const result = await api('/api/process', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: sentText, language: languages[$('#language').value], consent: true }) });
    if ($('#transcript').value.trim() === sentText && $('#live-mode').checked && $('#consent').checked) {
      applyTranslation(result); lastLiveText = sentText; queueDraftSave();
    } else {
      liveTimer = setTimeout(runLiveTranslation, 350);
    }
  } catch (error) {
    $('#translation-state').textContent = 'Live translation paused';
    toast(error.message);
    $('#live-mode').checked = false;
  } finally { liveBusy = false; }
}
$('#live-mode').addEventListener('change', () => {
  if ($('#live-mode').checked && !$('#consent').checked) {
    $('#live-mode').checked = false;
    toast('Ask for consent and check the consent box before enabling live translation.');
    return;
  }
  if ($('#live-mode').checked && !translationReady) {
    $('#live-mode').checked = false;
    $('#translation-state').textContent = 'AI key not set';
    toast('Add a provider key in .env, then restart the app to translate live.');
    return;
  }
  lastLiveText = '';
  if ($('#live-mode').checked) queueLiveTranslation();
  else $('#translation-state').textContent = 'Live translation off';
});
$('#consent').addEventListener('change', () => {
  if (!$('#consent').checked) { $('#live-mode').checked = false; clearTimeout(liveTimer); }
  else if ($('#live-mode').checked) queueLiveTranslation();
});

function setupMicrophone() {
  const SpeechAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechAPI) {
    $('#mic-help').textContent = 'Speech recognition is unavailable here. Type the patient’s words; use fictional data for demos.';
    $('#recording-status').textContent = 'TEXT ENTRY'; return;
  }
  recognition = new SpeechAPI(); recognition.lang = $('#language').value; recognition.continuous = true; recognition.interimResults = true;
  $('#mic-help').textContent = 'Browser speech services may process audio externally. Confirm local policy before recording real visits.';
  recognition.onstart = () => { listening = true; speechBase = $('#transcript').value.trim(); speechFinal = ''; $('#mic').classList.add('listening'); $('#mic-label').textContent = 'Listening… tap to stop'; $('#recording-status').textContent = 'LISTENING'; };
  recognition.onresult = event => {
    const interim = [];
    for (let index = 0; index < event.results.length; index++) {
      const result = event.results[index], phrase = result[0].transcript.trim();
      if (result.isFinal && index >= event.resultIndex) speechFinal += (speechFinal ? ' ' : '') + phrase;
      else if (!result.isFinal && phrase) interim.push(phrase);
    }
    $('#transcript').value = [speechBase, speechFinal, ...interim].filter(Boolean).join(' ');
    queueDraftSave();
    if (!interim.length && speechFinal) queueLiveTranslation();
  };
  recognition.onerror = event => { $('#mic-help').textContent = event.error === 'not-allowed' ? 'Microphone blocked. Allow access in browser settings or type instead.' : 'No speech received. Check language support or type instead.'; stopListening(); };
  recognition.onend = stopListening;
}
function stopListening() { listening = false; $('#mic').classList.remove('listening'); $('#mic-label').textContent = 'Tap to speak'; $('#recording-status').textContent = 'READY'; queueLiveTranslation(); }
$('#mic').addEventListener('click', () => {
  if (!current) createNewPatient();
  if (!recognition) return toast('Microphone speech is unavailable in this browser. Type the conversation instead.');
  if (listening) return recognition.stop();
  recognition.lang = $('#language').value;
  try { recognition.start(); } catch { toast('Allow microphone access or use text entry.'); }
});
setupMicrophone();

$('#sample').addEventListener('click', () => {
  createNewPatient(); $('#language').value = 'kn-IN'; languageChanged();
  $('#transcript').value = 'ನನಗೆ ಐದು ತಿಂಗಳ ಗರ್ಭ. ಕಳೆದ ತಿಂಗಳು ಆರೋಗ್ಯ ಕೇಂದ್ರದಲ್ಲಿ ತಪಾಸಣೆ ಮಾಡಿಸಿಕೊಂಡೆ. ಎರಡು ದಿನಗಳಿಂದ ಸ್ವಲ್ಪ ತಲೆನೋವು ಇದೆ.';
  $('#english').value = 'I am five months pregnant. I had a check-up at the health center last month. I have had a mild headache for two days.';
  $('#duration').value = '5'; $('#duration-unit').value = 'months'; $('#anc-count').value = ''; $('#concerns').value = 'Mild headache for two days';
  $('#translation-state').textContent = 'Fictional sample · simulated translation';
  $('#summary').textContent = 'Sample only: pregnancy reported at five months; check-up last month; mild headache reported.';
  queueDraftSave(); toast('Fictional sample loaded. The translation is simulated.');
});

function reviewedRecord() {
  const reported = $('#concerns').value.trim(), duration = $('#duration').value.trim();
  return {
    pregnancyStatus: duration ? 'Pregnant' : '', pregnancyWeeks: $('#duration-unit').value === 'weeks' ? duration : '', pregnancyMonths: $('#duration-unit').value === 'months' ? duration : '',
    lmp: $('#lmp').value, edd: $('#edd').value, ancCount: $('#anc-count').value, mcpCard: $('#mcp').value, ifaStatus: $('#ifa').value,
    tdStatus: $('#td').value, reportedSymptoms: reported, referral: $('#action').value.trim(), ashaWorkerId: $('#worker').value.trim(),
    followup: $('#followup').value, nextVisit: $('#next-date').value
  };
}
$('#save').addEventListener('click', async () => {
  if (!current) createNewPatient();
  if (!$('#language').value) return toast('Choose the language spoken before saving.');
  if (!$('#transcript').value.trim()) return toast('Add the original conversation before saving.');
  const button = $('#save'); button.disabled = true; button.textContent = 'Saving…';
  const details = reviewedRecord(), patient = {
    ...current, name: $('#name').value.trim() || current.name || 'Name not shared', age: $('#age').value || current.age || '',
    village: $('#village').value.trim() || current.village || '', language: languages[$('#language').value], sex: 'Female'
  };
  const date = $('#visit-date').value ? new Date($('#visit-date').value).toISOString() : new Date().toISOString();
  const summary = $('#summary').textContent || [details.pregnancyStatus, details.pregnancyWeeks && `${details.pregnancyWeeks} weeks`, details.pregnancyMonths && `${details.pregnancyMonths} months`, reportedSummary(details.reportedSymptoms)].filter(Boolean).join(' · ');
  const visit = {
    id: `VIS-${Date.now()}`, visitDate: date, purpose: 'Antenatal home visit', language: patient.language, original: $('#transcript').value.trim(),
    translation: $('#english').value.trim(), summary, followup: details.followup, nextVisit: details.nextVisit, extracted: details,
    translationProvider: $('#translation-state').textContent.startsWith('AI translation') ? 'OpenAI API' : 'Manual / sample', translationStatus: $('#translation-state').textContent
  };
  try {
    await api('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ patient, visit }) });
    selectedPatient = patient; current = patient; resetVisit(); await refresh();
    setTab('history'); toast('Visit and date saved to the local register. Excel export is ready.');
  } catch (error) { toast(`Could not save: ${error.message}`); }
  finally { button.disabled = false; button.textContent = 'Save this visit'; }
});
function reportedSummary(value) { return value ? `${value} reported` : ''; }

async function start() {
  $('#visit-date').value = localDateTime();
  try { await refresh(); } catch (error) { toast(`Could not load register: ${error.message}`); }
  await loadConfig(); createNewPatient();
}
start();
