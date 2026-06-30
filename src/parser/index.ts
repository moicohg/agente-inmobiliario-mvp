import { ParsedInput } from '../types';
import { extractBudget } from './budget';
import { extractZone } from './zone';
import {
  extractOperationType,
  extractPropertyType,
  extractTimeline,
  extractFundsStatus,
  extractIsDecisionMaker,
  detectVagueIntent,
  detectHumanRequest,
  detectSpecificRequirements,
} from './intent';

export function parseUserMessage(text: string): ParsedInput {
  const budget = extractBudget(text);
  const timeline = extractTimeline(text);

  return {
    tipoOperacion:                extractOperationType(text),
    presupuestoMonto:             budget.amount,
    presupuestoMoneda:            budget.currency,
    zonaInteres:                  extractZone(text),
    tipoInmueble:                 extractPropertyType(text),
    horizonteMeses:               timeline.months,
    tieneFondos:                  extractFundsStatus(text),
    esDecisor:                    extractIsDecisionMaker(text),
    mencionaRequisitosEspecificos: detectSpecificRequirements(text),
    solicitaHumano:               detectHumanRequest(text),
    esIntenciónVaga:              detectVagueIntent(text) || timeline.isVague,
  };
}
