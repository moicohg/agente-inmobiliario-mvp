import { extractBudget } from '../src/parser/budget';
import { extractZone } from '../src/parser/zone';
import {
  extractOperationType,
  extractPropertyType,
  extractTimeline,
  extractFundsStatus,
  detectVagueIntent,
  detectHumanRequest,
} from '../src/parser/intent';

// ─── Budget parser ─────────────────────────────────────────────────────────────

describe('extractBudget', () => {
  test.each([
    ['tengo 3 millones',              3_000_000],
    ['mi presupuesto es 1.5 millones', 1_500_000],
    ['tengo como 800 mil',              800_000],
    ['cuento con 4.5 mdp',            4_500_000],
    ['dos millones de pesos',         2_000_000],
    ['tres millones',                 3_000_000],
    ['medio millón',                    500_000],
    ['un millón y medio',             1_500_000],
    ['$3,500,000',                    3_500_000],
    ['tengo 2500000',                 2_500_000],
    ['seis millones',                 6_000_000],
    ['200 mil pesos',                   200_000],
  ])('"%s" → %d MXN', (input, expected) => {
    const result = extractBudget(input);
    expect(result.amount).toBe(expected);
    expect(result.currency).toBe('MXN');
  });

  test('convierte USD a MXN', () => {
    const result = extractBudget('tengo 200,000 dólares');
    // 200,000 × 17.5 = 3,500,000
    expect(result.amount).toBe(3_500_000);
  });

  test('devuelve null para texto sin número', () => {
    expect(extractBudget('quiero comprar una casa').amount).toBeNull();
  });

  test('devuelve null para texto con número pequeño suelto', () => {
    // "tengo 3 recámaras" no debe interpretarse como presupuesto
    expect(extractBudget('quiero 3 recámaras').amount).toBeNull();
  });
});

// ─── Zone parser ───────────────────────────────────────────────────────────────

describe('extractZone', () => {
  test('extrae zona con preposición "en"', () => {
    expect(extractZone('quiero en Polanco')).toContain('Polanco');
  });

  test('extrae múltiples zonas', () => {
    const zone = extractZone('busco en Coyoacán o Pedregal');
    expect(zone).toContain('Coyoacán');
    expect(zone).toContain('Pedregal');
  });

  test('extrae ciudad conocida sin preposición', () => {
    expect(extractZone('zona Monterrey')).toContain('Monterrey');
  });

  test('retorna null si no hay zona', () => {
    expect(extractZone('no tengo zona definida')).toBeNull();
    expect(extractZone('donde sea me da igual')).toBeNull();
  });

  test('retorna null para texto genérico sin lugar', () => {
    expect(extractZone('quiero comprar una casa bonita')).toBeNull();
  });

  test('extrae zona con preposición "cerca de"', () => {
    const zone = extractZone('algo cerca de Santa Fe');
    expect(zone).toContain('Santa Fe');
  });
});

// ─── Operation type ────────────────────────────────────────────────────────────

describe('extractOperationType', () => {
  test.each([
    ['quiero comprar una casa', 'compra'],
    ['busco rentar departamento', 'renta'],
    ['adquirir propiedad', 'compra'],
    ['arrendar local', 'renta'],
  ])('"%s" → %s', (input, expected) => {
    expect(extractOperationType(input)).toBe(expected);
  });

  test('retorna null si no hay intención clara', () => {
    expect(extractOperationType('hola qué tal')).toBeNull();
  });
});

// ─── Property type ─────────────────────────────────────────────────────────────

describe('extractPropertyType', () => {
  test.each([
    ['una casa con jardín', 'casa'],
    ['busco un departamento', 'departamento'],
    ['quiero un depto', 'departamento'],
    ['terreno para construir', 'terreno'],
    ['penthouse en Polanco', 'departamento'],
  ])('"%s" → %s', (input, expected) => {
    expect(extractPropertyType(input)).toBe(expected);
  });
});

// ─── Timeline ─────────────────────────────────────────────────────────────────

describe('extractTimeline', () => {
  test.each([
    ['en 2 meses',      { months: 2,  isVague: false }],
    ['en 6 meses',      { months: 6,  isVague: false }],
    ['en un año',       { months: 12, isVague: false }],
    ['en 2 años',       { months: 24, isVague: false }],
    ['ahora mismo',     { months: 1,  isVague: false }],
    ['no sé cuándo',    { months: 18, isVague: true  }],
    ['cuando pueda',    { months: 18, isVague: true  }],
    ['en 3 a 6 meses',  { months: 4,  isVague: false }],
  ])('"%s"', (input, expected) => {
    const result = extractTimeline(input);
    expect(result.months).toBe(expected.months);
    expect(result.isVague).toBe(expected.isVague);
  });
});

// ─── Funds status ──────────────────────────────────────────────────────────────

describe('extractFundsStatus', () => {
  test('detecta fondos disponibles', () => {
    expect(extractFundsStatus('ya tengo el enganche')).toBe(true);
    expect(extractFundsStatus('crédito aprobado')).toBe(true);
    expect(extractFundsStatus('tengo ahorro propio')).toBe(true);
    expect(extractFundsStatus('pago de contado')).toBe(true);
  });

  test('detecta fondos no disponibles', () => {
    expect(extractFundsStatus('todavía no tengo el enganche')).toBe(false);
    expect(extractFundsStatus('estoy en proceso de crédito')).toBe(false);
    expect(extractFundsStatus('me falta juntar')).toBe(false);
  });

  test('retorna null si no se menciona', () => {
    expect(extractFundsStatus('quiero comprar en Polanco')).toBeNull();
  });
});

// ─── Vague intent ─────────────────────────────────────────────────────────────

describe('detectVagueIntent', () => {
  test('detecta frases de curioso', () => {
    expect(detectVagueIntent('solo estoy viendo')).toBe(true);
    expect(detectVagueIntent('solo quiero saber precios')).toBe(true);
    expect(detectVagueIntent('nada más por curiosidad')).toBe(true);
  });

  test('no marca comprador real como curioso', () => {
    expect(detectVagueIntent('quiero comprar en 2 meses')).toBe(false);
    expect(detectVagueIntent('tengo el enganche listo')).toBe(false);
  });
});

// ─── Human request ────────────────────────────────────────────────────────────

describe('detectHumanRequest', () => {
  test('detecta solicitud de humano', () => {
    expect(detectHumanRequest('quiero hablar con una persona')).toBe(true);
    expect(detectHumanRequest('conéctame con un asesor')).toBe(true);
    expect(detectHumanRequest('no quiero el bot')).toBe(true);
  });

  test('no confunde conversación normal con solicitud de humano', () => {
    expect(detectHumanRequest('quiero comprar una casa')).toBe(false);
  });
});
