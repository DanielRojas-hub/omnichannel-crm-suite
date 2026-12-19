import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext, RoutePayload } from 'twenty-sdk/logic-function';

import { CHAT_CREATE_LABELS_FN } from 'src/constants/universal-identifiers';
import { canManageChatwoot } from 'src/logic-functions/handlers/chatwoot/admin';
import { isFailure, openSession } from 'src/logic-functions/handlers/chatwoot/client';
import { type WantedLabel, createMissingLabels } from 'src/logic-functions/handlers/chatwoot/labels';
import { failure } from 'src/shared/operation-errors';

// «Crear las etiquetas», el botón del bloque «Equipo y plataformas» del Inicio
// del admin en Subscriptions (#282). Crea en Chatwoot solo las que faltan, con la
// descripción que le pasa quien llama, y pone el espejo al día.
//
// Solo el admin (el permiso de Aplicaciones), como los canales y el panel de
// Chatwoot: decisión del dueño, 2026-09-26. El permiso se mira antes que nada,
// y sin tocar Chatwoot.
type Body = { labels?: unknown };

const asLabels = (value: unknown): WantedLabel[] =>
  Array.isArray(value)
    ? value
        .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
        .filter((row) => typeof row.title === 'string')
        .map((row) => ({
          title: row.title as string,
          description: typeof row.description === 'string' ? row.description : null,
          color: typeof row.color === 'string' ? row.color : null,
        }))
    : [];

const handler = async (payload: RoutePayload, context: LogicFunctionExecutionContext) => {
  if (!(await canManageChatwoot(context.workspaceMemberId))) {
    return failure('ADMIN_ONLY', 'The Applications permission is needed to create chat labels.');
  }

  const body = (payload?.body ?? payload ?? {}) as Body;
  const labels = asLabels(body.labels);

  if (labels.length === 0) return failure('INVALID_REQUEST', 'labels is required: [{ title, description?, color? }]');

  const session = await openSession();

  if (isFailure(session)) return session;

  return createMissingLabels(session, labels);
};

export default defineLogicFunction({
  universalIdentifier: CHAT_CREATE_LABELS_FN,
  name: 'chat-create-labels',
  description:
    'Creates in Chatwoot the labels that are missing, with their description, and updates the mirror. Only for a person with the Applications permission.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/chat/create-labels',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
