import { startConversation, processMessage } from '../conversation/handler';
import { ConversationState, QualificationResult } from '../types';
import {
  saveLead,
  getLeads,
  deleteLead,
  getStats,
  exportCSV,
  exportJSON,
  LeadDraft,
} from '../storage/leadStore';
import { callOpenAI, OpenAIChatMessage } from './openai';

// ─── Estado global ─────────────────────────────────────────────────────────────

let chatState: ConversationState;
let pendingQualification: QualificationResult | null = null;
let openAIChatHistory: OpenAIChatMessage[] = [];

// ─── Helpers DOM ───────────────────────────────────────────────────────────────

function $<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function el<T extends HTMLElement>(tag: string, attrs: Record<string, string> = {}, text = ''): T {
  const e = document.createElement(tag) as T;
  Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
  if (text) e.textContent = text;
  return e;
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

function timeNow(): string {
  return new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// ─── Sidebar preview ───────────────────────────────────────────────────────────

function updateSidebarPreview(text: string): void {
  const preview = document.getElementById('chat-preview');
  const timeEl  = document.getElementById('chat-preview-time');
  if (preview) preview.textContent = text.length > 40 ? text.slice(0, 40) + '…' : text;
  if (timeEl)  timeEl.textContent  = timeNow();
}

// ─── Chat UI ───────────────────────────────────────────────────────────────────

function appendDateSeparator(label = 'Hoy'): void {
  const box = $('chat-messages');
  const sep = el('div', { class: 'date-sep' });
  sep.appendChild(el('span', {}, label));
  box.appendChild(sep);
}

function appendSystemMessage(text: string): void {
  const box = $('chat-messages');
  const msg = el('div', { class: 'system-msg' }, text);
  box.appendChild(msg);
  box.scrollTop = box.scrollHeight;
}

function appendMessage(role: 'agent' | 'user', text: string): void {
  const box = $('chat-messages');
  const wrapper = el('div', { class: `msg-wrapper ${role}` });
  const bubble  = el('div', { class: `msg-bubble ${role}` });

  const textEl = el('span', { class: 'msg-text' });
  textEl.textContent = text;
  bubble.appendChild(textEl);

  const meta = el('div', { class: 'msg-meta' });
  meta.appendChild(el('span', { class: 'msg-time' }, timeNow()));
  if (role === 'user') {
    meta.appendChild(el('span', { class: 'msg-ticks' }, '✓✓'));
  }
  bubble.appendChild(meta);

  wrapper.appendChild(bubble);
  box.appendChild(wrapper);
  box.scrollTop = box.scrollHeight;

  updateSidebarPreview(role === 'user' ? `Tú: ${text}` : text);
}

function setInputEnabled(enabled: boolean): void {
  const input = $<HTMLInputElement>('chat-input');
  const btn   = $<HTMLButtonElement>('send-btn');
  input.disabled = !enabled;
  btn.disabled   = !enabled;
}

function setContactStatus(text: string, typing = false): void {
  const el = document.getElementById('contact-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('typing', typing);
}

function showTypingIndicator(): HTMLElement {
  const box  = $('chat-messages');
  const wrap = el('div', { class: 'msg-wrapper agent', id: 'typing' });
  const bub  = el('div', { class: 'msg-bubble agent typing' });
  bub.innerHTML = '<span></span><span></span><span></span>';
  wrap.appendChild(bub);
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
  setContactStatus('Escribiendo...', true);
  return wrap;
}

function removeTypingIndicator(): void {
  document.getElementById('typing')?.remove();
  setContactStatus('En línea', false);
}

function updateLeadsBadge(): void {
  const stats = getStats();
  const badge = $('leads-badge');
  badge.textContent = String(stats.total);
  badge.style.display = stats.total > 0 ? 'inline' : 'none';
}

// ─── Manejo de envío ──────────────────────────────────────────────────────────

function isAIModeActive(): boolean {
  return !!(getOpenAIApiKey() && getSystemPrompt());
}

async function handleSend(): Promise<void> {
  const input = $<HTMLInputElement>('chat-input');
  const text  = input.value.trim();
  if (!text) return;

  input.value = '';
  setInputEnabled(false);
  appendMessage('user', text);

  if (isAIModeActive()) {
    await handleSendAI(text);
    return;
  }

  await handleSendRuleBased(text);
}

async function handleSendAI(text: string): Promise<void> {
  const input = $<HTMLInputElement>('chat-input');
  showTypingIndicator();
  openAIChatHistory.push({ role: 'user', content: text });

  try {
    const messages: OpenAIChatMessage[] = [
      { role: 'system', content: getSystemPrompt()! },
      ...openAIChatHistory,
    ];
    const reply = await callOpenAI(messages, getOpenAIApiKey()!);
    removeTypingIndicator();
    openAIChatHistory.push({ role: 'assistant', content: reply });
    appendMessage('agent', reply);
  } catch (err: unknown) {
    removeTypingIndicator();
    const msg = err instanceof Error ? err.message : 'Error desconocido';
    appendMessage('agent', `⚠️ ${msg}`);
    openAIChatHistory.pop();
  }

  setInputEnabled(true);
  input.focus();
}

async function handleSendRuleBased(text: string): Promise<void> {
  const input = $<HTMLInputElement>('chat-input');
  showTypingIndicator();
  await sleep(700 + Math.random() * 400);
  removeTypingIndicator();

  let turn;
  try {
    turn = processMessage(text, chatState);
  } catch (err) {
    console.error('[agente] processMessage error:', err);
    setInputEnabled(true);
    input.focus();
    appendMessage('agent', 'Disculpa, tuve un problema al procesar tu mensaje. ¿Podrías repetirlo?');
    return;
  }
  chatState = turn.newState;

  appendMessage('agent', turn.agentResponse);

  if (turn.qualification) {
    pendingQualification = turn.qualification;
    const { score, label } = turn.qualification;
    const emoji = score >= 70 ? '🟢' : score >= 40 ? '🟡' : '🔴';
    appendSystemMessage(`${emoji} Score ${score}/100 · ${label}`);
  }

  const terminal = new Set([
    'calificado', 'tibio', 'frio',
    'descarte_presupuesto', 'derivar_renta',
    'transferencia_humano', 'finalizado',
  ]);

  if (terminal.has(chatState.step)) {
    if (chatState.step === 'calificado' || chatState.step === 'tibio') {
      await sleep(800);
      showCaptureModal();
    } else {
      autoSaveLead('', '');
    }
    setInputEnabled(false);
    $<HTMLButtonElement>('restart-btn').style.display = 'inline-flex';
  } else {
    setInputEnabled(true);
    input.focus();
  }
}

// ─── Modal de captura ─────────────────────────────────────────────────────────

function showCaptureModal(): void {
  const cita = chatState.variables.citaHorario;
  $('capture-modal-desc').textContent = cita
    ? `Cita confirmada: ${cita}. Registra los datos del prospecto para que el asesor lo confirme.`
    : 'El prospecto cumple con el perfil. Guarda su contacto para que el asesor lo llame.';
  $('capture-modal').classList.remove('hidden');
  $<HTMLInputElement>('input-nombre').focus();
}

function hideCaptureModal(): void {
  $('capture-modal').classList.add('hidden');
}

function handleSaveLead(): void {
  const nombre   = $<HTMLInputElement>('input-nombre').value.trim();
  const telefono = $<HTMLInputElement>('input-telefono').value.trim();
  const canal    = document.querySelector<HTMLInputElement>('input[name="canal"]:checked')?.value ?? null;

  if (!nombre || !telefono) {
    highlightRequired();
    return;
  }

  savePendingLead(nombre, telefono, canal as 'llamada' | 'whatsapp' | null);
  hideCaptureModal();
  resetCaptureForm();
  showToast('✅ Lead guardado correctamente');
  updateLeadsBadge();
}

function handleSkipCapture(): void {
  autoSaveLead('Sin nombre', 'Sin teléfono');
  hideCaptureModal();
  resetCaptureForm();
}

function highlightRequired(): void {
  ['input-nombre', 'input-telefono'].forEach(id => {
    const e = $(id);
    if (!(e as HTMLInputElement).value.trim()) {
      e.classList.add('input-error');
      setTimeout(() => e.classList.remove('input-error'), 1500);
    }
  });
}

function resetCaptureForm(): void {
  $<HTMLInputElement>('input-nombre').value   = '';
  $<HTMLInputElement>('input-telefono').value = '';
  document.querySelectorAll<HTMLInputElement>('input[name="canal"]').forEach(r => (r.checked = false));
}

// ─── Persistencia ─────────────────────────────────────────────────────────────

function buildDraft(nombre: string, telefono: string, canal: 'llamada' | 'whatsapp' | null): LeadDraft {
  const vars = chatState.variables;
  const q    = pendingQualification;
  return {
    nombre, telefono, canalPreferido: canal,
    zona:           vars.zonaInteres  ?? 'No especificada',
    presupuesto:    vars.presupuestoMonto ?? 0,
    tipoInmueble:   vars.tipoInmueble,
    horizonteMeses: vars.horizonteMeses,
    tieneFondos:    vars.tieneFondos,
    citaHorario:    vars.citaHorario ?? null,
    score:          q?.score    ?? 0,
    label:          q?.label    ?? 'FRIO',
    prioridad:      q?.priority ?? 'BAJA',
    notas:          '',
  };
}

function savePendingLead(nombre: string, telefono: string, canal: 'llamada' | 'whatsapp' | null): void {
  saveLead(buildDraft(nombre, telefono, canal));
  updateLeadsBadge();
}

function autoSaveLead(nombre: string, telefono: string): void {
  saveLead(buildDraft(nombre, telefono, null));
  updateLeadsBadge();
}

// ─── Panel Leads ──────────────────────────────────────────────────────────────

function renderLeadsPanel(): void {
  renderStats();
  renderTable();
}

function renderStats(): void {
  const s = getStats();
  $('leads-stats').innerHTML = `
    <div class="stat-card">
      <span class="stat-number">${s.total}</span>
      <span class="stat-label">Total leads</span>
    </div>
    <div class="stat-card calificado">
      <span class="stat-number">${s.calificados}</span>
      <span class="stat-label">Calificados</span>
    </div>
    <div class="stat-card tibio">
      <span class="stat-number">${s.tibios}</span>
      <span class="stat-label">Tibios</span>
    </div>
    <div class="stat-card frio">
      <span class="stat-number">${s.frios}</span>
      <span class="stat-label">Fríos</span>
    </div>
    ${s.presupuestoPromedio > 0 ? `
    <div class="stat-card">
      <span class="stat-number">$${(s.presupuestoPromedio / 1_000_000).toFixed(1)}M</span>
      <span class="stat-label">Presup. prom.</span>
    </div>` : ''}
  `;
}

function renderTable(): void {
  const tbody = $('leads-tbody');
  const leads = getLeads();

  if (leads.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty-state">Aún no hay leads. Completa una conversación en el chat.</td></tr>`;
    return;
  }

  tbody.innerHTML = leads.map(lead => `
    <tr class="lead-row priority-${lead.prioridad.toLowerCase()}">
      <td>
        <div class="lead-name">${escHtml(lead.nombre)}</div>
        <div class="lead-phone">${escHtml(lead.telefono)}</div>
        ${lead.canalPreferido ? `<div class="lead-channel">${lead.canalPreferido === 'whatsapp' ? '💬' : '📞'} ${lead.canalPreferido}</div>` : ''}
        ${lead.citaHorario ? `<div class="lead-channel">📅 ${escHtml(lead.citaHorario)}</div>` : ''}
      </td>
      <td>${escHtml(lead.zona)}</td>
      <td class="text-right">$${(lead.presupuesto / 1_000_000).toFixed(1)}M</td>
      <td>${lead.tipoInmueble ?? '—'}</td>
      <td class="text-center"><span class="score-badge score-${scoreClass(lead.score)}">${lead.score}</span></td>
      <td class="text-center"><span class="label-badge label-${lead.label.toLowerCase()}">${lead.label}</span></td>
      <td class="text-center text-muted">${formatDate(lead.creadoEn)}</td>
      <td class="text-center">
        <button class="btn-icon" title="Copiar WhatsApp" onclick="copyWhatsApp('${lead.id}')">💬</button>
        <button class="btn-icon danger" title="Eliminar" onclick="deleteLeadUI('${lead.id}')">🗑</button>
      </td>
    </tr>
  `).join('');
}

function scoreClass(score: number): string {
  if (score >= 70) return 'high';
  if (score >= 40) return 'medium';
  return 'low';
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

// ─── Acciones expuestas al HTML ───────────────────────────────────────────────

(window as any).deleteLeadUI = (id: string): void => {
  if (!confirm('¿Eliminar este lead?')) return;
  deleteLead(id);
  renderLeadsPanel();
  updateLeadsBadge();
  showToast('Lead eliminado');
};

(window as any).copyWhatsApp = (id: string): void => {
  const lead = getLeads().find(l => l.id === id);
  if (!lead) return;
  const fmt = (n: number) => n.toLocaleString('es-MX');
  const msg = [
    `*Prospecto calificado* — Score: ${lead.score}/100`,
    `👤 ${lead.nombre}`,
    `📞 ${lead.telefono}`,
    `📍 Zona: ${lead.zona}`,
    `💰 Presupuesto: $${fmt(lead.presupuesto)} MXN`,
    lead.tipoInmueble   ? `🏠 Tipo: ${lead.tipoInmueble}` : '',
    lead.horizonteMeses ? `⏱ Horizonte: ${lead.horizonteMeses} meses` : '',
    lead.citaHorario    ? `📅 Cita: ${lead.citaHorario}` : '',
  ].filter(Boolean).join('\n');
  navigator.clipboard.writeText(msg)
    .then(() => showToast('Copiado al portapapeles'))
    .catch(() => showToast('No se pudo copiar al portapapeles', 'warning'));
};

// ─── Exportación ──────────────────────────────────────────────────────────────

function downloadFile(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = el<HTMLAnchorElement>('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function handleExportCSV(): void {
  if (getLeads().length === 0) { showToast('No hay leads para exportar', 'warning'); return; }
  downloadFile(exportCSV(), `leads_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
  showToast('CSV descargado');
}

function handleExportJSON(): void {
  if (getLeads().length === 0) { showToast('No hay leads para exportar', 'warning'); return; }
  downloadFile(exportJSON(), `leads_${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
  showToast('JSON descargado');
}

// ─── Toast ────────────────────────────────────────────────────────────────────

function showToast(msg: string, type: 'success' | 'warning' = 'success'): void {
  const toast = el('div', { class: `toast toast-${type}` }, msg);
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('toast-visible'));
  setTimeout(() => {
    toast.classList.remove('toast-visible');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────

function switchTab(tab: 'chat' | 'leads' | 'settings'): void {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
  $(`tab-${tab}`).classList.add('active');
  $(`panel-${tab}`).classList.remove('hidden');
  if (tab === 'leads') renderLeadsPanel();
  if (tab === 'settings') renderSettingsPanel();
}

// ─── Configuración / OpenAI API Key ──────────────────────────────────────────

const OPENAI_KEY_STORAGE    = 'openai_api_key';
const SYSTEM_PROMPT_STORAGE = 'agent_system_prompt';

function getOpenAIApiKey(): string | null {
  return localStorage.getItem(OPENAI_KEY_STORAGE) || null;
}

function saveOpenAIApiKey(key: string): void {
  if (key) localStorage.setItem(OPENAI_KEY_STORAGE, key);
  else     localStorage.removeItem(OPENAI_KEY_STORAGE);
}

function getSystemPrompt(): string | null {
  return localStorage.getItem(SYSTEM_PROMPT_STORAGE) || null;
}

function saveSystemPrompt(prompt: string): void {
  if (prompt) localStorage.setItem(SYSTEM_PROMPT_STORAGE, prompt);
  else        localStorage.removeItem(SYSTEM_PROMPT_STORAGE);
}

function updateAIModeBadge(): void {
  const badge = document.getElementById('ai-mode-badge');
  if (badge) badge.style.display = isAIModeActive() ? '' : 'none';
}

function renderSettingsPanel(): void {
  const key    = getOpenAIApiKey();
  const prompt = getSystemPrompt();
  const aiMode = !!(key && prompt);

  // API Key status
  const keyStatusEl = document.getElementById('openai-status');
  if (keyStatusEl) {
    keyStatusEl.className = `api-status ${key ? 'configured' : 'unconfigured'}`;
    keyStatusEl.innerHTML = key
      ? '<span class="api-status-dot"></span> Configurada'
      : '<span class="api-status-dot"></span> No configurada';
  }
  const keyInput = $<HTMLInputElement>('openai-api-key-input');
  if (keyInput && key) keyInput.value = key;

  // Prompt status
  const promptStatusEl = document.getElementById('prompt-status');
  if (promptStatusEl) {
    promptStatusEl.className = `api-status ${prompt ? 'configured' : 'unconfigured'}`;
    promptStatusEl.innerHTML = prompt
      ? '<span class="api-status-dot"></span> Prompt configurado'
      : '<span class="api-status-dot"></span> Sin configurar';
  }
  const promptInput = $<HTMLTextAreaElement>('system-prompt-input');
  if (promptInput) {
    if (prompt) promptInput.value = prompt;
    updatePromptCounter(promptInput.value.length);
  }

  // IA active banner
  const banner = document.getElementById('ia-active-banner');
  if (banner) banner.style.display = aiMode ? '' : 'none';

  updateAIModeBadge();
}

function updatePromptCounter(len: number): void {
  const el = document.getElementById('prompt-char-count');
  if (el) el.textContent = String(len);
}

function handleSaveApiKey(): void {
  const input = $<HTMLInputElement>('openai-api-key-input');
  const key   = input.value.trim();
  saveOpenAIApiKey(key);
  renderSettingsPanel();
  showToast(key ? '✅ API Key guardada' : 'API Key eliminada');
}

function handleSavePrompt(): void {
  const ta     = $<HTMLTextAreaElement>('system-prompt-input');
  const prompt = ta.value.trim();
  saveSystemPrompt(prompt);
  renderSettingsPanel();
  showToast(prompt ? '✅ Prompt guardado' : 'Prompt eliminado');
}

function handleToggleApiKeyVisibility(): void {
  const input      = $<HTMLInputElement>('openai-api-key-input');
  const eyeIcon    = document.getElementById('eye-icon');
  const eyeOffIcon = document.getElementById('eye-off-icon');
  const isHidden   = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  if (eyeIcon)    eyeIcon.style.display    = isHidden ? 'none' : '';
  if (eyeOffIcon) eyeOffIcon.style.display = isHidden ? ''     : 'none';
}

// ─── Reiniciar conversación ───────────────────────────────────────────────────

function restartConversation(): void {
  const box = $('chat-messages');
  box.innerHTML = '';
  pendingQualification = null;
  openAIChatHistory    = [];
  $('restart-btn').style.display = 'none';
  setInputEnabled(true);
  setContactStatus('En línea', false);

  appendDateSeparator();

  if (isAIModeActive()) {
    appendMessage('agent', '¡Hola! Estoy aquí para ayudarte. ¿En qué puedo asistirte hoy?');
    $<HTMLInputElement>('chat-input').focus();
    return;
  }

  const turn = startConversation();
  chatState  = turn.newState;
  appendMessage('agent', turn.agentResponse);
  $<HTMLInputElement>('chat-input').focus();
}

// ─── Inicialización ───────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Tabs
  $('tab-chat').addEventListener('click',     () => switchTab('chat'));
  $('tab-leads').addEventListener('click',    () => switchTab('leads'));
  $('tab-settings').addEventListener('click', () => switchTab('settings'));

  // Leads back
  document.getElementById('leads-back-btn')?.addEventListener('click', () => switchTab('chat'));

  // Settings back
  document.getElementById('settings-back-btn')?.addEventListener('click', () => switchTab('chat'));

  // Settings: save API key
  $('save-api-key-btn').addEventListener('click', handleSaveApiKey);
  $<HTMLInputElement>('openai-api-key-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleSaveApiKey();
  });

  // Settings: toggle visibility
  $('toggle-api-key').addEventListener('click', handleToggleApiKeyVisibility);

  // Settings: prompt
  $('save-prompt-btn').addEventListener('click', handleSavePrompt);
  $<HTMLTextAreaElement>('system-prompt-input').addEventListener('input', e => {
    updatePromptCounter((e.target as HTMLTextAreaElement).value.length);
  });

  // Nueva conversación (sidebar)
  document.getElementById('sidebar-new-btn')?.addEventListener('click', restartConversation);

  // Chat
  $('send-btn').addEventListener('click', handleSend);
  $<HTMLInputElement>('chat-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  });
  $('restart-btn').addEventListener('click', restartConversation);

  // Modal captura
  $('save-lead-btn').addEventListener('click', handleSaveLead);
  $('skip-lead-btn').addEventListener('click', handleSkipCapture);
  $('capture-modal').addEventListener('click', e => {
    if (e.target === $('capture-modal')) handleSkipCapture();
  });

  // Exportar
  $('export-csv-btn').addEventListener('click',  handleExportCSV);
  $('export-json-btn').addEventListener('click', handleExportJSON);

  // Arrancar conversación
  appendDateSeparator();
  updateAIModeBadge();

  if (isAIModeActive()) {
    appendMessage('agent', '¡Hola! Estoy aquí para ayudarte. ¿En qué puedo asistirte hoy?');
  } else {
    const turn = startConversation();
    chatState  = turn.newState;
    appendMessage('agent', turn.agentResponse);
  }

  updateLeadsBadge();
  $<HTMLInputElement>('chat-input').focus();
});
