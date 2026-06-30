/**
 * Demo interactivo por línea de comandos.
 * Uso: npx ts-node src/index.ts
 */
import * as readline from 'readline';
import { startConversation, processMessage } from './conversation/handler';
import { ConversationState } from './types';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function prompt(question: string): Promise<string> {
  return new Promise(resolve => rl.question(question, resolve));
}

async function main() {
  console.log('\n─────────────────────────────────────────');
  console.log('  AGENTE INMOBILIARIO — Demo interactivo  ');
  console.log('─────────────────────────────────────────\n');

  let turn = startConversation();
  let state: ConversationState = turn.newState;
  console.log(`[Agente]: ${turn.agentResponse}\n`);

  const terminalSteps = new Set([
    'calificado', 'tibio', 'frio',
    'descarte_presupuesto', 'derivar_renta',
    'transferencia_humano', 'finalizado',
  ]);

  while (true) {
    const input = await prompt('[Tú]: ');
    if (!input.trim()) continue;

    turn = processMessage(input, state);
    state = turn.newState;

    console.log(`\n[Agente]: ${turn.agentResponse}\n`);

    if (turn.qualification) {
      console.log(
        `[Sistema] Score: ${turn.qualification.score}/100 | ` +
        `Etiqueta: ${turn.qualification.label} | ` +
        `Prioridad: ${turn.qualification.priority}`
      );
      if (turn.qualification.descarteInmediato) {
        console.log(`[Sistema] DESCARTE: ${turn.qualification.motivoDescarte}`);
      }
    }

    if (turn.action) {
      console.log(`[Sistema] Acción → ${turn.action.type}`, JSON.stringify(turn.action.payload));
    }

    console.log('');

    if (terminalSteps.has(state.step)) {
      console.log('─ Conversación finalizada ─');
      break;
    }
  }

  rl.close();
}

main().catch(console.error);
