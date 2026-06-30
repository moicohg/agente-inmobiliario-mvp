import { Currency } from '../types';
import { BUDGET } from '../config/thresholds';

export interface BudgetExtraction {
  amount: number | null;
  currency: Currency;
  rawText: string;
}

// Números escritos en español → valor numérico base
const WRITTEN_NUMBERS: [RegExp, number][] = [
  [/\bdiez\s+millones?\b/i,        10_000_000],
  [/\bnueve\s+millones?\b/i,        9_000_000],
  [/\bocho\s+millones?\b/i,         8_000_000],
  [/\bsiete\s+millones?\b/i,        7_000_000],
  [/\bseis\s+millones?\b/i,         6_000_000],
  [/\bcinco\s+millones?\b/i,        5_000_000],
  [/\bcuatro\s+millones?\b/i,       4_000_000],
  [/\btres\s+millones?\b/i,         3_000_000],
  [/\bdos\s+millones?\b/i,          2_000_000],
  [/\bun\s+mill[oó]n\s+y\s+medio\b/i, 1_500_000],
  [/\bun\s+mill[oó]n\b/i,           1_000_000],
  [/\bmedio\s+mill[oó]n\b/i,          500_000],
  [/\bquinientos?\s+mil\b/i,          500_000],
  [/\bcuatrocientos?\s+mil\b/i,       400_000],
  [/\btrescientos?\s+mil\b/i,         300_000],
  [/\bdoscientos?\s+mil\b/i,          200_000],
  [/\bcien\s+mil\b/i,                 100_000],
];

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quitar acentos
    .toLowerCase();
}

function detectCurrency(text: string): Currency {
  const lower = normalize(text);
  if (/\b(usd|dolares?|dolars?|dlls?|d[oó]lar)\b/.test(lower)) return 'USD';
  return 'MXN';
}

function replaceWrittenNumbers(text: string): string {
  let result = text;
  for (const [pattern, value] of WRITTEN_NUMBERS) {
    result = result.replace(pattern, String(value));
  }
  return result;
}

// "3,000,000" o "3.000.000" → 3000000
function parseFormattedNumber(raw: string): number | null {
  // Eliminar símbolo de moneda
  const cleaned = raw.replace(/[$€]/g, '').trim();

  // Formato con separadores de miles: 1,500,000 o 1.500.000
  const withSeparators = cleaned.match(/^(\d{1,3})([,.](\d{3}))+$/);
  if (withSeparators) {
    return parseInt(cleaned.replace(/[,.]/g, ''), 10);
  }

  // Número con punto decimal: "1.5", "3.5"
  const withDecimal = cleaned.match(/^(\d+)[,.](\d{1,2})$/);
  if (withDecimal) {
    return parseFloat(cleaned.replace(',', '.'));
  }

  // Número plano
  if (/^\d+$/.test(cleaned)) {
    return parseInt(cleaned, 10);
  }

  return null;
}

export function extractBudget(text: string): BudgetExtraction {
  const currency = detectCurrency(text);
  const normalized = replaceWrittenNumbers(normalize(text));

  // 1. "X millones" o "X mdp" o "X mm" (millones de pesos)
  const millionMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:millones?|mdp|mm\b)/);
  if (millionMatch) {
    const num = parseFloat(millionMatch[1].replace(',', '.'));
    const mxn = Math.round(num * 1_000_000);
    return { amount: toMXN(mxn, currency), currency: 'MXN', rawText: millionMatch[0] };
  }

  // 2. "X mil" (miles de pesos)
  const thousandMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*mil\b/);
  if (thousandMatch) {
    const num = parseFloat(thousandMatch[1].replace(',', '.'));
    const mxn = Math.round(num * 1_000);
    return { amount: toMXN(mxn, currency), currency: 'MXN', rawText: thousandMatch[0] };
  }

  // 3. Número ya reemplazado de WRITTEN_NUMBERS (≥ 6 dígitos en el texto)
  const bigMatch = normalized.match(/\b(\d{6,})\b/);
  if (bigMatch) {
    const mxn = parseInt(bigMatch[1], 10);
    return { amount: toMXN(mxn, currency), currency: 'MXN', rawText: bigMatch[0] };
  }

  // 4. Número con separadores de miles: "3,500,000"
  const formattedMatch = normalized.match(/\b(\d{1,3}(?:[,]\d{3}){1,3})\b/);
  if (formattedMatch) {
    const mxn = parseInt(formattedMatch[1].replace(/,/g, ''), 10);
    return { amount: toMXN(mxn, currency), currency: 'MXN', rawText: formattedMatch[0] };
  }

  return { amount: null, currency: 'MXN', rawText: '' };
}

// Convierte USD a MXN si aplica; deja MXN sin cambios
function toMXN(amount: number, currency: Currency): number {
  if (currency === 'USD') return Math.round(amount * BUDGET.USD_TO_MXN_RATE);
  return amount;
}
