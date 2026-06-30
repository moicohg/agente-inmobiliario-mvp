import { OperationType, PropertyType } from '../types';
import { UNKNOWN_TIMELINE_MONTHS } from '../config/thresholds';

// ─── Tipo de operación ────────────────────────────────────────────────────────

const PURCHASE_PATTERNS = /\b(comprar|compra|adquirir|adquisici[oó]n|compr[oó])\b/i;
const RENT_PATTERNS     = /\b(rentar|renta|arrendar|arriendo|alquiler|alquilar)\b/i;

export function extractOperationType(text: string): OperationType {
  if (PURCHASE_PATTERNS.test(text)) return 'compra';
  if (RENT_PATTERNS.test(text))     return 'renta';
  return null;
}

// ─── Tipo de inmueble ────────────────────────────────────────────────────────

const PROPERTY_PATTERNS: [RegExp, PropertyType][] = [
  [/\b(casa|residencia|villa|chalet|townhouse)\b/i,            'casa'],
  [/\b(depto|departamento|apartamento|flat|penthouse|loft)\b/i, 'departamento'],
  [/\b(terreno|lote|predio|solar|local\s+comercial)\b/i,       'terreno'],
];

export function extractPropertyType(text: string): PropertyType {
  for (const [pattern, type] of PROPERTY_PATTERNS) {
    if (pattern.test(text)) return type;
  }
  return null;
}

// ─── Horizonte de compra (meses) ─────────────────────────────────────────────

interface TimelineExtraction {
  months: number;
  isVague: boolean;
}

const IMMEDIATE_PATTERNS = [
  /\b(ahora|inmediato|ya|cuanto\s+antes|de\s+inmediato|urgente)\b/i,
  /\b(este\s+mes|en\s+días|muy\s+pronto|lo\s+antes\s+posible)\b/i,
];

const VAGUE_TIMELINE_PATTERNS = [
  /\b(no\s+s[eé]|cuando\s+pueda|sin\s+prisa|no\s+hay\s+prisa|a\s+largo\s+plazo)\b/i,
  /\b(en\s+alg[uú]n\s+momento|quizá\s+despu[eé]s|algún\s+d[ií]a|no\s+definido)\b/i,
  /\b(el\s+a[ñn]o\s+que\s+viene|pa\s+rato|no\s+es\s+urgente)\b/i,
];

export function extractTimeline(text: string): TimelineExtraction {
  const lower = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  // Compra inmediata
  if (IMMEDIATE_PATTERNS.some(p => p.test(lower))) {
    return { months: 1, isVague: false };
  }

  // Horizonte vago → asignar valor máximo de descarte
  if (VAGUE_TIMELINE_PATTERNS.some(p => p.test(lower))) {
    return { months: UNKNOWN_TIMELINE_MONTHS, isVague: true };
  }

  // "un año" / "una año" (número escrito)
  if (/\bun[ao]?\s+a[ñn]o\b/.test(lower)) {
    return { months: 12, isVague: false };
  }

  // "más de un año" o "más de X años"
  const moreThanYearMatch = lower.match(/m[aá]s\s+de\s+(\d+)\s*a[ñn]o/);
  if (moreThanYearMatch) {
    return { months: parseInt(moreThanYearMatch[1], 10) * 12 + 1, isVague: false };
  }

  // "X años"
  const yearMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*a[ñn]o/);
  if (yearMatch) {
    return { months: Math.round(parseFloat(yearMatch[1].replace(',', '.')) * 12), isVague: false };
  }

  // "X a Y meses" → tomar el extremo inferior (más conservador para calificación)
  const rangeMonthMatch = lower.match(/(\d+)\s*(?:a|y|[-–])\s*(\d+)\s*mes/);
  if (rangeMonthMatch) {
    const avg = Math.floor((parseInt(rangeMonthMatch[1]) + parseInt(rangeMonthMatch[2])) / 2);
    return { months: avg, isVague: false };
  }

  // "X meses"
  const monthMatch = lower.match(/(\d+)\s*mes/);
  if (monthMatch) {
    return { months: parseInt(monthMatch[1], 10), isVague: false };
  }

  // "X semanas" (corto plazo)
  const weekMatch = lower.match(/(\d+)\s*semana/);
  if (weekMatch) {
    return { months: Math.max(1, Math.round(parseInt(weekMatch[1]) / 4)), isVague: false };
  }

  return { months: UNKNOWN_TIMELINE_MONTHS, isVague: true };
}

// ─── Disponibilidad de fondos ─────────────────────────────────────────────────

const FUNDS_POSITIVE = [
  /\b(tengo\s+(el\s+)?(dinero|efectivo|enganche|ahorro|capital|recursos|fondos))\b/i,
  /\b(cr[eé]dito\s+(aprobado|listo|preaprobado|autorizado))\b/i,
  /\b(hipotecaria?\s+(lista|aprobada|autorizada))\b/i,
  /\b(ahorro\s+propio|pago\s+de\s+contado|al\s+contado|sin\s+cr[eé]dito)\b/i,
  /\b(liquidez|patrimonio|inversi[oó]n)\b/i,
  /\b(ya\s+(cuento|tengo|dispongo)\s+con)\b/i,
];

const FUNDS_NEGATIVE = [
  /\b(todav[ií]a\s+no|a[uú]n\s+no|falta|juntando|ahorrando)\b/i,
  /\b(en\s+proceso\s+de\s+(cr[eé]dito|tramite|hipoteca))\b/i,
  /\b(tramitando|solicitando|pendiente\s+de|esperando\s+(aprobaci[oó]n|respuesta))\b/i,
  /\b(no\s+tengo\s+(el\s+)?(dinero|enganche|ahorro|fondos|recursos))\b/i,
  /\b(debo\s+juntar|me\s+falta|necesito\s+ahorrar)\b/i,
];

export function extractFundsStatus(text: string): boolean | null {
  if (FUNDS_NEGATIVE.some(p => p.test(text))) return false;
  if (FUNDS_POSITIVE.some(p => p.test(text))) return true;
  return null;
}

// ─── Es el decisor ───────────────────────────────────────────────────────────

const DECISOR_NEGATIVE = [
  /\b(tengo\s+que\s+(consultar|preguntar|hablar)|depende\s+de|mi\s+(jefe|socio|pareja|esposo|esposa))\b/i,
  /\b(no\s+puedo\s+decidir\s+solo|debo\s+consultar|hay\s+que\s+ver\s+con)\b/i,
  /\b(la\s+decisi[oó]n\s+(la\s+)?(toma|hace)\s+(otro|otra|mi))\b/i,
];

export function extractIsDecisionMaker(text: string): boolean {
  return !DECISOR_NEGATIVE.some(p => p.test(text));
}

// ─── Señales de prospecto curioso ───────────────────────────────────────────

const VAGUE_PHRASES = [
  /\b(s[oó]lo\s+(est[oó]y\s+)?(viendo|mirando|comparando|explorando|chequeando))\b/i,
  /\b(s[oó]lo\s+quiero\s+saber\s+(precios?|cu[aá]nto\s+cuesta))\b/i,
  /\b(por\s+si\s+acaso|a\s+ver\s+si|no\s+es\s+seguro)\b/i,
  /\b(para\s+comparar|nada\s+m[aá]s\s+comparando)\b/i,
  /\b(sin\s+urgencia|no\s+tengo\s+prisa|cuando\s+se\s+pueda)\b/i,
  /\b(curiosidad|solo\s+curiosidad|nada\s+m[aá]s\s+por\s+ver)\b/i,
  /\b(en\s+alg[uú]n\s+momento|no\s+es\s+para\s+ahorita)\b/i,
];

export function detectVagueIntent(text: string): boolean {
  const normalized = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return VAGUE_PHRASES.some(p => p.test(normalized));
}

// ─── Solicitud de hablar con humano ──────────────────────────────────────────

const HUMAN_REQUEST_PATTERNS = [
  /\b(quiero\s+(hablar|habla|platicar)\s+con\s+(una?\s+)?(persona|asesor|agente|humano))\b/i,
  /\b(con[eé]ctame\s+con\s+(alguien|un\s+asesor))\b/i,
  /\b(no\s+quiero\s+(el\s+)?bot|at[eé]ndeme\s+un\s+humano)\b/i,
  /\b(hablar\s+con\s+alguien|asesor[ií]a\s+humana)\b/i,
];

export function detectHumanRequest(text: string): boolean {
  return HUMAN_REQUEST_PATTERNS.some(p => p.test(text));
}

// ─── Requisitos específicos mencionados ──────────────────────────────────────

const SPECIFIC_REQUIREMENTS = [
  /\b(\d+\s*rec[aá]maras?|cuartos?|habitaciones?)\b/i,
  /\b(ba[ñn]o[s]?|cochera|garaje|jardín|alberca|terraza|roof\s+garden)\b/i,
  /\b(\d+\s*m2|\d+\s*metros?\s*(cuadrados?)?)\b/i,
  /\b(planta\s+baja|sin\s+escaleras|accesible|elevador)\b/i,
  /\b(cerca\s+de\s+(escuela|metro|centro|hospital|parque))\b/i,
];

export function detectSpecificRequirements(text: string): boolean {
  return SPECIFIC_REQUIREMENTS.some(p => p.test(text));
}
