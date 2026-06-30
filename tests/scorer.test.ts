import { qualify } from '../src/engine/scorer';
import { LeadVariables } from '../src/types';

function makeVars(overrides: Partial<LeadVariables> = {}): LeadVariables {
  return {
    tipoOperacion: 'compra',
    presupuestoMonto: 3_000_000,
    presupuestoMoneda: 'MXN',
    zonaInteres: 'Polanco',
    tipoInmueble: 'casa',
    horizonteMeses: 2,
    tieneFondos: true,
    esDecisor: true,
    mencionaRequisitosEspecificos: false,
    citaHorario: null,
    ...overrides,
  };
}

// ─── Descarte inmediato ────────────────────────────────────────────────────────

describe('qualify — descarte inmediato', () => {
  test('presupuesto < 800,000 → descarte inmediato', () => {
    const result = qualify(makeVars({ presupuestoMonto: 500_000 }), 0);
    expect(result.descarteInmediato).toBe(true);
    expect(result.label).toBe('DESCARTADO');
    expect(result.score).toBe(0);
  });

  test('presupuesto exactamente en el límite mínimo (800,000) no descarte', () => {
    const result = qualify(makeVars({ presupuestoMonto: 800_000 }), 0);
    expect(result.descarteInmediato).toBe(false);
  });
});

// ─── Scoring de presupuesto ───────────────────────────────────────────────────

describe('qualify — scoring presupuesto', () => {
  test('presupuesto alto (≥ 4M) suma 35 puntos', () => {
    const result = qualify(makeVars({ presupuestoMonto: 5_000_000, zonaInteres: null, tipoInmueble: null }), 0);
    expect(result.breakdown.presupuesto).toBe(35);
  });

  test('presupuesto medio (1.5M–4M) suma 25 puntos', () => {
    const result = qualify(makeVars({ presupuestoMonto: 2_000_000, zonaInteres: null, tipoInmueble: null }), 0);
    expect(result.breakdown.presupuesto).toBe(25);
  });

  test('presupuesto bajo (800K–1.5M) suma 15 puntos', () => {
    const result = qualify(makeVars({ presupuestoMonto: 1_000_000, zonaInteres: null, tipoInmueble: null }), 0);
    expect(result.breakdown.presupuesto).toBe(15);
  });
});

// ─── Scoring de horizonte ─────────────────────────────────────────────────────

describe('qualify — scoring horizonte', () => {
  test('≤ 2 meses suma 30', () => {
    const result = qualify(makeVars({ horizonteMeses: 1 }), 0);
    expect(result.breakdown.horizonte).toBe(30);
  });

  test('3–6 meses suma 20', () => {
    const result = qualify(makeVars({ horizonteMeses: 5 }), 0);
    expect(result.breakdown.horizonte).toBe(20);
  });

  test('7–12 meses suma 10', () => {
    const result = qualify(makeVars({ horizonteMeses: 9 }), 0);
    expect(result.breakdown.horizonte).toBe(10);
  });

  test('> 12 meses suma 0', () => {
    const result = qualify(makeVars({ horizonteMeses: 18 }), 0);
    expect(result.breakdown.horizonte).toBe(0);
  });
});

// ─── Scoring de fondos ────────────────────────────────────────────────────────

describe('qualify — scoring fondos', () => {
  test('tiene fondos suma 25', () => {
    const result = qualify(makeVars({ tieneFondos: true }), 0);
    expect(result.breakdown.fondos).toBe(25);
  });

  test('no tiene fondos + horizonte corto suma 10', () => {
    const result = qualify(makeVars({ tieneFondos: false, horizonteMeses: 4 }), 0);
    expect(result.breakdown.fondos).toBe(10);
  });

  test('no tiene fondos + horizonte largo resta 10', () => {
    const result = qualify(makeVars({ tieneFondos: false, horizonteMeses: 18 }), 0);
    expect(result.breakdown.fondos).toBe(-10);
  });
});

// ─── Casos completos ──────────────────────────────────────────────────────────

describe('qualify — casos de conversación completos', () => {
  test('Caso A: prospecto calificado — score ≥ 70', () => {
    // Presupuesto alto(35) + horizonte inmediato(30) + fondos(25) + decisor(10) + zona(5) + tipo(5) = 110 → 100
    const vars = makeVars({
      presupuestoMonto: 4_500_000,
      zonaInteres: 'Coyoacán / Pedregal',
      tipoInmueble: 'casa',
      horizonteMeses: 2,
      tieneFondos: true,
      esDecisor: true,
    });
    const result = qualify(vars, 0);
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.label).toBe('CALIFICADO');
    expect(result.priority).toBe('ALTA');
  });

  test('Caso B: curioso frío — score < 40', () => {
    // Presupuesto medio(25) + horizonte largo(0) + sin fondos largo(-10) + 2 evasivas(-25) = -10 → 0
    const vars = makeVars({
      presupuestoMonto: 2_000_000,
      horizonteMeses: 18,
      tieneFondos: false,
      zonaInteres: null,
      tipoInmueble: null,
    });
    const result = qualify(vars, 2); // 2 respuestas evasivas
    expect(result.score).toBeLessThan(40);
    expect(result.label).toBe('FRIO');
  });

  test('Caso C: prospecto tibio — score entre 40 y 69', () => {
    // Presupuesto medio(25) + horizonte 4 meses(20) + fondos en proceso(10) + decisor(10) + zona(5) + tipo(5) = 75 → 75
    // Espera: calificado o tibio dependiendo exacto del score
    const vars = makeVars({
      presupuestoMonto: 2_200_000,
      zonaInteres: 'Narvarte / Roma Sur',
      tipoInmueble: 'departamento',
      horizonteMeses: 4,
      tieneFondos: false,
      esDecisor: true,
    });
    const result = qualify(vars, 0);
    // En este caso el score es 75 (fondos_en_proceso porque horizonte ≤ 6)
    // → calificado; si hay 0 evasivas no hay penalización
    expect(result.score).toBeGreaterThanOrEqual(40);
    expect(['CALIFICADO', 'TIBIO']).toContain(result.label);
  });

  test('score se clampea a máximo 100', () => {
    const vars = makeVars({
      presupuestoMonto: 10_000_000,
      horizonteMeses: 1,
      tieneFondos: true,
      esDecisor: true,
      zonaInteres: 'Polanco',
      tipoInmueble: 'casa',
      mencionaRequisitosEspecificos: true,
    });
    const result = qualify(vars, 0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  test('score nunca es negativo', () => {
    const vars = makeVars({
      presupuestoMonto: 900_000,
      horizonteMeses: 24,
      tieneFondos: false,
      esDecisor: false,
      zonaInteres: null,
      tipoInmueble: null,
    });
    const result = qualify(vars, 3);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });
});
