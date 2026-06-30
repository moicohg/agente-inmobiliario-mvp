export type OperationType = 'compra' | 'renta' | null;
export type PropertyType = 'casa' | 'departamento' | 'terreno' | null;
export type Currency = 'MXN' | 'USD';
export type LeadLabel = 'CALIFICADO' | 'TIBIO' | 'FRIO' | 'DESCARTADO';
export type LeadPriority = 'ALTA' | 'MEDIA' | 'BAJA' | 'NINGUNA';
export type ActionType =
  | 'crear_lead'
  | 'asignar_asesor'
  | 'transferir_humano'
  | 'derivar_renta'
  | 'iniciar_nurturing';

export type ConversationStep =
  | 'paso_0'
  | 'paso_1'
  | 'paso_2'
  | 'aclarar_intencion'
  | 'insistir_zona'
  | 'agenda_cita'
  | 'calificado'
  | 'tibio'
  | 'frio'
  | 'descarte_presupuesto'
  | 'derivar_renta'
  | 'transferencia_humano'
  | 'finalizado';

export interface LeadVariables {
  tipoOperacion: OperationType;
  presupuestoMonto: number | null;
  presupuestoMoneda: Currency;
  zonaInteres: string | null;
  tipoInmueble: PropertyType;
  horizonteMeses: number | null;
  tieneFondos: boolean | null;
  esDecisor: boolean;
  mencionaRequisitosEspecificos: boolean;
  citaHorario: string | null;
}

export interface ConversationState {
  step: ConversationStep;
  variables: LeadVariables;
  retriesCurrentStep: number;
  evasiveCount: number;
  messageHistory: string[];
  citaSlots?: string[];
}

export interface ParsedInput {
  tipoOperacion: OperationType;
  presupuestoMonto: number | null;
  presupuestoMoneda: Currency;
  zonaInteres: string | null;
  tipoInmueble: PropertyType;
  horizonteMeses: number | null;
  tieneFondos: boolean | null;
  esDecisor: boolean;
  mencionaRequisitosEspecificos: boolean;
  solicitaHumano: boolean;
  esIntenciónVaga: boolean;
}

export interface ScoreBreakdown {
  presupuesto: number;
  horizonte: number;
  fondos: number;
  decisor: number;
  señalesNegativas: number;
  señalesPositivas: number;
  total: number;
}

export interface QualificationResult {
  score: number;
  breakdown: ScoreBreakdown;
  label: LeadLabel;
  priority: LeadPriority;
  descarteInmediato: boolean;
  motivoDescarte?: string;
}

export interface AgentAction {
  type: ActionType;
  payload: Record<string, unknown>;
}

export interface ConversationTurn {
  userMessage: string;
  agentResponse: string;
  newState: ConversationState;
  qualification?: QualificationResult;
  action?: AgentAction;
}

export function createInitialState(): ConversationState {
  return {
    step: 'paso_0',
    retriesCurrentStep: 0,
    evasiveCount: 0,
    messageHistory: [],
    variables: {
      tipoOperacion: null,
      presupuestoMonto: null,
      presupuestoMoneda: 'MXN',
      zonaInteres: null,
      tipoInmueble: null,
      horizonteMeses: null,
      tieneFondos: null,
      esDecisor: true,
      mencionaRequisitosEspecificos: false,
      citaHorario: null,
    },
  };
}
