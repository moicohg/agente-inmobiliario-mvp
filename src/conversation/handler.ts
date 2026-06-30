import { ConversationState, ConversationTurn, AgentAction, createInitialState } from '../types';
import { parseUserMessage } from '../parser';
import { qualify } from '../engine/scorer';
import {
  routeFromPaso0,
  routeFromPaso1,
  routeFromPaso2,
  routeFromAclararIntencion,
  routeFromInsistirZona,
  routeFromAgendaCita,
} from '../engine/router';
import {
  getResponse,
  getBudgetRetryResponse,
  getZoneRetryResponse,
  getAgendaResponse,
  getAgendaRetryResponse,
} from './responses';

// Determina la acción CRM según el paso al que llegamos
function buildAction(state: ConversationState): AgentAction | undefined {
  const vars = state.variables;

  switch (state.step) {
    case 'calificado':
      return {
        type: 'crear_lead',
        payload: {
          prioridad: 'ALTA',
          zona: vars.zonaInteres,
          presupuesto: vars.presupuestoMonto,
          tipoInmueble: vars.tipoInmueble,
          horizonteMeses: vars.horizonteMeses,
          tieneFondos: vars.tieneFondos,
          citaHorario: vars.citaHorario,
          asignarAsesor: true,
        },
      };

    case 'tibio':
      return {
        type: 'iniciar_nurturing',
        payload: {
          prioridad: 'MEDIA',
          zona: vars.zonaInteres,
          presupuesto: vars.presupuestoMonto,
          frecuencia: 'semanal',
        },
      };

    case 'frio':
    case 'descarte_presupuesto':
      return {
        type: 'crear_lead',
        payload: {
          prioridad: 'BAJA',
          presupuesto: vars.presupuestoMonto,
          zona: vars.zonaInteres,
          nurturing: false,
        },
      };

    case 'derivar_renta':
      return {
        type: 'derivar_renta',
        payload: { zona: vars.zonaInteres },
      };

    case 'transferencia_humano':
      return {
        type: 'transferir_humano',
        payload: {
          motivo: 'solicitud_usuario',
          contexto: state.messageHistory.join('\n'),
        },
      };

    default:
      return undefined;
  }
}

// ─── Handler principal ────────────────────────────────────────────────────────

export function processMessage(
  userMessage: string,
  state: ConversationState
): ConversationTurn {

  const parsed = parseUserMessage(userMessage);

  // Pasos terminales: no procesar más mensajes
  const terminalSteps = new Set([
    'calificado', 'tibio', 'frio',
    'descarte_presupuesto', 'derivar_renta',
    'transferencia_humano', 'finalizado',
  ]);

  if (terminalSteps.has(state.step)) {
    return {
      userMessage,
      agentResponse: getResponse('finalizado', state.variables),
      newState: { ...state, step: 'finalizado' },
    };
  }

  // Transferencia solicitada en cualquier punto
  if (parsed.solicitaHumano) {
    const newState: ConversationState = {
      ...state,
      step: 'transferencia_humano',
      messageHistory: [...state.messageHistory, userMessage],
    };
    return {
      userMessage,
      agentResponse: getResponse('transferencia_humano', state.variables),
      newState,
      action: buildAction(newState),
    };
  }

  // Enrutamiento según el paso actual
  let routing;
  let qualification;

  switch (state.step) {
    case 'paso_0':
      routing = routeFromPaso0(state, parsed);
      break;

    case 'paso_1':
      routing = routeFromPaso1(state, parsed);
      break;

    case 'paso_2': {
      const updatedVars = {
        ...state.variables,
        horizonteMeses: parsed.horizonteMeses ?? state.variables.horizonteMeses,
        tieneFondos: parsed.tieneFondos ?? state.variables.tieneFondos,
        esDecisor: parsed.esDecisor,
        mencionaRequisitosEspecificos:
          state.variables.mencionaRequisitosEspecificos || parsed.mencionaRequisitosEspecificos,
      };
      const evasive = state.evasiveCount + (parsed.esIntenciónVaga ? 1 : 0);
      qualification = qualify(updatedVars, evasive);
      routing = routeFromPaso2(state, parsed, qualification);
      break;
    }

    case 'aclarar_intencion':
      routing = routeFromAclararIntencion(state, parsed);
      break;

    case 'insistir_zona':
      routing = routeFromInsistirZona(state, parsed);
      break;

    case 'agenda_cita':
      routing = routeFromAgendaCita(state, userMessage);
      break;

    default:
      routing = { nextStep: 'paso_0' as const, mergedState: {} };
  }

  // Construir estado nuevo
  const newState: ConversationState = {
    ...state,
    ...routing.mergedState,
    step: routing.nextStep,
    messageHistory: [...state.messageHistory, userMessage],
  };

  // Obtener respuesta — manejar reintentos con mensajes específicos
  let agentResponse: string;

  if (routing.nextStep === 'paso_0' && newState.retriesCurrentStep === 1) {
    agentResponse = getBudgetRetryResponse();
  } else if (routing.nextStep === 'insistir_zona') {
    agentResponse = getZoneRetryResponse();
  } else if (routing.nextStep === 'agenda_cita') {
    const slots = newState.citaSlots ?? [];
    agentResponse = newState.retriesCurrentStep > 0
      ? getAgendaRetryResponse(slots)
      : getAgendaResponse(slots);
  } else {
    agentResponse = getResponse(routing.nextStep, newState.variables);
  }

  return {
    userMessage,
    agentResponse,
    newState,
    qualification,
    action: buildAction(newState),
  };
}

// ─── Arranque de conversación ─────────────────────────────────────────────────

export function startConversation(): ConversationTurn {
  const state = createInitialState();
  return {
    userMessage: '',
    agentResponse: getResponse('paso_0', state.variables),
    newState: state,
  };
}
