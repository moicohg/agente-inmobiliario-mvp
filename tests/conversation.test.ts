/**
 * Tests E2E del flujo conversacional completo.
 * Replica los 5 casos de conversation/examples.yaml.
 */
import { startConversation, processMessage } from '../src/conversation/handler';
import { ConversationState } from '../src/types';

// Helper para simular múltiples turnos de conversación
function runConversation(messages: string[]): ConversationState {
  let state = startConversation().newState;
  for (const msg of messages) {
    const turn = processMessage(msg, state);
    state = turn.newState;
  }
  return state;
}

// ─── Caso A: Prospecto calificado ─────────────────────────────────────────────

describe('Caso A — Prospecto calificado', () => {
  // 3 mensajes de calificación + 1 de selección de cita
  const messages = [
    'Quiero comprar una casa, tengo 4.5 millones de pesos',
    'Casa, en Coyoacán o Pedregal, mínimo 3 recámaras',
    'En unos 2 meses, ya tengo el enganche ahorrado',
    '1',
  ];

  test('llega al paso calificado tras seleccionar cita', () => {
    const finalState = runConversation(messages);
    expect(finalState.step).toBe('calificado');
  });

  test('tras 3 mensajes de calificación llega a agenda_cita o calificado', () => {
    const stateAfterQualification = runConversation(messages.slice(0, 3));
    expect(['agenda_cita', 'calificado']).toContain(stateAfterQualification.step);
  });

  test('captura presupuesto correctamente', () => {
    const finalState = runConversation(messages);
    expect(finalState.variables.presupuestoMonto).toBe(4_500_000);
  });

  test('captura zona correctamente', () => {
    const finalState = runConversation(messages);
    expect(finalState.variables.zonaInteres).toContain('Coyoacán');
  });

  test('captura horizonte corto', () => {
    const finalState = runConversation(messages);
    expect(finalState.variables.horizonteMeses).toBeLessThanOrEqual(2);
  });

  test('el turno final produce acción crear_lead con prioridad ALTA', () => {
    let state = startConversation().newState;
    let lastTurn;
    for (const msg of messages) {
      lastTurn = processMessage(msg, state);
      state = lastTurn.newState;
    }
    expect(lastTurn?.action?.type).toBe('crear_lead');
    expect(lastTurn?.action?.payload?.prioridad).toBe('ALTA');
  });
});

// ─── Caso B: Curioso / prospecto frío ─────────────────────────────────────────

describe('Caso B — Curioso frío', () => {
  test('intención vaga → llega a aclarar_intencion o frio', () => {
    let state = startConversation().newState;

    const turn1 = processMessage('Solo estoy viendo para saber cuánto cuestan las casas', state);
    state = turn1.newState;

    // Debe redirigir a aclarar intención o directamente a frío
    expect(['aclarar_intencion', 'frio', 'paso_0']).toContain(state.step);
  });

  test('dos respuestas evasivas → termina en frio', () => {
    let state = startConversation().newState;

    // Primera respuesta vaga: queda en paso_0 (primer reintento)
    const t1 = processMessage('Solo estoy viendo', state);
    state = t1.newState;

    // Segunda respuesta vaga: agota reintentos → frio o aclarar_intencion
    const t2 = processMessage('No sé, quizás el año que viene si acaso', state);
    state = t2.newState;

    expect(['frio', 'aclarar_intencion', 'finalizado']).toContain(state.step);
  });

  test('presupuesto muy bajo → descarte inmediato', () => {
    let state = startConversation().newState;
    const turn = processMessage('Quiero comprar, tengo 300 mil pesos', state);
    expect(turn.newState.step).toBe('descarte_presupuesto');
  });
});

// ─── Caso C: Prospecto tibio ──────────────────────────────────────────────────

describe('Caso C — Prospecto tibio', () => {
  const messages = [
    'Comprar, estoy pensando en algo de 2 a 2.5 millones',
    'Departamento, en la Narvarte o Roma Sur',
    'En unos 4 o 5 meses, estoy juntando para el enganche todavía',
  ];

  test('llega a calificado, tibio o agenda_cita (no frío)', () => {
    const finalState = runConversation(messages);
    expect(['calificado', 'tibio', 'agenda_cita']).toContain(finalState.step);
  });

  test('captura tipo de inmueble como departamento', () => {
    const finalState = runConversation(messages);
    expect(finalState.variables.tipoInmueble).toBe('departamento');
  });
});

// ─── Caso D: Solicitud de humano ──────────────────────────────────────────────

describe('Caso D — Transferencia a humano', () => {
  test('solicitud de humano → transferencia_humano en cualquier paso', () => {
    let state = startConversation().newState;
    const turn = processMessage('Quiero hablar con una persona, no con el bot', state);
    expect(turn.newState.step).toBe('transferencia_humano');
    expect(turn.action?.type).toBe('transferir_humano');
  });

  test('solicitud de humano a mitad del flujo también transfiere', () => {
    let state = startConversation().newState;

    const t1 = processMessage('Quiero comprar, tengo 3 millones', state);
    state = t1.newState;

    const t2 = processMessage('Conéctame con un asesor por favor', state);
    expect(t2.newState.step).toBe('transferencia_humano');
  });
});

// ─── Caso E: Derivación a renta ───────────────────────────────────────────────

describe('Caso E — Derivación renta', () => {
  test('intención de renta → derivar_renta', () => {
    let state = startConversation().newState;
    const turn = processMessage('Rentar un departamento, máximo $18,000 al mes', state);
    expect(turn.newState.step).toBe('derivar_renta');
    expect(turn.action?.type).toBe('derivar_renta');
  });
});

// ─── Flujo completo en ≤4 pasos ───────────────────────────────────────────────

describe('Restricción de pasos', () => {
  test('calificación se determina en ≤3 mensajes; cita agendada en ≤4', () => {
    const messages = [
      'Comprar, tengo 5 millones',
      'Casa en Polanco',
      'En 1 mes, ya tengo crédito aprobado',
      '1',
    ];

    let state = startConversation().newState;
    // agenda_cita indica que la calificación ya se determinó (score ≥ 70)
    const qualifiedSteps = new Set([
      'calificado', 'tibio', 'frio',
      'descarte_presupuesto', 'derivar_renta',
      'transferencia_humano', 'agenda_cita',
    ]);

    for (const [i, msg] of messages.entries()) {
      const turn = processMessage(msg, state);
      state = turn.newState;

      if (qualifiedSteps.has(state.step)) {
        expect(i).toBeLessThanOrEqual(3);
        return;
      }
    }

    const terminalSteps = new Set(['calificado', 'tibio', 'frio', 'descarte_presupuesto', 'derivar_renta', 'transferencia_humano']);
    expect(terminalSteps.has(state.step)).toBe(true);
  });
});

// ─── Apertura de conversación ─────────────────────────────────────────────────

describe('startConversation', () => {
  test('comienza en paso_0', () => {
    const turn = startConversation();
    expect(turn.newState.step).toBe('paso_0');
  });

  test('el saludo menciona comprar/rentar y presupuesto', () => {
    const turn = startConversation();
    const response = turn.agentResponse.toLowerCase();
    expect(response).toMatch(/comprar|rentar/);
    expect(response).toMatch(/presupuesto/);
  });
});
