import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import { enqueueJob, kv } from 'twenty-sdk/logic-function';
import type { LogicFunctionExecutionContext, RoutePayload } from 'twenty-sdk/logic-function';

import { accountSecretKey } from 'src/logic-functions/chatwoot-register-account.logic-function';
import { syncMessageDelivery } from 'src/logic-functions/handlers/chatwoot/delivery';
import { isFailure, openSession } from 'src/logic-functions/handlers/chatwoot/client';
import type { OperationContext } from 'src/logic-functions/handlers/chatwoot/operations';
import { mirrorContact } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-contact';
import {
  CONVERSATION_DELETED,
  mirrorConversation,
} from 'src/logic-functions/handlers/chatwoot-webhook/mirror-conversation';
import { previewOf } from 'src/logic-functions/handlers/chatwoot-webhook/preview';
import { mirrorMessage } from 'src/logic-functions/handlers/chatwoot-webhook/mirror-message';
import {
  signatureHeadersLookValid,
  signatureIsValid,
} from 'src/logic-functions/handlers/chatwoot-webhook/signature';
import type {
  ChatwootContactEvent,
  ChatwootConversation,
  ChatwootConversationEvent,
  ChatwootWebhookEvent,
} from 'src/logic-functions/handlers/chatwoot-webhook/types';

import { CHAT_ACTIVITY_BACKFILL_FN, WEBHOOK_LOGIC_FUNCTION, accountIdKey } from 'src/constants/universal-identifiers';
import {
  ACTIVITY_BACKFILL_DELAY_MS,
  activityBackfillJobId,
} from 'src/logic-functions/handlers/chatwoot-webhook/activity-backfill';
import { isWebhookEvent } from 'src/constants/webhook-events';
import { accountMismatch } from 'src/logic-functions/handlers/chatwoot-webhook/account-guard';

// Receptor de los webhooks de Chatwoot.
//
// Vive acá y no en un servicio aparte por una razón concreta: una logic function
// corre dentro de Twenty con el rol de la app, así que puede escribir registros
// sin necesitar una API key de Twenty. Un servicio externo necesitaría una, y
// esa credencial habría que crearla, rotarla y custodiarla.
//
// El contenido lo escribe quien conversa: es dato, nunca instrucción.



const receive = async (
  event: RoutePayload,
  _context: LogicFunctionExecutionContext,
) => {
  const payload = (event.body ?? {}) as ChatwootWebhookEvent;

  // Lo que se puede rechazar sin tocar la base se rechaza antes de tocarla:
  // leer el secreto es una consulta a Postgres, y esta ruta no lleva
  // autenticación. Sin esta criba, cada petición basura costaba una (#48).
  const headers = signatureHeadersLookValid(
    event.headers['x-chatwoot-signature'],
    event.headers['x-chatwoot-timestamp'],
  );

  if (!headers.ok) return { ok: false, error: headers.error };

  // Cada cuenta de Chatwoot firma con su propio secreto, porque Chatwoot lo
  // genera al crear el webhook y no acepta uno nuestro. La variable de entorno
  // queda para una cuenta adoptada sin secreto guardado (`register-account` sin
  // `webhookSecret`); un workspace sin aprovisionar se rechaza más abajo aunque
  // la firma cuadre (#42).
  //
  // La cuenta del workspace se lee en la misma ida: hace falta para lo de más
  // abajo y no cuesta una consulta más.
  const accountId = payload.account?.id;
  const [ownSecret, ownAccountId] = await Promise.all([
    accountId
      ? kv.get<string>(accountSecretKey(accountId), { scope: 'WORKSPACE' })
      : Promise.resolve(null),
    kv.get<number>(accountIdKey, { scope: 'WORKSPACE' }),
  ]);
  const secret = ownSecret ?? process.env.CHATWOOT_WEBHOOK_SECRET;

  if (!secret) {
    return { ok: false, error: 'no webhook secret for this account' };
  }

  const rawBody = event.rawBody ?? JSON.stringify(event.body ?? {});

  if (
    !signatureIsValid(
      rawBody,
      event.headers['x-chatwoot-signature'],
      event.headers['x-chatwoot-timestamp'],
      secret,
    )
  ) {
    return { ok: false, error: 'invalid signature' };
  }

  // La cuenta del payload tiene que ser la de este workspace (#48), y un workspace
  // sin aprovisionar no acepta nada: hasta #42 se saltaba el cruce y espejaba
  // cualquier evento firmado con el secreto del entorno. Va después de la firma,
  // para que una petición sin firmar no sepa si el workspace está aprovisionado.
  const mismatch = accountMismatch(ownAccountId, accountId);

  if (mismatch) return { ok: false, error: mismatch };

  if (!isWebhookEvent(payload.event)) {
    // Explícito y no silencioso: si mañana alguien suscribe un evento nuevo en
    // Chatwoot, la respuesta dice que llegó y que aquí no se hizo nada.
    return { ok: true, skipped: `evento no manejado: ${payload.event ?? '—'}` };
  }

  const client = new CoreApiClient();

  // Sesión mínima de Chatwoot, solo para resolver el asignado contra
  // `/agents` en `mirrorConversation`. No se usa `prepare()`/el token por
  // miembro: no hay "miembro que actúa" en un webhook entrante, así que el
  // token compartido alcanza. Si la sesión no se puede abrir, `mirrorConversation`
  // simplemente no toca el campo de asignado — ver su propio comentario.
  const session = await openSession();
  const chatwootCtx: OperationContext | null = isFailure(session)
    ? null
    : {
        session,
        token: session.token,
        perMember: false,
        // No hay miembro que actúe: esto lo dispara Chatwoot, no una persona.
        workspaceMemberId: null,
      };

  switch (payload.event) {
    // Los eventos de contacto no traen conversación: `Contact#webhook_data` va
    // en la raíz del payload. Antes se descartaban con "sin conversación", que
    // es justamente por lo que un contacto renombrado en Chatwoot no llegaba
    // nunca al CRM.
    case 'contact_created':
    case 'contact_updated': {
      const contactEvent = payload as ChatwootContactEvent;
      const mirrored = await mirrorContact(client, {
        id: contactEvent.id,
        name: contactEvent.name,
        email: contactEvent.email,
        phone_number: contactEvent.phone_number,
        identifier: contactEvent.identifier,
        custom_attributes: contactEvent.custom_attributes,
        additional_attributes: contactEvent.additional_attributes,
      });

      return mirrored
        ? { ok: true, chatContactId: mirrored.chatContactId }
        : { ok: true, skipped: 'contacto sin id' };
    }

    case 'conversation_created':
    case 'conversation_updated':
    case 'conversation_status_changed': {
      // En estos eventos el payload **es** la conversación.
      const conversation = payload as ChatwootConversationEvent;
      const chatConversationId = await mirrorConversation(
        client,
        chatwootCtx,
        payload,
        conversation,
        payload.inbox,
      );

      // Alguien la borró en el CRM y se respeta (#29): ni se resucita ni se
      // duplica. No es un error, así que Chatwoot recibe su 200.
      if (chatConversationId === CONVERSATION_DELETED) {
        return { ok: true, skipped: 'la conversación está borrada en el CRM' };
      }

      // Un cambio trae líneas de actividad que Chatwoot no manda por webhook
      // (#238): se van a buscar unos segundos después. Si no se puede encolar,
      // las trae el barrido de los quince minutos, como antes.
      if (chatConversationId && payload.event !== 'conversation_created' && typeof conversation.id === 'number') {
        await enqueueJob({
          logicFunctionUniversalIdentifier: CHAT_ACTIVITY_BACKFILL_FN,
          payload: { conversationId: conversation.id },
          delayMs: ACTIVITY_BACKFILL_DELAY_MS,
          jobId: activityBackfillJobId(conversation.id, Date.now()),
        }).catch(() => undefined);
      }

      return chatConversationId
        ? { ok: true, chatConversationId }
        : { ok: false, error: 'the conversation could not be mirrored' };
    }

    case 'message_created':
    case 'message_updated': {
      // En estos, la conversación viene anidada y trae el payload completo del
      // presenter, así que el espejo se enriquece igual que con un evento de
      // conversación.
      const conversation: ChatwootConversation | undefined =
        payload.conversation;

      if (!conversation?.id) {
        return { ok: true, skipped: 'mensaje sin conversación' };
      }

      const chatConversationId = await mirrorConversation(
        client,
        chatwootCtx,
        payload,
        conversation,
        payload.inbox,
        // En estos eventos el payload raíz **es** el mensaje, así que la última
        // línea de la conversación se calcula aquí y viaja con el resto en la
        // misma escritura. Un update aparte dejaría una entrada de timeline por
        // cada mensaje, que es justo lo que `onlyChanged` existe para evitar.
        previewOf(payload),
      );

      if (chatConversationId === CONVERSATION_DELETED) {
        return { ok: true, skipped: 'la conversación está borrada en el CRM' };
      }

      if (!chatConversationId) {
        return { ok: false, error: 'the conversation could not be mirrored' };
      }

      const message = await mirrorMessage(client, payload, chatConversationId);

      if (message?.deleted) {
        return { ok: true, chatConversationId, skipped: 'el mensaje está borrado en el CRM' };
      }

      // El estado de entrega, que es lo único del mensaje que este webhook no
      // trae. Chatwoot avisa del cambio pero no dice cuál es, así que la señal
      // que se usa es indirecta: un `message_updated` que **no cambió nada** de
      // lo que el espejo guarda es, casi siempre, un cambio de estado.
      //
      // Con una excepción, y es la que importa: cuando el envío **falla**, el
      // aviso trae `external_error` dentro de `content_attributes`, que sí se
      // espeja. Ese evento cambia algo de verdad, así que la regla de arriba lo
      // descartaba precisamente en el caso donde el estado hace más falta —el
      // espejo se quedaba con el texto del error y el estado en `SENT`, que es
      // incoherente— hasta que pasaba el barrido de los quince minutos. Lo mismo
      // al revés: un reintento con éxito **borra** ese campo, y también hay que
      // ir a mirar. `deliveryHint` cubre las dos.
      //
      // Fuera de eso, un `message_created` siempre escribe y un `message_updated`
      // con cambios reales ya trajo lo que tenía que traer. En reposo, cero
      // llamadas a Chatwoot.
      const delivery =
        payload.event === 'message_updated' &&
        message &&
        !message.created &&
        (!message.changed || message.deliveryHint) &&
        payload.id
          ? await syncMessageDelivery(client, conversation.id, payload.id).catch(
              // Fallo blando a propósito: que no se pueda leer el estado no
              // puede tumbar el espejado del mensaje, que es lo importante. Lo
              // que se pierda aquí lo recoge el barrido de `chat-reconcile`.
              (caught: unknown) => ({
                updated: false,
                reason: caught instanceof Error ? caught.message : 'falló la lectura',
              }),
            )
          : null;

      return {
        ok: true,
        chatConversationId,
        message: message
          ? message.created
            ? 'creado'
            : 'actualizado'
          : 'sin id',
        ...(delivery
          ? { delivery: delivery.updated ? 'actualizado' : (delivery.reason ?? 'sin cambios') }
          : {}),
      };
    }

    // NO ES DECORATIVO: ES LO QUE OBLIGA A COMPLETAR EL PAR
    //
    // Suscribir un evento y no atenderlo aquí no rompe nada visible: el `switch`
    // se cae por el final, la función devuelve `undefined`, y Chatwoot recibe un
    // 200. El dato no llega al espejo y **nadie se entera**. Compartir la lista
    // con el aprovisionamiento evita que las suscripciones diverjan, pero no
    // obliga a escribir el `case`.
    //
    // Esto sí: si alguien añade un evento a `WEBHOOK_EVENTS`, deja de ser
    // asignable a `never` y el typecheck se cae aquí, señalando el fichero donde
    // falta el trabajo. Comprobado añadiendo uno inventado.
    default: {
      const noCubierto: never = payload.event;

      return { ok: true, skipped: `evento suscrito y sin atender: ${String(noCubierto)}` };
    }
  }
};

/**
 * A partir de aquí el tiempo del receptor se deja escrito en el log.
 *
 * Chatwoot corta el webhook a los `WEBHOOK_TIMEOUT` segundos —5 por defecto,
 * 30 con el `chatwoot-prepare` del compose— y **no reintenta**. Un evento que
 * se pasa de ese tiempo se pierde hasta el barrido. Este es el número que dice
 * si el corte está cerca, y hasta ahora nadie lo medía en el propio receptor:
 * `latencia-espejo.mjs` mide de fuera y a posteriori.
 */
const SLOW_RECEIVER_MS = 2000;

const handler = async (
  event: RoutePayload,
  context: LogicFunctionExecutionContext,
) => {
  const startedAt = Date.now();
  const deliveryId = event.headers['x-chatwoot-delivery'] ?? null;
  const evento = ((event.body ?? {}) as ChatwootWebhookEvent).event ?? '—';
  let outcome = 'ok';

  try {
    const result = await receive(event, context);

    if (result.ok === false) outcome = `rechazado: ${result.error}`;

    // Viaja en la respuesta —que Chatwoot descarta— para que una sonda o una
    // llamada a mano puedan leerlo sin ir a los logs. El id de entrega también:
    // es lo que Chatwoot manda para poder deduplicar, y hasta que haya un sitio
    // donde guardarlo (#45) al menos queda en la respuesta y en el log.
    return { ...result, ms: Date.now() - startedAt, deliveryId };
  } catch (caught) {
    // Se deja pasar: una excepción es lo que hace visible el fallo en los logs
    // de ejecución de Twenty, y Chatwoot no reintenta ni con 200 ni con 500.
    // Pero el tiempo y el id de entrega se registran igual: un receptor que
    // falla lento es justo lo que esta medida existe para ver.
    outcome = `error: ${caught instanceof Error ? caught.message : String(caught)}`;
    throw caught;
  } finally {
    const ms = Date.now() - startedAt;

    if (ms >= SLOW_RECEIVER_MS || outcome.startsWith('error')) {
      console.warn(
        `chatwoot-webhook: ${evento} (entrega ${deliveryId ?? '?'}) tardó ${ms} ms → ${outcome}; Chatwoot corta a los WEBHOOK_TIMEOUT segundos y no reintenta`,
      );
    }
  }
};

export default defineLogicFunction({
  universalIdentifier: WEBHOOK_LOGIC_FUNCTION,
  name: 'chatwoot-webhook',
  description:
    'Receives Chatwoot’s webhooks and mirrors conversations, messages, contacts, inboxes and attachments into the CRM.',
  handler,
  httpRouteTriggerSettings: {
    path: '/chatwoot/webhook',
    httpMethod: HTTPMethod.POST,
    // Chatwoot no lleva token de Twenty: la autenticación es la firma HMAC.
    isAuthRequired: false,
    forwardedRequestHeaders: [
      'x-chatwoot-signature',
      'x-chatwoot-timestamp',
      'x-chatwoot-delivery',
    ],
  },
});
