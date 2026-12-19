import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import { runAgent } from 'twenty-sdk/logic-function';

import {
  CHAT_LABELLER_AGENT,
  CHAT_SUGGEST_LABELS_FN,
} from 'src/constants/universal-identifiers';
import { agentText, gateOnResolved } from 'src/logic-functions/handlers/ai/on-resolved';

// Propone etiquetas para una conversación resuelta. **No las aplica.**
//
// POR QUÉ PROPONE Y NO APLICA
// Dos razones, y la segunda es la que de verdad decide.
//
// La primera es de confianza: una etiqueta mal puesta ensucia la vista que el
// equipo mira cada mañana, y nadie sabría que la puso un modelo.
//
// La segunda es mecánica y no tiene vuelta: `labels` es el campo que el webhook
// de Chatwoot sobrescribe en cada evento con `cached_label_list`. Si escribiéramos
// ahí, el siguiente mensaje de esa conversación borraría la sugerencia sin dejar
// rastro. Por eso van a `suggestedLabels`, que es nuestro y nadie pisa.
//
// Para aplicarlas de verdad está `chat-set-labels`, que escribe en Chatwoot y
// vuelve por el webhook — que es el único camino que no se pierde.
const handler = async (event: unknown) => {
  const gate = await gateOnResolved(event);

  if (!gate.ok) return { ok: true, skipped: gate.skipped };

  const { conversation, client } = gate;

  // Solo las que siguen en Chatwoot: una etiqueta apagada ya no se puede poner,
  // y una fila creada a mano en Twenty (sin `chatwootLabelId`) nunca existió allí.
  const catalogue = await client.query({
    chatLabels: {
      __args: { first: 200, filter: { and: [{ isActive: { eq: true } }, { chatwootLabelId: { is: 'NOT_NULL' } }] } },
      edges: { node: { title: true } },
    },
  });

  // El tipo de `edges` se declara en vez de dejarlo inferir, y no es manía: el
  // cliente generado solo existe DESPUÉS de aplicar la app, así que la primera vez
  // que se despliega en un workspace virgen —CI, siempre— `tsc` corre contra el
  // paquete genérico de npm y estos parámetros quedan implícitamente `any`.
  // Declararlos rompe ese círculo. Ver ESQUEMA §9.
  const edges = (catalogue.chatLabels?.edges ?? []) as {
    node?: { title?: string | null };
  }[];

  const titles = edges
    .map((edge) => edge.node?.title)
    .filter((title): title is string => typeof title === 'string' && title.length > 0);

  if (titles.length === 0) {
    return { ok: true, skipped: 'no hay catálogo de etiquetas' };
  }

  const { text: answer, error } = agentText(
    await runAgent({
      agentUniversalIdentifier: CHAT_LABELLER_AGENT,
      prompt: [
        'Etiquetas disponibles:',
        titles.join(', '),
        '',
        'Conversación:',
        conversation.transcript,
      ].join('\n'),
    }),
  );

  if (error !== null) return { ok: false, error };

  // El modelo devuelve texto libre, así que lo que vuelve se contrasta contra el
  // catálogo en vez de confiarse. Si inventó una, se cae aquí y no llega a la
  // base — que es exactamente lo que el prompt le pide y no siempre cumple.
  const suggested = answer
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .filter((part) => titles.includes(part))
    .slice(0, 2);

  const already = conversation.labels ?? [];
  const novel = suggested.filter((title) => !already.includes(title));

  if (novel.length === 0) {
    return { ok: true, skipped: 'nada que sugerir que no estuviera ya' };
  }

  await client.mutation({
    updateChatConversation: {
      __args: { id: conversation.id, data: { suggestedLabels: novel } },
      id: true,
    },
  });

  return { ok: true, conversationId: conversation.id, sugeridas: novel };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_SUGGEST_LABELS_FN,
  name: 'chat-suggest-labels',
  description:
    'Proposes up to two labels from the catalog for a resolved conversation. It leaves them as a suggestion; applying them is a person’s decision.',
  timeoutSeconds: 120,
  databaseEventTriggerSettings: {
    eventName: 'chatConversation.updated',
    updatedFields: ['status'],
  },
  httpRouteTriggerSettings: {
    path: '/chat/suggest-labels',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
