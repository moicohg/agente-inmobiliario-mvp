// Mirror of conversation/filter_rules.yaml — fuente única de verdad para umbrales

export const BUDGET = {
  MINIMUM_ABSOLUTE_MXN: 800_000,    // Descarte inmediato si es menor
  MINIMUM_QUALIFIED_MXN: 1_500_000, // Por debajo → prospecto bajo
  HIGH_MXN: 4_000_000,              // Presupuesto alto

  USD_TO_MXN_RATE: 17.5,            // Actualizar según tipo de cambio vigente
} as const;

export const SCORE = {
  QUALIFIED_THRESHOLD: 70,
  WARM_THRESHOLD: 40,
} as const;

export const SCORING = {
  BUDGET_HIGH: 35,
  BUDGET_MEDIUM: 25,
  BUDGET_LOW: 15,

  TIMELINE_IMMEDIATE: 30,   // ≤ 2 meses
  TIMELINE_SHORT: 20,       // 3–6 meses
  TIMELINE_MEDIUM: 10,      // 7–12 meses
  TIMELINE_LONG: 0,         // > 12 meses

  FUNDS_AVAILABLE: 25,
  FUNDS_IN_PROCESS: 10,     // No tiene pero horizonte ≤ 6 meses
  FUNDS_NONE: -10,

  IS_DECISION_MAKER: 10,
  NOT_DECISION_MAKER: -5,

  VAGUE_PHRASE: -20,
  EVASIVE_PATTERN: -25,     // Se aplica cuando evasiveCount >= 2

  ZONE_DEFINED: 5,
  PROPERTY_TYPE_DEFINED: 5,
  SPECIFIC_REQUIREMENTS: 5,
} as const;

export const FLOW = {
  MAX_RETRIES_PER_STEP: 1,
  MAX_EVASIVE_COUNT: 2,
  SESSION_TIMEOUT_MIN: 30,
} as const;

// Horizontal de compra asignado cuando no se puede determinar
export const UNKNOWN_TIMELINE_MONTHS = 18;
