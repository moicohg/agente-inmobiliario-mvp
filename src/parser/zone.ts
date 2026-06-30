// Extrae zona/colonia/ciudad de un mensaje en lenguaje natural

const NO_ZONE_PATTERNS = [
  /\b(no\s+tengo\s+zona|cualquier\s+zona|no\s+importa\s+(la\s+)?zona|donde\s+sea)\b/i,
  /\b(sin\s+preferencia|no\s+s[eé]\s+(bien\s+)?d[oó]nde|no\s+estoy\s+seguro)\b/i,
  /\b(a[uú]n\s+no\s+(s[eé]|decido)|todav[ií]a\s+no\s+(tengo|s[eé]))\b/i,
];

// Preposiciones que preceden a un lugar
const LOCATION_PREPOSITIONS =
  /\b(?:en\s+la\s+|en\s+el\s+|en\s+|por\s+|cerca\s+de\s+|zona\s+(?:de\s+|norte|sur|oriente|poniente|centro)|colonia\s+|del\s+lado\s+de\s+|municipio\s+de\s+|ciudad\s+de\s+)/i;

// Municipios/alcaldías/ciudades conocidas (para fallback)
const KNOWN_LOCATIONS = [
  // CDMX alcaldías y colonias
  'Polanco', 'Condesa', 'Roma Norte', 'Roma Sur', 'Roma',
  'Narvarte', 'Del Valle', 'Napoles', 'Benito Juárez',
  'Coyoacán', 'Xochimilco', 'Iztapalapa', 'Gustavo A',
  'Santa Fe', 'Pedregal', 'Lomas', 'Interlomas',
  'Satélite', 'Ecatepec', 'Naucalpan', 'Tlalnepantla',
  'Cuajimalpa', 'Álvaro Obregón', 'Magdalena Contreras',
  'Tlalpan', 'Tepito', 'Centro Histórico', 'CDMX',
  'Ciudad de México', 'Estado de México', 'Edomex',
  // Principales ciudades del país
  'Guadalajara', 'Zapopan', 'Tlaquepaque', 'Tonalá',
  'Monterrey', 'San Pedro Garza García', 'San Nicolas',
  'Puebla', 'Cholula', 'Querétaro', 'Mérida',
  'Cancún', 'Playa del Carmen', 'Tulum', 'Los Cabos',
  'León', 'Tijuana', 'Mexicali', 'Hermosillo',
  'San Luis Potosí', 'Aguascalientes', 'Morelia', 'Toluca',
  'Veracruz', 'Boca del Río', 'Xalapa',
];

function cleanZoneText(raw: string): string {
  return raw
    .replace(/[,;.]$/, '')        // quitar puntuación al final
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractZone(text: string): string | null {
  // Si el usuario explícitamente dice que no tiene zona definida
  if (NO_ZONE_PATTERNS.some(p => p.test(text))) return null;

  const zones: string[] = [];

  // 1. Extracción por preposición + nombre propio (mayúscula)
  //    Ej: "en Polanco o Santa Fe" → ["Polanco", "Santa Fe"]
  const prepPattern = new RegExp(
    LOCATION_PREPOSITIONS.source + '([A-ZÁÉÍÓÚÑ][A-Za-záéíóúñÁÉÍÓÚÑ\\s]+?)(?=\\s*(?:,|;|\\.|\\bo\\b|\\by\\b|$))',
    'gi'
  );

  let match: RegExpExecArray | null;
  while ((match = prepPattern.exec(text)) !== null) {
    const candidate = cleanZoneText(match[1]);
    if (candidate.length >= 3 && !zones.includes(candidate)) {
      zones.push(candidate);
    }
  }

  // 2. Complementar con nombres conocidos que no hayan sido capturados por prepPattern
  for (const loc of KNOWN_LOCATIONS) {
    const escaped = loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(text) && !zones.includes(loc)) {
      zones.push(loc);
    }
  }

  if (zones.length === 0) return null;

  // Deduplicar y unir múltiples zonas
  const unique = [...new Set(zones)];
  return unique.join(' / ');
}
