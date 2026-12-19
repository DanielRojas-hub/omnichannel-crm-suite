import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { CHAT_SYNC_TEMPLATES_FN } from 'src/constants/universal-identifiers';
import { canManageChatwoot } from 'src/logic-functions/handlers/chatwoot/admin';
import { isFailure } from 'src/logic-functions/handlers/chatwoot/client';
import { prepare } from 'src/logic-functions/handlers/chatwoot/operations';
import { reconcileTemplates, requestTemplateSync } from 'src/logic-functions/handlers/chatwoot/templates';
import { failure } from 'src/shared/operation-errors';

// «Sincronizar plantillas de WhatsApp», el botón de los ajustes.
//
// Dos pasos: pedirle a Chatwoot que vuelva a bajar el catálogo del proveedor
// (`POST /inboxes/{id}/sync_templates`, que es de administrador y asíncrono), y
// espejar lo que Chatwoot tenga **ahora**. Lo que el proveedor devuelva después
// lo recoge `chat-reconcile` en su siguiente pasada, cada quince minutos. Sin
// pulsar nada, el catálogo de Chatwoot puede ir hasta tres horas por detrás de
// Meta (`templates_sync_scheduler_job.rb`).
//
// El permiso es el mismo que el resto de operaciones de administración del
// chat (#41): Aplicaciones, comprobado en el servidor.
const handler = async (_payload: unknown, context: LogicFunctionExecutionContext) => {
  if (!(await canManageChatwoot(context.workspaceMemberId))) {
    return failure('ADMIN_ONLY', 'The Applications permission is needed to sync the templates.');
  }

  const ctx = await prepare(context);

  if (isFailure(ctx)) return ctx;

  const requested = await requestTemplateSync(ctx);
  const mirrored = await reconcileTemplates(ctx);

  return { ok: true, ...requested, ...mirrored };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_SYNC_TEMPLATES_FN,
  name: 'chat-sync-templates',
  description:
    'Pide a Chatwoot que baje las plantillas de WhatsApp del proveedor y espeja las aprobadas en el CRM.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/chat/sync-templates',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
