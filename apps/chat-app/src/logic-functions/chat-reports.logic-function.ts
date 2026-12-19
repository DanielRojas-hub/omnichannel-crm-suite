import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_REPORTS_FN } from 'src/constants/universal-identifiers';
import { liveMetrics, summaryReport } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Métricas de soporte.
//
// Es herramienta: «¿cómo va la cola?» y «¿quién resolvió más esta semana?» son
// justo el tipo de pregunta que se le hace a un asistente, y la respuesta la
// tiene Chatwoot calculada.
//
// Detalle que conviene saber al leerlo: en Chatwoot **un agente normal no ve los
// reportes** —exigen rol de administrador o el permiso `report_manage`, que a su
// vez necesita los roles personalizados, que son de pago—. Aquí los ve cualquiera
// con permiso de lectura, porque el control lo pone Twenty.
export default defineLogicFunction({
  universalIdentifier: CHAT_REPORTS_FN,
  name: 'chat-reports',
  description:
    'Chatwoot support metrics. Without `groupBy` it returns the current state of the queue —open, unattended, unassigned, pending—. With `groupBy` it returns the period summary by agent, team, inbox, label or channel.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/reports',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        groupBy: {
          type: 'string',
          enum: ['agent', 'team', 'inbox', 'label', 'channel'],
          description:
            'How to group the period summary. Omit it for the current state of the queue.',
        },
        since: {
          type: 'string',
          description: 'Inicio del periodo, en epoch de segundos.',
        },
        until: {
          type: 'string',
          description: 'Fin del periodo, en epoch de segundos.',
        },
      },
    },
  },
  handler: chatOperation<{ groupBy?: string; since?: string; until?: string }>(
    (ctx, body) => (body?.groupBy ? summaryReport(ctx, body) : liveMetrics(ctx)),
  ),
});
