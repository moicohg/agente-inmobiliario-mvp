import { ConversationStep, LeadVariables } from '../types';
import { BUDGET } from '../config/thresholds';

const AGENCY_NAME =
  (typeof process !== 'undefined' ? process.env?.AGENCY_NAME : undefined) ?? 'nuestra agencia';
const AGENT_NAME =
  (typeof process !== 'undefined' ? process.env?.AGENT_NAME  : undefined) ?? 'un asesor';

function fmt(n: number): string {
  return n.toLocaleString('es-MX');
}

// Devuelve el mensaje del agente para cada nodo del flujo
export function getResponse(step: ConversationStep, vars: LeadVariables): string {
  switch (step) {

    case 'paso_0':
      return (
        `¡Hola! Soy el asistente virtual de ${AGENCY_NAME}. 🏡\n` +
        `Para ayudarte a encontrar la propiedad ideal, cuéntame: ` +
        `¿buscas comprar o rentar, y cuál es tu presupuesto aproximado?`
      );

    case 'paso_1': {
      const budgetLine = vars.presupuestoMonto
        ? `Con $${fmt(vars.presupuestoMonto)} tenemos buenas opciones. `
        : '';
      return (
        `${budgetLine}¿En qué zona o colonia te interesa? ` +
        `Y si ya sabes, ¿buscas casa, departamento o terreno?`
      );
    }

    case 'paso_2':
      return (
        `¡Genial! Última pregunta para conectarte con ${AGENT_NAME} correcto: ` +
        `¿en cuánto tiempo planeas concretar la compra y ya cuentas con ` +
        `los recursos —crédito aprobado, ahorro propio o financiamiento listo?`
      );

    case 'calificado': {
      const zone = vars.zonaInteres ?? 'tu zona';
      if (vars.citaHorario) {
        return (
          `¡Cita confirmada! 📅 Te esperamos el ${vars.citaHorario}.\n` +
          `Nuestro asesor especialista en ${zone} estará listo para mostrarte ` +
          `las mejores opciones de ${vars.tipoInmueble ?? 'propiedad'}.\n` +
          `¿A qué nombre y número te confirmamos la visita?`
        );
      }
      return (
        `¡Excelente! Tienes todo para avanzar rápido. Voy a conectarte ` +
        `ahora mismo con ${AGENT_NAME}, nuestro especialista en ${zone}.\n` +
        `¿Prefieres que te llame hoy o te envío las opciones disponibles ` +
        `por WhatsApp primero?`
      );
    }

    case 'tibio': {
      const zone = vars.zonaInteres ?? 'tu zona';
      return (
        `Entendido, estás en la etapa de exploración. ¡No hay prisa!\n` +
        `Te comparto opciones en ${zone} que encajan con tu presupuesto ` +
        `para que vayas comparando. ¿A qué número te las mando?`
      );
    }

    case 'frio':
      return (
        `Gracias por tu interés. Cuando estés listo para avanzar con ` +
        `la compra, escríbenos y con gusto te asignamos un asesor. ` +
        `¿Te gustaría recibir nuestro boletín con nuevas propiedades?`
      );

    case 'descarte_presupuesto': {
      const min = fmt(BUDGET.MINIMUM_ABSOLUTE_MXN);
      return (
        `Gracias por compartirlo. Para el tipo de propiedades que manejamos ` +
        `los precios parten desde $${min} MXN. ` +
        `Cuando tu situación financiera cambie, estaremos encantados de ayudarte. ` +
        `¿Te gustaría información sobre programas de financiamiento o crédito?`
      );
    }

    case 'derivar_renta':
      return (
        `Entendido, para rentas te paso con nuestro equipo especializado. ` +
        `¿En qué zona buscas y cuántos cuartos necesitas?`
      );

    case 'transferencia_humano':
      return (
        `Por supuesto, te conecto con uno de nuestros asesores ahora mismo. ` +
        `Un momento, por favor. 🙌`
      );

    case 'aclarar_intencion':
      return (
        `Claro, con gusto te informo. ¿Tienes en mente comprar o rentar ` +
        `en algún plazo cercano, o solo quieres conocer los precios del mercado?`
      );

    case 'insistir_zona':
      return (
        `Entendido. ¿Tienes en mente alguna ciudad o al menos un estado ` +
        `donde quisieras vivir?`
      );

    case 'finalizado':
      return `¡Hasta pronto! Cuando quieras retomar, escríbenos. 👋`;

    default:
      return `Perdona, no logré entender bien tu respuesta. ¿Puedes decirme cuál es tu presupuesto aproximado?`;
  }
}

// Respuesta de reintento cuando falta presupuesto en paso_0
export function getBudgetRetryResponse(): string {
  return (
    `Para poder ayudarte mejor, ¿podrías decirme aproximadamente ` +
    `cuánto tienes disponible para la compra? ` +
    `(Por ejemplo: "tengo 2 millones" o "mi presupuesto es de 3.5 mdp")`
  );
}

// Respuesta de reintento cuando falta zona en paso_1
export function getZoneRetryResponse(): string {
  return (
    `Entendido. ¿Tienes en mente alguna ciudad o colonia? ` +
    `Aunque sea una referencia general nos ayuda a mostrarte opciones relevantes.`
  );
}

// Respuesta de agenda de citas: muestra los 3 horarios disponibles
export function getAgendaResponse(slots: string[]): string {
  const s1 = slots[0] ?? 'Horario por confirmar';
  const s2 = slots[1] ?? 'Horario por confirmar';
  const s3 = slots[2] ?? 'Horario por confirmar';
  return (
    `¡Perfecto! Como parte de nuestro servicio 24/7 te agendamos una visita a la propiedad.\n` +
    `Tenemos estos horarios disponibles:\n\n` +
    `1️⃣  ${s1}\n` +
    `2️⃣  ${s2}\n` +
    `3️⃣  ${s3}\n\n` +
    `¿Cuál te queda mejor? Responde con el número (1, 2 o 3).`
  );
}

// Respuesta cuando el usuario no indicó un horario claro
export function getAgendaRetryResponse(slots: string[]): string {
  const s1 = slots[0] ?? 'Horario por confirmar';
  const s2 = slots[1] ?? 'Horario por confirmar';
  const s3 = slots[2] ?? 'Horario por confirmar';
  return (
    `No logré identificar tu elección. Por favor elige:\n\n` +
    `1️⃣  ${s1}\n` +
    `2️⃣  ${s2}\n` +
    `3️⃣  ${s3}\n\n` +
    `Escribe 1, 2 o 3.`
  );
}
