import { CoreApiClient } from 'twenty-client-sdk/core';
import { mirrorStatusOf } from 'src/shared/conversation-status';

import { toIsoDate, toIsoDateOrNull, toIsoSecondsOrNull } from './dates';
import { resolveAssigneeMemberId } from 'src/logic-functions/handlers/chatwoot/assignee';
import { isExpectedAssignee } from 'src/logic-functions/handlers/chatwoot/assignment-intent';
import { assignedNotice, loadReader } from 'src/logic-functions/handlers/chatwoot/notice-texts';
import { notifyOnce } from 'src/logic-functions/handlers/chatwoot/notify';
import type { OperationContext } from 'src/logic-functions/handlers/chatwoot/operations';
import { onlyChanged } from './diff';
import { toPriority } from './enums';
import type { ConversationPreview } from './preview';
import { findCompanyId } from './link-crm';
import { mirrorContact } from './mirror-contact';
import type { MirroredContact } from './mirror-contact';
import { mirrorInbox } from './mirror-inbox';
import { includingDeleted, isUniqueViolation } from './mirror-shared';
import { mirrorTeam } from './mirror-team';
import type {
  ChatwootContact,
  ChatwootConversation,
  ChatwootInbox,
  ChatwootWebhookEvent,
} from './types';

/**
 * Escribe en el espejo todo lo que el payload traiga de la conversación, y
 * devuelve su id en Twenty.
 *
 * La regla central es **escribir solo lo presente**. Los eventos de Chatwoot son
 * dispares: uno de conversación no incluye el objeto `inbox`, uno de mensaje no
 * incluye `labels`. Si se escribiera `null` por cada campo ausente, cambiar el
 * estado de una conversación le borraría el canal y la bandeja que un evento de
 * mensaje ya había fijado, y quedaría "sin canal" hasta el siguiente mensaje.
 *
 * Las excepciones a esa regla son los campos que **sí** pueden volver a estar
 * vacíos de verdad —asignado, equipo, snooze—, y están marcadas una por una.
 */
export const mirrorConversation = async (
  client: CoreApiClient,
  ctx: OperationContext | null,
  payload: ChatwootWebhookEvent,
  conversation: ChatwootConversation,
  inbox: ChatwootInbox | undefined,
  /**
   * La última línea, cuando el evento que trajo esto **es** un mensaje. Nula en
   * los eventos de conversación, que no traen ninguno: escribirla desde ahí
   * borraría la que ya hay.
   */
  preview: ConversationPreview | null = null,
): Promise<MirrorConversationResult> => {
  const displayId = conversation.id;

  if (!displayId) return null;

  // Dos fases a propósito. La primera pone al día los catálogos —bandeja,
  // contacto, equipo— y arma el `data`; la segunda busca la fila y escribe. Si
  // la escritura choca con el índice único porque otra ejecución creó la fila
  // (#44), solo se repite la segunda: los catálogos no han cambiado en esos
  // milisegundos y volver a consultarlos era pagar doble por cada carrera.
  const prepared = await prepareConversationData(
    client,
    ctx,
    displayId,
    payload,
    conversation,
    inbox,
  );

  return writeConversation(
    client,
    { ...prepared, displayId, payload, conversation, inbox, preview },
    true,
  );
};

/** Lo que devuelve `mirrorConversation` cuando la fila existe pero alguien la borró en el CRM (#29). */
export const CONVERSATION_DELETED = 'deleted' as const;

/** El id en Twenty, `CONVERSATION_DELETED` si se respeta un borrado, o `null` si no había con qué espejar. */
export type MirrorConversationResult = string | typeof CONVERSATION_DELETED | null;

/** La fila de la conversación, borrada o no. `null` si no existe. */
const findConversationRow = async (client: CoreApiClient, displayId: number) => {
  const existing = await client.query({
    chatConversations: {
      __args: {
        filter: {
          and: [{ chatwootConversationId: { eq: displayId } }, includingDeleted],
        },
        first: 1,
      },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          // Se lee aunque no se pinte en ningún sitio: `data` **siempre** lo
          // escribe, así que si no está en la selección `onlyChanged` compara
          // el valor contra `undefined`, concluye que cambió, y **todo webhook
          // de conversación acaba escribiendo**. Es justo lo que esta función
          // existe para evitar. genql no avisa de un campo que falta, igual que
          // no avisa de uno inventado.
          chatwootConversationId: true,
          personId: true,
          companyId: true,
          title: true,
          channel: true,
          inboxName: true,
          status: true,
          contactName: true,
          assigneeName: true,
          assigneeMemberId: true,
          lastMessageAt: true,
          displayId: true,
          priority: true,
          labels: true,
          snoozedUntil: true,
          unreadCount: true,
          firstReplyAt: true,
          waitingSince: true,
          agentLastSeenAt: true,
          // Al revés que los demás: `data` solo los trae, y a nulo, cuando la
          // conversación está resuelta. Sin leerlos, `onlyChanged` compara ese
          // nulo con `undefined`, los da por iguales y el semáforo no se apaga
          // nunca (#132).
          slaState: true,
          slaDueAt: true,
          canReply: true,
          isLive: true,
          lastMessagePreview: true,
          lastMessageIsOutgoing: true,
          lastMessageChatwootId: true,
          customAttributes: true,
          additionalAttributes: true,
          chatInboxId: true,
          chatTeamId: true,
          chatContactId: true,
        },
      },
    },
  });

  return existing.chatConversations?.edges?.[0]?.node ?? null;
};

type PreparedConversation = {
  /** Lo que el evento dice de la conversación, ya traducido a campos del espejo. */
  data: Record<string, unknown>;
  contact: ChatwootContact | undefined;
  mirroredContact: MirroredContact | null;
};

/** Fase 1: catálogos al día y el `data` armado, sin tocar la fila de la conversación. */
const prepareConversationData = async (
  client: CoreApiClient,
  ctx: OperationContext | null,
  displayId: number,
  payload: ChatwootWebhookEvent,
  conversation: ChatwootConversation,
  inbox: ChatwootInbox | undefined,
): Promise<PreparedConversation> => {
  const contact = conversation.meta?.sender ?? payload.sender;

  const data: Record<string, unknown> = {
    chatwootConversationId: displayId,
    displayId,
  };

  const setIfPresent = (key: string, value: unknown) => {
    if (value !== undefined && value !== null && value !== '') {
      data[key] = value;
    }
  };

  const channelHint = conversation.channel ?? inbox?.channel_type;

  // Se guarda el nombre de clase **crudo** a propósito: es lo que Chatwoot dijo.
  // El normalizado —el que sabe si un `Channel::TwilioSms` es WhatsApp— vive en
  // la bandeja, que la reconciliación corrige leyendo `medium`, y la interfaz lo
  // lee por la relación `chatInbox` (#31).
  setIfPresent('channel', channelHint);
  setIfPresent('inboxName', inbox?.name);
  // En MAYÚSCULAS, que es como lo guarda el SELECT (#72).
  setIfPresent('status', mirrorStatusOf(conversation.status));

  // Una resuelta no espera a nadie: el semáforo se apaga en el mismo evento que
  // la resuelve, que es lo que diría `evaluateSla`. Lo demás del SLA sigue
  // siendo cosa del barrido, porque depende del reloj y no de un evento; pero el
  // barrido solo mira lo que sigue abierto, y sin esto una conversación resuelta
  // con el plazo vencido se quedaba en rojo para siempre (#132).
  if (mirrorStatusOf(conversation.status) === 'RESOLVED') {
    data.slaState = null;
    data.slaDueAt = null;
  }
  setIfPresent('contactName', contact?.name?.trim());
  // `lastMessageAt` NO se escribe aquí, y no es un olvido. `payload.created_at`
  // significa dos cosas según el evento: en uno de mensaje es la fecha del
  // mensaje; en uno de conversación el payload **es** la conversación y ese
  // campo es su fecha de creación. Escribirlo en todos los eventos hacía que
  // asignar, etiquetar o resolver una conversación de hace tres días la
  // mandara al fondo de la lista ordenada por actividad (#43). Se escribe más
  // abajo, junto a la vista previa y con su misma guarda: solo desde el
  // mensaje que de verdad es el último.
  setIfPresent('unreadCount', conversation.unread_count);
  // Al segundo a propósito: el webhook lo manda con milisegundos y la API REST
  // sin ellos, y comparar los dos instantes hacía que el campo se reescribiera
  // en cada vuelta (#149, ver `toIsoSecondsOrNull`).
  setIfPresent('firstReplyAt', toIsoSecondsOrNull(conversation.first_reply_created_at));
  setIfPresent('agentLastSeenAt', toIsoDateOrNull(conversation.agent_last_seen_at));

  // `waiting_since` vuelve a vacío, y es la señal de que alguien contestó:
  // Chatwoot lo borra cuando responde un agente y cuando se resuelve, y lo manda
  // como `0` (`nil.to_i`), igual por webhook que por la API. Por `setIfPresent`
  // ese `0` se volvía `null` y se descartaba, así que una vez puesto no se
  // vaciaba nunca: la fila seguía «esperando» debajo de nuestra respuesta, la
  // vista de sin atender la contaba, y el SLA corría hasta vencer (#221). Con la
  // clave, se escribe lo que diga; sin ella, el evento no lo trae y no se toca.
  if (conversation.waiting_since !== undefined) {
    data.waitingSince = toIsoDateOrNull(conversation.waiting_since);
  }
  setIfPresent('customAttributes', conversation.custom_attributes);
  setIfPresent('additionalAttributes', conversation.additional_attributes);

  // `can_reply` es booleano: `false` es un valor legítimo y muy relevante —es la
  // ventana de 24 h cerrada—, así que no puede pasar por setIfPresent.
  //
  // Es la única forma de que vuelva a `true`: el mensaje del cliente que reabre
  // la ventana trae su conversación con `can_reply`. El cierre por tiempo no lo
  // trae nadie; ese lo apunta `recordWindowClosed` cuando un envío lo descubre.
  if (typeof conversation.can_reply === 'boolean') {
    data.canReply = conversation.can_reply;
  }

  // Cualquier evento o listado que trae esta conversación prueba que sigue en
  // Chatwoot. Es lo que cura una marca de «ya no está» puesta de más: vuelve a
  // `true` con el siguiente webhook, sin esperar al barrido (#33). `onlyChanged`
  // hace que solo se escriba cuando estaba apagada.
  data.isLive = true;

  // Prioridad, asignado, equipo y snooze **sí** vuelven a vacío legítimamente:
  // se quita una prioridad, se desasigna, se despierta una conversación. La
  // diferencia con canal o bandeja es que ahí el vacío significa "el evento no
  // lo trae", y aquí significa "ya no lo tiene".
  if (conversation.priority !== undefined) {
    data.priority = toPriority(conversation.priority);
  }

  if (conversation.snoozed_until !== undefined) {
    data.snoozedUntil = toIsoDateOrNull(conversation.snoozed_until);
  }

  if (conversation.meta?.assignee !== undefined) {
    data.assigneeName = conversation.meta.assignee?.name ?? null;

    const chatwootAssigneeId = conversation.meta.assignee?.id;

    if (!chatwootAssigneeId) {
      // Se desasignó: vacío legítimo, igual que priority/snoozedUntil más abajo.
      data.assigneeMemberId = null;
    } else if (ctx) {
      // Puede resolver a null si no hay match — también legítimo, no un error.
      data.assigneeMemberId = await resolveAssigneeMemberId(
        ctx,
        client,
        chatwootAssigneeId,
      );
    }
    // Si `ctx` es null (no se pudo abrir sesión de Chatwoot), no se toca el
    // campo: un fallo transitorio de sesión no debe borrar un valor ya resuelto.
  }

  if (conversation.labels !== undefined) {
    data.labels = conversation.labels ?? [];
  }

  const [chatInboxId, mirroredContact] = await Promise.all([
    inbox?.id || conversation.inbox_id
      ? mirrorInbox(
          client,
          { id: inbox?.id ?? conversation.inbox_id, name: inbox?.name },
          channelHint,
        )
      : Promise.resolve(null),
    mirrorContact(client, contact),
  ]);

  if (chatInboxId) data.chatInboxId = chatInboxId;

  if (conversation.meta?.team !== undefined) {
    data.chatTeamId = await mirrorTeam(client, conversation.meta.team);
  }

  if (mirroredContact) data.chatContactId = mirroredContact.chatContactId;

  return { data, contact, mirroredContact };
};

type WriteInput = PreparedConversation & {
  displayId: number;
  payload: ChatwootWebhookEvent;
  conversation: ChatwootConversation;
  inbox: ChatwootInbox | undefined;
  preview: ConversationPreview | null;
};

/**
 * Fase 2: busca la fila y escribe —actualiza o crea—.
 *
 * `retryOnRace`: si al chocar con el índice único al crear se vuelve a intentar
 * por el camino de «ya existía». Una sola vez: la segunda vuelta encuentra la
 * fila que creó la otra ejecución, y si no la encuentra el problema es otro.
 */
const writeConversation = async (
  client: CoreApiClient,
  input: WriteInput,
  retryOnRace: boolean,
): Promise<MirrorConversationResult> => {
  const { displayId, contact, mirroredContact, inbox, payload, conversation, preview } = input;
  // Copia por intento: de aquí en adelante `data` se completa según lo que se
  // encuentre —enlace al CRM, vista previa, fecha—, y el reintento tiene que
  // partir de lo que dijo el evento, no de lo que decidió la vuelta anterior.
  const data: Record<string, unknown> = { ...input.data };

  const node = await findConversationRow(client, displayId);

  // Borrada en el CRM: se respeta. No se actualiza, no se recrea, y el llamante
  // sabe que no debe colgar mensajes de ella (#29). El contacto y la bandeja de
  // arriba sí se pusieron al día: son catálogos, no lo que alguien borró.
  if (node?.deletedAt) return CONVERSATION_DELETED;

  // El enlace al CRM se completa mientras siga vacío, no solo al crear. Antes se
  // resolvía una única vez y una persona dada de alta después quedaba huérfana
  // para siempre; ahora que el contacto tiene id estable, reintentarlo es barato.
  const personId = node?.personId ?? mirroredContact?.personId ?? null;

  if (personId && !node?.personId) data.personId = personId;

  if (!node?.companyId) {
    const companyId = await findCompanyId(client, contact, personId);

    if (companyId) data.companyId = companyId;
  }

  if (inbox?.name || !node) {
    data.title = `${contact?.name?.trim() ?? 'Sin nombre'}${
      inbox?.name ? ` · ${inbox.name}` : ''
    }`;
  }

  // La última línea solo la reescribe el mensaje que de verdad es el último.
  //
  // Sin esta guarda, un `message_updated` de hace una hora —el acuse de entrega
  // de un mensaje viejo, que es el evento más frecuente de todos— pondría su
  // contenido como vista previa y la fila retrocedería en el tiempo. Se compara
  // por id y no por fecha porque `lastMessageAt` se reescribe en este mismo
  // objeto unas líneas más arriba, así que ya no sirve de referencia.
  //
  // `>=` y no `>`: el propio mensaje reciente llega dos veces —`message_created`
  // y después uno o más `message_updated`— y la segunda tiene que poder corregir
  // un borrado o una edición.
  // El cliente tipa los escalares de la selección como `{}`, así que el id se
  // estrecha a mano antes de compararlo. Es lo mismo que hace el resto del
  // fichero con los campos que lee del nodo.
  const previousMessageId =
    typeof node?.lastMessageChatwootId === 'number'
      ? node.lastMessageChatwootId
      : null;

  // Y el mismo mensaje no puede cambiar una vista previa que dice algo por una
  // que no dice nada. Un `message_updated` sin `attachments` sobre una nota de
  // voz —el payload no trae el adjunto, el mensaje sí lo tiene— convertía
  // «Nota de voz» en «Sin contenido» hasta el barrido siguiente (#34). Un borrado
  // o una edición de verdad siguen pasando: «Mensaje borrado» y un texto nuevo no
  // son relleno.
  const previousPreview =
    typeof node?.lastMessagePreview === 'string' ? node.lastMessagePreview.trim() : '';
  const writesPreview =
    preview !== null &&
    (previousMessageId === null ||
      preview.chatwootMessageId > previousMessageId ||
      (preview.chatwootMessageId === previousMessageId &&
        !(preview.isPlaceholder && previousPreview !== '')));

  if (preview && writesPreview) {
    data.lastMessagePreview = preview.text;
    data.lastMessageIsOutgoing = preview.isOutgoing;
    data.lastMessageChatwootId = preview.chatwootMessageId;
    // Aquí `payload` es el mensaje, así que `created_at` es su fecha. Y por la
    // guarda de arriba es además el más reciente: un `message_updated` de un
    // mensaje viejo —el acuse de entrega de hace una hora— no retrocede la
    // fila igual que no le cambia la vista previa.
    data.lastMessageAt = toIsoDate(payload.created_at);
  } else if (!node) {
    // Una conversación que nace sin mensaje a la vista —un `conversation_created`
    // que llega antes que su `message_created`, o el barrido reponiendo una
    // vacía— necesita una fecha para ordenarse. `last_activity_at` es lo que
    // Chatwoot mantiene al día; la creación de la conversación es el último
    // recurso, y es lo que valía antes para todo.
    data.lastMessageAt =
      toIsoDateOrNull(conversation.last_activity_at) ?? toIsoDate(payload.created_at);
  }

  if (node) {
    // Solo lo que cambió: Twenty apunta en el timeline cada campo presente en el
    // update, con lo que reescribir valores idénticos llena el historial de
    // entradas vacías y esconde lo que sí pasó.
    const changes = onlyChanged(data, node as Record<string, unknown>);

    if (Object.keys(changes).length === 0) return node.id;

    // Cuándo cambió el estado: se escribe solo cuando `onlyChanged` acaba de
    // decidir que el estado es otro. El campo existía y nadie lo escribía (#50).
    // Es la hora de recepción y no la del evento, porque el payload de
    // conversación no trae la hora del cambio: `updated_at` es un flotante de
    // toda la fila, y `created_at` es la creación.
    if ('status' in changes) {
      changes.statusChangedAt = new Date().toISOString();
    }

    await client.mutation({
      updateChatConversation: {
        __args: { id: node.id, data: changes },
        id: true,
      },
    });

    // Aviso de asignación: es el único de los ocho tipos de Chatwoot que se
    // puede reconstruir con lo que el webhook trae. Los demás
    // —menciones, mensajes en conversaciones participadas— viajan solo por
    // ActionCable, que el sandbox no puede consumir.
    //
    // Se comprueba contra `changes` y no contra `data`: `onlyChanged` acaba de
    // decidir que el asignado es distinto del que había, así que reasignar a la
    // misma persona no avisa. Sin eso, cada webhook de una conversación asignada
    // generaría un aviso.
    //
    // Y no se avisa de lo que hizo la propia app (#222): quien se la asigna a sí
    // mismo, o la vuelta de reabrir —Chatwoot se la da a quien reabre y la app
    // se la devuelve a quien la tenía—. La operación lo dejó apuntado.
    if (
      typeof changes.assigneeName === 'string' &&
      changes.assigneeName.length > 0 &&
      !(await isExpectedAssignee(displayId, conversation.meta?.assignee?.id ?? null))
    ) {
      const recipient = (data.assigneeMemberId as string | null | undefined) ?? null;

      await notifyOnce(client, {
        kind: 'ASSIGNED',
        conversationId: node.id,
        workspaceMemberId: recipient,
        // En el idioma de quien lo recibe (#236).
        ...assignedNotice(await loadReader(client, recipient), {
          assigneeName: changes.assigneeName,
          title: (changes.title as string | undefined) ?? node.title,
        }),
      });
    }

    return node.id;
  }

  try {
    const created = await client.mutation({
      createChatConversation: {
        __args: { data },
        id: true,
      },
    });

    return created.createChatConversation?.id ?? null;
  } catch (caught) {
    // La carrera de #44: `conversation_created` y `message_created` de una
    // conversación nueva llegan casi a la vez, los dos consultan, ninguno
    // encuentra la fila, y el segundo en insertar choca con el índice único.
    //
    // Se vuelve a empezar y no se «actualiza lo que hay»: `title`, la vista
    // previa y `lastMessageAt` se decidieron aquí creyendo que no había fila,
    // y aplicarlos sobre la que creó la otra ejecución podría retroceder su
    // vista previa. La segunda vuelta encuentra la fila y toma el camino de
    // «ya existía», con todas sus guardas.
    if (!isUniqueViolation(caught) || !retryOnRace) throw caught;

    return writeConversation(client, input, false);
  }
};
