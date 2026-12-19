import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { CHAT_RECONCILE_FN } from 'src/constants/universal-identifiers';
import { isFailure } from 'src/logic-functions/handlers/chatwoot/client';
import { prepare } from 'src/logic-functions/handlers/chatwoot/operations';
import { watchSweep } from 'src/logic-functions/handlers/chatwoot/alerts';
import { reconcileConversations } from 'src/logic-functions/handlers/chatwoot/backfill';
import {
  type MissingContacts,
  reconcileMissingContacts,
} from 'src/logic-functions/handlers/chatwoot/missing-contacts';
import { reconcileCannedResponses } from 'src/logic-functions/handlers/chatwoot/canned';
import {
  reconcileDelivery,
  reconcileInboxes,
  reconcileLabels,
  reconcileTeams,
} from 'src/logic-functions/handlers/chatwoot/reconcile';
import { reconcileTemplates } from 'src/logic-functions/handlers/chatwoot/templates';

// Reconciliación periódica de los catálogos.
//
// Existe porque hay datos que el webhook no puede traer —las bandejas no llevan
// ni id ni nombre en su evento— y porque un webhook se puede perder. El espejo
// tiene que acabar poniéndose al día solo, sin que nadie se acuerde.
//
// Cada quince minutos: los catálogos cambian cuando alguien los edita en
// Chatwoot, que es raro comparado con el ritmo del chat.
//
// Corre sin miembro en el contexto, así que `prepare` cae al token compartido
// del workspace. Es lo correcto aquí: esto no es la acción de nadie.
const handler = async (_payload: unknown, context: LogicFunctionExecutionContext) => {
  const ctx = await prepare(context);

  if (isFailure(ctx)) return ctx;

  const [inboxes, labels, teams, cannedResponses] = await Promise.all([
    reconcileInboxes(ctx),
    reconcileLabels(ctx),
    reconcileTeams(ctx),
    reconcileCannedResponses(ctx),
  ]);

  // Después de las bandejas y no en paralelo: las plantillas cuelgan de las
  // bandejas de WhatsApp del espejo, y una recién dada de alta tiene que
  // existir antes de pedirle su catálogo.
  const templates = await reconcileTemplates(ctx);

  // El relleno va después de los catálogos y antes del estado de entrega, y ese
  // orden importa en los dos extremos: necesita las bandejas al día para que una
  // conversación repuesta no nazca sin canal, y deja mensajes nuevos que el
  // barrido de entrega de abajo todavía puede mirar en la misma pasada.
  const conversations = await reconcileConversations(ctx);

  // Los contactos que Chatwoot ya no tiene (#63), después de las conversaciones:
  // un contacto repuesto por el relleno ya existe cuando se le pregunta. Si la
  // confirmación falla, lo demás del barrido no se pierde.
  const contacts = await reconcileMissingContacts(ctx).catch(
    (error: unknown): MissingContacts => ({
      confirmed: 0,
      gone: 0,
      restored: 0,
      confirmFailed: 0,
      skipped: error instanceof Error ? error.message.slice(0, 200) : 'falló la confirmación',
    }),
  );

  // El estado de entrega va después y no en paralelo: lee mensajes, que es lo
  // único de aquí que puede tener volumen, y no tiene sentido competir con los
  // catálogos por la misma conexión.
  const delivery = await reconcileDelivery(ctx);

  // El chivato (#28), al final: lo repuesto arriba es la señal de webhooks
  // perdidos, y el silencio de una bandeja se mira sobre el espejo que el relleno
  // acaba de poner al día. Sus fallos van a `skipped` y no tumban el barrido.
  const alerts = await watchSweep(conversations);

  return { ok: true, inboxes, labels, teams, cannedResponses, templates, conversations, contacts, delivery, alerts };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_RECONCILE_FN,
  name: 'chat-reconcile',
  description:
    'Brings inboxes, labels, teams, canned responses and WhatsApp templates up to date, and restores the conversations and messages the webhook lost. Chatwoot does not retry its account webhooks, so without this what was lost never comes back.',
  timeoutSeconds: 120,
  // Además del cron, una ruta para relanzarla a mano. Un barrido periódico que
  // solo se puede esperar es difícil de operar: cuando algo se ve mal, lo
  // primero que uno quiere es volver a pasarlo y mirar el resultado.
  httpRouteTriggerSettings: {
    path: '/chat/reconcile',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  // También como paso de workflow, igual que el barrido de SLA: el cron sigue
  // siendo el camino por defecto, y esto es la puerta para relanzarla desde una
  // automatización del workspace.
  workflowActionTriggerSettings: {
    label: 'Reconcile the chat catalogs',
    icon: 'IconRefresh',
    inputSchema: [],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'OK' },
          inboxes: {
            type: 'object',
            label: 'Inboxes',
            properties: {
              checked: { type: 'number', label: 'Checked' },
              updated: { type: 'number', label: 'Updated' },
              deactivated: { type: 'number', label: 'Deactivated' },
              membersAdded: { type: 'number', label: 'Collaborators added' },
            },
          },
          labels: {
            type: 'object',
            label: 'Labels',
            properties: {
              checked: { type: 'number', label: 'Checked' },
              updated: { type: 'number', label: 'Updated' },
              deactivated: { type: 'number', label: 'Deactivated' },
            },
          },
          teams: {
            type: 'object',
            label: 'Teams',
            properties: {
              checked: { type: 'number', label: 'Checked' },
              updated: { type: 'number', label: 'Updated' },
            },
          },
          cannedResponses: {
            type: 'object',
            label: 'Canned responses',
            properties: {
              checked: { type: 'number', label: 'Checked' },
              updated: { type: 'number', label: 'Updated' },
              deleted: { type: 'number', label: 'Deleted' },
              pushed: { type: 'number', label: 'Pushed to Chatwoot' },
              failed: { type: 'number', label: 'Could not be pushed' },
            },
          },
          templates: {
            type: 'object',
            label: 'WhatsApp templates',
            properties: {
              inboxes: { type: 'number', label: 'Inboxes' },
              checked: { type: 'number', label: 'Checked' },
              updated: { type: 'number', label: 'Updated' },
              removed: { type: 'number', label: 'Withdrawn' },
            },
          },
          conversations: {
            type: 'object',
            label: 'Conversations',
            properties: {
              checked: { type: 'number', label: 'Checked' },
              conversationsCreated: { type: 'number', label: 'Restored' },
              messagesBackfilled: { type: 'number', label: 'Messages restored' },
              failed: { type: 'number', label: 'Failed' },
              confirmed: { type: 'number', label: 'Confirmed in Chatwoot' },
              gone: { type: 'number', label: 'No longer in Chatwoot' },
              restored: { type: 'number', label: 'Recovered' },
              confirmFailed: { type: 'number', label: 'Could not be confirmed' },
              skipped: { type: 'string', label: 'Confirmation skipped' },
            },
          },
          contacts: {
            type: 'object',
            label: 'Contacts',
            properties: {
              confirmed: { type: 'number', label: 'Confirmed in Chatwoot' },
              gone: { type: 'number', label: 'No longer in Chatwoot' },
              restored: { type: 'number', label: 'Recovered' },
              confirmFailed: { type: 'number', label: 'Could not be confirmed' },
              skipped: { type: 'string', label: 'Confirmation skipped' },
            },
          },
          alerts: {
            type: 'object',
            label: 'Notices from the sweep',
            properties: {
              lostWebhooks: { type: 'string', label: 'Missed webhooks' },
              silentInboxes: { type: 'number', label: 'Muted inboxes flagged' },
              skipped: { type: 'string', label: 'Skipped notices' },
            },
          },
        },
      },
    ],
  },
  cronTriggerSettings: { pattern: '*/15 * * * *' },
  handler,
});
