import { ConversationState, ConversationStep, ParsedInput, QualificationResult } from '../types';
import { BUDGET, FLOW, SCORE } from '../config/thresholds';
import { generateSlots, parseSlotSelection } from '../scheduler/appointmentScheduler';

interface RoutingDecision {
  nextStep: ConversationStep;
  mergedState: Partial<ConversationState>;
}

// ─── Paso 0: saludo + tipo_operacion + presupuesto ────────────────────────────
export function routeFromPaso0(
  state: ConversationState,
  parsed: ParsedInput
): RoutingDecision {

  // Solicitud de humano → transferencia inmediata
  if (parsed.solicitaHumano) {
    return { nextStep: 'transferencia_humano', mergedState: {} };
  }

  // Renta → derivar a flujo específico
  if (parsed.tipoOperacion === 'renta') {
    return {
      nextStep: 'derivar_renta',
      mergedState: { variables: { ...state.variables, tipoOperacion: 'renta' } },
    };
  }

  // Presupuesto capturado y por debajo del mínimo absoluto → descarte inmediato
  if (parsed.presupuestoMonto !== null && parsed.presupuestoMonto < BUDGET.MINIMUM_ABSOLUTE_MXN) {
    return {
      nextStep: 'descarte_presupuesto',
      mergedState: {
        variables: {
          ...state.variables,
          tipoOperacion: parsed.tipoOperacion ?? state.variables.tipoOperacion,
          presupuestoMonto: parsed.presupuestoMonto,
        },
      },
    };
  }

  // Intención vaga o sin presupuesto y ya usamos el reintento → aclarar
  const noBudget = parsed.presupuestoMonto === null;
  const noIntent = parsed.tipoOperacion === null;

  if ((noBudget || noIntent) && state.retriesCurrentStep >= FLOW.MAX_RETRIES_PER_STEP) {
    return {
      nextStep: parsed.esIntenciónVaga ? 'frio' : 'aclarar_intencion',
      mergedState: {},
    };
  }

  if (noBudget || noIntent) {
    return {
      nextStep: 'paso_0',  // mismo paso, reintento
      mergedState: {
        retriesCurrentStep: state.retriesCurrentStep + 1,
        evasiveCount: state.evasiveCount + (parsed.esIntenciónVaga ? 1 : 0),
        variables: {
          ...state.variables,
          tipoOperacion: parsed.tipoOperacion ?? state.variables.tipoOperacion,
          presupuestoMonto: parsed.presupuestoMonto ?? state.variables.presupuestoMonto,
        },
      },
    };
  }

  // Todo bien → avanzar a zona
  return {
    nextStep: 'paso_1',
    mergedState: {
      retriesCurrentStep: 0,
      evasiveCount: state.evasiveCount + (parsed.esIntenciónVaga ? 1 : 0),
      variables: {
        ...state.variables,
        tipoOperacion: parsed.tipoOperacion,
        presupuestoMonto: parsed.presupuestoMonto,
        presupuestoMoneda: parsed.presupuestoMoneda,
      },
    },
  };
}

// ─── Paso 1: zona + tipo de inmueble ─────────────────────────────────────────
export function routeFromPaso1(
  state: ConversationState,
  parsed: ParsedInput
): RoutingDecision {

  if (parsed.solicitaHumano) {
    return { nextStep: 'transferencia_humano', mergedState: {} };
  }

  const zone = parsed.zonaInteres ?? state.variables.zonaInteres;

  if (!zone && state.retriesCurrentStep >= FLOW.MAX_RETRIES_PER_STEP) {
    return { nextStep: 'frio', mergedState: {} };
  }

  if (!zone) {
    return {
      nextStep: 'insistir_zona',
      mergedState: {
        retriesCurrentStep: state.retriesCurrentStep + 1,
        variables: {
          ...state.variables,
          tipoInmueble: parsed.tipoInmueble ?? state.variables.tipoInmueble,
        },
      },
    };
  }

  return {
    nextStep: 'paso_2',
    mergedState: {
      retriesCurrentStep: 0,
      variables: {
        ...state.variables,
        zonaInteres: zone,
        tipoInmueble: parsed.tipoInmueble ?? state.variables.tipoInmueble,
        mencionaRequisitosEspecificos:
          state.variables.mencionaRequisitosEspecificos || parsed.mencionaRequisitosEspecificos,
      },
    },
  };
}

// ─── Paso 2: calificación (horizonte + fondos) ────────────────────────────────
export function routeFromPaso2(
  state: ConversationState,
  parsed: ParsedInput,
  qualification: QualificationResult
): RoutingDecision {

  if (parsed.solicitaHumano) {
    return { nextStep: 'transferencia_humano', mergedState: {} };
  }

  if (qualification.descarteInmediato) {
    return { nextStep: 'descarte_presupuesto', mergedState: {} };
  }

  const updatedVars = {
    ...state.variables,
    horizonteMeses: parsed.horizonteMeses ?? state.variables.horizonteMeses,
    tieneFondos: parsed.tieneFondos ?? state.variables.tieneFondos,
    esDecisor: parsed.esDecisor,
    mencionaRequisitosEspecificos:
      state.variables.mencionaRequisitosEspecificos || parsed.mencionaRequisitosEspecificos,
  };

  if (qualification.score >= SCORE.QUALIFIED_THRESHOLD) {
    return {
      nextStep: 'agenda_cita',
      mergedState: {
        retriesCurrentStep: 0,
        citaSlots: generateSlots(),
        variables: updatedVars,
      },
    };
  }

  const nextStep: ConversationStep =
    qualification.score >= SCORE.WARM_THRESHOLD ? 'tibio' : 'frio';

  return {
    nextStep,
    mergedState: { variables: updatedVars },
  };
}

// ─── Nodo de aclarar intención (mini-seguimiento tras intención vaga) ─────────
export function routeFromAclararIntencion(
  state: ConversationState,
  parsed: ParsedInput
): RoutingDecision {

  if (parsed.tipoOperacion === 'compra' && parsed.presupuestoMonto !== null) {
    return {
      nextStep: 'paso_1',
      mergedState: {
        retriesCurrentStep: 0,
        variables: {
          ...state.variables,
          tipoOperacion: 'compra',
          presupuestoMonto: parsed.presupuestoMonto,
        },
      },
    };
  }

  if (parsed.tipoOperacion === 'renta') {
    return { nextStep: 'derivar_renta', mergedState: {} };
  }

  if (parsed.esIntenciónVaga || parsed.tipoOperacion === null) {
    return { nextStep: 'frio', mergedState: {} };
  }

  return {
    nextStep: 'paso_0',
    mergedState: { retriesCurrentStep: 0 },
  };
}

// ─── Nodo de agenda de citas ──────────────────────────────────────────────────
export function routeFromAgendaCita(
  state: ConversationState,
  userMessage: string
): RoutingDecision {
  const slots = state.citaSlots ?? [];
  const selected = parseSlotSelection(userMessage, slots);

  if (selected) {
    return {
      nextStep: 'calificado',
      mergedState: {
        variables: { ...state.variables, citaHorario: selected },
      },
    };
  }

  // Tras agotar reintentos, avanzar como calificado sin horario específico
  if (state.retriesCurrentStep >= FLOW.MAX_RETRIES_PER_STEP) {
    return { nextStep: 'calificado', mergedState: {} };
  }

  return {
    nextStep: 'agenda_cita',
    mergedState: { retriesCurrentStep: state.retriesCurrentStep + 1 },
  };
}

// ─── Nodo de insistir zona ────────────────────────────────────────────────────
export function routeFromInsistirZona(
  state: ConversationState,
  parsed: ParsedInput
): RoutingDecision {

  const zone = parsed.zonaInteres;

  if (!zone) {
    return { nextStep: 'frio', mergedState: {} };
  }

  return {
    nextStep: 'paso_2',
    mergedState: {
      retriesCurrentStep: 0,
      variables: { ...state.variables, zonaInteres: zone },
    },
  };
}
