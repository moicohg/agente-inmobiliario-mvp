import { LeadLabel, LeadPriority, PropertyType } from '../types';

// ─── Tipos ─────────────────────────────────────────────────────────────────────

export interface StoredLead {
  id: string;
  // Datos de contacto (capturados post-calificación)
  nombre: string;
  telefono: string;
  canalPreferido: 'llamada' | 'whatsapp' | null;
  // Datos de calificación
  zona: string;
  presupuesto: number;
  tipoInmueble: PropertyType;
  horizonteMeses: number | null;
  tieneFondos: boolean | null;
  // Score
  score: number;
  label: LeadLabel;
  prioridad: LeadPriority;
  // Cita agendada (sólo para prospectos CALIFICADOS)
  citaHorario?: string | null;
  // Meta
  creadoEn: string;   // ISO 8601
  notas: string;
  sincronizado: boolean; // para saber si ya se exportó / envió a CRM
}

export interface LeadStats {
  total: number;
  calificados: number;
  tibios: number;
  frios: number;
  presupuestoPromedio: number;
  ultimoRegistro: string | null;
}

export type LeadDraft = Omit<StoredLead, 'id' | 'creadoEn' | 'sincronizado'>;

// ─── Constantes ────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'inmobiliaria_leads_v1';

// ─── Utilidades internas ──────────────────────────────────────────────────────

function generateId(): string {
  return `lead_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function readAll(): StoredLead[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(leads: StoredLead[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
}

// ─── API pública ──────────────────────────────────────────────────────────────

/** Guarda un nuevo lead y devuelve el ID generado. */
export function saveLead(draft: LeadDraft): string {
  const leads = readAll();
  const lead: StoredLead = {
    ...draft,
    id: generateId(),
    creadoEn: new Date().toISOString(),
    sincronizado: false,
  };
  leads.push(lead);
  writeAll(leads);
  return lead.id;
}

/** Devuelve todos los leads ordenados del más reciente al más antiguo. */
export function getLeads(): StoredLead[] {
  return readAll().sort(
    (a, b) => new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime()
  );
}

/** Devuelve un lead por ID o `null` si no existe. */
export function getLeadById(id: string): StoredLead | null {
  return readAll().find(l => l.id === id) ?? null;
}

/** Actualiza campos parciales de un lead existente. Retorna `false` si no lo encuentra. */
export function updateLead(id: string, updates: Partial<StoredLead>): boolean {
  const leads = readAll();
  const idx = leads.findIndex(l => l.id === id);
  if (idx < 0) return false;
  leads[idx] = { ...leads[idx], ...updates, id }; // id no se puede cambiar
  writeAll(leads);
  return true;
}

/** Elimina un lead. Retorna `false` si no lo encuentra. */
export function deleteLead(id: string): boolean {
  const leads = readAll();
  const filtered = leads.filter(l => l.id !== id);
  if (filtered.length === leads.length) return false;
  writeAll(filtered);
  return true;
}

/** Filtra leads por prioridad. */
export function getLeadsByPriority(prioridad: LeadPriority): StoredLead[] {
  return getLeads().filter(l => l.prioridad === prioridad);
}

/** Marca un lead como sincronizado (p.ej. después de enviarlo al CRM). */
export function markSynced(id: string): boolean {
  return updateLead(id, { sincronizado: true });
}

/** Devuelve estadísticas del almacén local. */
export function getStats(): LeadStats {
  const leads = getLeads();
  const calificados = leads.filter(l => l.label === 'CALIFICADO').length;
  const tibios      = leads.filter(l => l.label === 'TIBIO').length;
  const frios       = leads.filter(l => l.label === 'FRIO').length;

  const presupuestos = leads.map(l => l.presupuesto).filter(Boolean);
  const promedio = presupuestos.length
    ? Math.round(presupuestos.reduce((s, n) => s + n, 0) / presupuestos.length)
    : 0;

  return {
    total: leads.length,
    calificados,
    tibios,
    frios,
    presupuestoPromedio: promedio,
    ultimoRegistro: leads[0]?.creadoEn ?? null,
  };
}

/** Exporta los leads como CSV para copiar/pegar en Excel o Google Sheets. */
export function exportCSV(): string {
  const leads = getLeads();
  const headers = [
    'ID', 'Nombre', 'Teléfono', 'Canal', 'Zona', 'Presupuesto (MXN)',
    'Tipo Inmueble', 'Horizonte (meses)', 'Tiene Fondos',
    'Score', 'Etiqueta', 'Prioridad', 'Cita Agendada', 'Creado', 'Notas',
  ];

  const rows = leads.map(l => [
    l.id,
    `"${l.nombre}"`,
    l.telefono,
    l.canalPreferido ?? '',
    `"${l.zona}"`,
    l.presupuesto,
    l.tipoInmueble ?? '',
    l.horizonteMeses ?? '',
    l.tieneFondos === true ? 'Sí' : l.tieneFondos === false ? 'No' : '',
    l.score,
    l.label,
    l.prioridad,
    l.citaHorario ? `"${l.citaHorario}"` : '',
    new Date(l.creadoEn).toLocaleString('es-MX'),
    `"${l.notas}"`,
  ]);

  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

/** Exporta los leads como JSON. */
export function exportJSON(): string {
  return JSON.stringify(getLeads(), null, 2);
}

/** Borra TODOS los leads (¡irreversible!). Solo para development/testing. */
export function clearAll(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** Devuelve cuántos bytes ocupa el almacén. */
export function storageBytes(): number {
  return new Blob([localStorage.getItem(STORAGE_KEY) ?? '']).size;
}
