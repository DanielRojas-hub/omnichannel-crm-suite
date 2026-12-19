import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import { runAgent } from 'twenty-sdk/logic-function';

import {
  CHAT_CONTACT_ENRICHER_AGENT,
  CHAT_ENRICH_CONTACT_FN,
} from 'src/constants/universal-identifiers';
import { agentText, gateOnResolved } from 'src/logic-functions/handlers/ai/on-resolved';

// Saca de la conversación lo que el CRM debería saber de la persona, y lo deja
// como nota en su ficha.
//
// ES LO QUE MÁS GANA AL CRUZAR LOS DOS PRODUCTOS
// Captain hace esto (`ContactAttributesService`, `ContactNotesService`) y lo
// guarda en el mini-CRM que Chatwoot tuvo que inventarse. Aquí va a la ficha de
// `Person`, que es donde el equipo comercial ya mira todos los días. El mismo
// trabajo del modelo vale mucho más por llegar al sitio correcto.
//
// UNA NOTA, NO CAMPOS
// Rellenar `jobTitle` o `city` sería más vistoso y es la decisión equivocada: un
// modelo leyendo un chat acierta casi siempre, y ese «casi» **pisa un dato bueno
// que alguien metió a mano**, sin que nadie se entere. Una nota aporta lo mismo,
// se revisa igual y no destruye nada. Es la misma línea que traza el rol de la
// app al no poder destruir registros.
const handler = async (event: unknown) => {
  const gate = await gateOnResolved(event);

  if (!gate.ok) return { ok: true, skipped: gate.skipped };

  const { conversation, client } = gate;

  if (!conversation.chatContactId) {
    return { ok: true, skipped: 'la conversación no tiene contacto espejado' };
  }

  const contact = await client.query({
    chatContact: {
      __args: { filter: { id: { eq: conversation.chatContactId } } },
      id: true,
      name: true,
      personId: true,
    },
  });

  const personId = (contact.chatContact as unknown as { personId: string | null } | null)
    ?.personId;

  // Sin persona enlazada la nota no tendría dónde vivir. No es un fallo: hay
  // contactos de canal que nunca llegan a ser nadie en el CRM.
  if (!personId) {
    return { ok: true, skipped: 'el contacto no está enlazado a ninguna persona' };
  }

  const { text: findings, error } = agentText(
    await runAgent({
      agentUniversalIdentifier: CHAT_CONTACT_ENRICHER_AGENT,
      prompt: `Conversación de soporte:\n\n${conversation.transcript}`,
    }),
  );

  if (error !== null) return { ok: false, error };

  if (findings.length === 0 || findings.toUpperCase().startsWith('NADA')) {
    return { ok: true, skipped: 'la conversación no aporta nada del contacto' };
  }

  const title = `De la conversación de chat #${conversation.displayId ?? conversation.id}`;

  const note = await client.mutation({
    createNote: {
      __args: {
        data: {
          title,
          // Se dice de dónde sale y que lo escribió un modelo. Quien lo lea tiene
          // que poder ir a comprobarlo sin preguntar.
          bodyV2: {
            markdown: [
              findings,
              '',
              `_Extraído automáticamente de la conversación de chat #${conversation.displayId ?? ''} al resolverse._`,
            ].join('\n'),
          },
        },
      },
      id: true,
    },
  });

  const noteId = note.createNote?.id;

  if (!noteId) return { ok: false, error: 'the note could not be created' };

  await client.mutation({
    createNoteTarget: {
      __args: { data: { noteId, personId } },
      id: true,
    },
  });

  return { ok: true, conversationId: conversation.id, personId, noteId };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_ENRICH_CONTACT_FN,
  name: 'chat-enrich-contact',
  description:
    'Extracts from a resolved conversation what the CRM should know about the person and leaves it as a note on their record.',
  timeoutSeconds: 120,
  databaseEventTriggerSettings: {
    eventName: 'chatConversation.updated',
    updatedFields: ['status'],
  },
  httpRouteTriggerSettings: {
    path: '/chat/enrich-contact',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
