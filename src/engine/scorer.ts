import { LeadVariables, QualificationResult, LeadLabel, LeadPriority, ScoreBreakdown } from '../types';
import { BUDGET, SCORE, SCORING } from '../config/thresholds';

function labelFromScore(score: number): LeadLabel {
  if (score >= SCORE.QUALIFIED_THRESHOLD) return 'CALIFICADO';
  if (score >= SCORE.WARM_THRESHOLD)      return 'TIBIO';
  return 'FRIO';
}

function priorityFromLabel(label: LeadLabel): LeadPriority {
  switch (label) {
    case 'CALIFICADO': return 'ALTA';
    case 'TIBIO':      return 'MEDIA';
    case 'FRIO':       return 'BAJA';
    case 'DESCARTADO': return 'NINGUNA';
  }
}

export function qualify(
  vars: LeadVariables,
  evasiveCount: number
): QualificationResult {

  // ── Descarte inmediato: presupuesto por debajo del mínimo absoluto ─────────
  if (vars.presupuestoMonto !== null && vars.presupuestoMonto < BUDGET.MINIMUM_ABSOLUTE_MXN) {
    return {
      score: 0,
      breakdown: zeroBreakdown(),
      label: 'DESCARTADO',
      priority: 'NINGUNA',
      descarteInmediato: true,
      motivoDescarte: `Presupuesto $${vars.presupuestoMonto.toLocaleString('es-MX')} MXN inferior al mínimo de $${BUDGET.MINIMUM_ABSOLUTE_MXN.toLocaleString('es-MX')} MXN`,
    };
  }

  const breakdown: ScoreBreakdown = {
    presupuesto: 0,
    horizonte: 0,
    fondos: 0,
    decisor: 0,
    señalesNegativas: 0,
    señalesPositivas: 0,
    total: 0,
  };

  // ── Presupuesto ───────────────────────────────────────────────────────────
  if (vars.presupuestoMonto !== null) {
    if (vars.presupuestoMonto >= BUDGET.HIGH_MXN) {
      breakdown.presupuesto = SCORING.BUDGET_HIGH;
    } else if (vars.presupuestoMonto >= BUDGET.MINIMUM_QUALIFIED_MXN) {
      breakdown.presupuesto = SCORING.BUDGET_MEDIUM;
    } else {
      breakdown.presupuesto = SCORING.BUDGET_LOW;
    }
  }

  // ── Horizonte temporal ───────────────────────────────────────────────────
  const months = vars.horizonteMeses ?? 18;
  if (months <= 2) {
    breakdown.horizonte = SCORING.TIMELINE_IMMEDIATE;
  } else if (months <= 6) {
    breakdown.horizonte = SCORING.TIMELINE_SHORT;
  } else if (months <= 12) {
    breakdown.horizonte = SCORING.TIMELINE_MEDIUM;
  } else {
    breakdown.horizonte = SCORING.TIMELINE_LONG;
  }

  // ── Disponibilidad de fondos ─────────────────────────────────────────────
  if (vars.tieneFondos === true) {
    breakdown.fondos = SCORING.FUNDS_AVAILABLE;
  } else if (vars.tieneFondos === false && months <= 6) {
    breakdown.fondos = SCORING.FUNDS_IN_PROCESS;
  } else if (vars.tieneFondos === false) {
    breakdown.fondos = SCORING.FUNDS_NONE;
  }

  // ── Capacidad de decisión ────────────────────────────────────────────────
  breakdown.decisor = vars.esDecisor
    ? SCORING.IS_DECISION_MAKER
    : SCORING.NOT_DECISION_MAKER;

  // ── Señales positivas adicionales ────────────────────────────────────────
  if (vars.zonaInteres !== null) {
    breakdown.señalesPositivas += SCORING.ZONE_DEFINED;
  }
  if (vars.tipoInmueble !== null) {
    breakdown.señalesPositivas += SCORING.PROPERTY_TYPE_DEFINED;
  }
  if (vars.mencionaRequisitosEspecificos) {
    breakdown.señalesPositivas += SCORING.SPECIFIC_REQUIREMENTS;
  }

  // ── Señales negativas ─────────────────────────────────────────────────────
  // evasiveCount se registra en ConversationState; se pasa aquí como parámetro
  if (evasiveCount >= 2) {
    breakdown.señalesNegativas += SCORING.EVASIVE_PATTERN;
  }

  // ── Score final ───────────────────────────────────────────────────────────
  const raw =
    breakdown.presupuesto +
    breakdown.horizonte +
    breakdown.fondos +
    breakdown.decisor +
    breakdown.señalesPositivas +
    breakdown.señalesNegativas;

  breakdown.total = Math.max(0, Math.min(100, raw));

  const label    = labelFromScore(breakdown.total);
  const priority = priorityFromLabel(label);

  return {
    score: breakdown.total,
    breakdown,
    label,
    priority,
    descarteInmediato: false,
  };
}

function zeroBreakdown(): ScoreBreakdown {
  return { presupuesto: 0, horizonte: 0, fondos: 0, decisor: 0, señalesNegativas: 0, señalesPositivas: 0, total: 0 };
}
