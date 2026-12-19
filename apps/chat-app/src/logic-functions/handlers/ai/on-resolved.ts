import { CoreApiClient } from 'twenty-client-sdk/core';
import { mirrorStatusOf } from 'src/shared/conversation-status';

import {
  loadConversationForAi,
  type ConversationForAi,
} from 'src/logic-functions/handlers/ai/transcript';

// La puerta común de los agentes de fondo: «esta conversación acaba de
// resolverse y tiene suficiente sustancia como para molestar a un modelo».
//
// POR QUÉ TODOS COMPARTEN ESTA PUERTA
// Los cuatro agentes se disparan con el mismo evento y necesitan las mismas
// comprobaciones. Escribirlas cuatro veces garantiza que dentro de un mes sean
// cuatro comprobaciones distintas.
//
// POR QUÉ HAY UN MÍNIMO DE MENSAJES
// Una conversación de dos líneas —«hola», «ya está resuelto, gracias»— no tiene
// nada que resumir, ni que clasificar, ni que documentar. Llamar al modelo para
// eso cuesta dinero y devuelve ruido que luego alguien tiene que borrar a mano.

export const MIN_MESSAGES_FOR_AI = 4;

export type ResolvedGate =
  | { ok: true; conversation: ConversationForAi; client: CoreApiClient }
  | { ok: false; skipped: string };

type ConversationEvent = {
  name?: string;
  recordId?: string;
  properties?: { updatedFields?: string[] };
};

export const gateOnResolved = async (
  event: unknown,
  { requireStatusChange = true }: { requireStatusChange?: boolean } = {},
): Promise<ResolvedGate> => {
  // El mismo handler entra por dos puertas y **no traen la misma forma**: el
  // disparador de base de datos entrega el evento en la raíz, y la ruta HTTP lo
  // entrega dentro de `body`. Sin desenvolverlo, la ruta de reintento a mano
  // respondía siempre «sin id de conversación», que es un fallo silencioso: dice
  // ok y no hace nada. Es el mismo desdoblamiento que ya resuelve `chatOperation`.
  const raw = (event ?? {}) as { body?: unknown };
  const payload = ((raw.body ?? raw) ?? {}) as ConversationEvent;
  const conversationId = payload.recordId;

  if (typeof conversationId !== 'string' || conversationId.length === 0) {
    return { ok: false, skipped: 'sin id de conversación' };
  }

  // El evento se emite en cada escritura, incluidas las nuestras al espejar un
  // mensaje. Sin este filtro, resolver una conversación con cinco mensajes
  // dispararía el agente cinco veces.
  //
  // Por la ruta HTTP no se exige: si alguien la llama a mano es porque quiere
  // que corra ahora, no porque acabe de cambiar nada.
  const cameFromDatabaseEvent = typeof payload.name === 'string';

  if (requireStatusChange && cameFromDatabaseEvent) {
    const updatedFields = payload.properties?.updatedFields ?? [];

    if (!updatedFields.includes('status')) {
      return { ok: false, skipped: 'el estado no cambió' };
    }
  }

  const client = new CoreApiClient();
  const conversation = await loadConversationForAi(client, conversationId);

  if (conversation === null) {
    return { ok: false, skipped: 'la conversación ya no existe' };
  }

  if (mirrorStatusOf(conversation.status) !== 'RESOLVED') {
    return { ok: false, skipped: `estado ${conversation.status}, no resuelta` };
  }

  if (conversation.messageCount < MIN_MESSAGES_FOR_AI) {
    return {
      ok: false,
      skipped: `solo ${conversation.messageCount} mensajes útiles`,
    };
  }

  return { ok: true, conversation, client };
};

/**
 * Lo que devuelve `runAgent` cuando el formato es texto, sin dar por hecha su
 * forma — y **arrastrando el motivo del fallo**.
 *
 * La primera versión devolvía una cadena vacía cuando el agente fallaba, y las
 * cuatro funciones respondían «el agente no devolvió resumen». Es un mensaje que
 * no distingue entre «no hay proveedor de IA configurado», «el modelo devolvió
 * vacío» y «la clave caducó», que son tres problemas con tres arreglos
 * distintos. Diagnosticar eso desde fuera cuesta una tarde.
 */
export const agentText = (result: unknown): { text: string; error: string | null } => {
  const value = (result ?? {}) as {
    result?: unknown;
    success?: boolean;
    error?: unknown;
  };

  if (value.success === false || typeof value.error === 'string') {
    return {
      text: '',
      error: typeof value.error === 'string' ? value.error : 'el agente falló sin decir por qué',
    };
  }

  const inner = value.result;

  if (typeof inner === 'string') return { text: inner.trim(), error: null };

  if (inner !== null && typeof inner === 'object') {
    for (const key of ['text', 'output', 'content', 'response']) {
      const candidate = (inner as Record<string, unknown>)[key];

      if (typeof candidate === 'string') return { text: candidate.trim(), error: null };
    }
  }

  return { text: '', error: null };
};
