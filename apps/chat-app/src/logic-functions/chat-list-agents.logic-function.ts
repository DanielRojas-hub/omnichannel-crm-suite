import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_LIST_AGENTS_FN } from 'src/constants/universal-identifiers';
import { type ChatwootAgent, loadWorkspaceMembers, withMembers } from 'src/logic-functions/handlers/chatwoot/assignee';
import { listAgents } from 'src/logic-functions/handlers/chatwoot/operations';
import { chatOperation } from 'src/logic-functions/handlers/chatwoot/run-operation';

// Catálogo de solo lectura. Es herramienta porque el asistente necesita saber
// qué existe antes de poder actuar: sin esto inventaría ids y etiquetas.
//
// Cada agente sale con su miembro de Twenty (`memberId`, `memberName`, #276):
// «Asignar agente» lo nombra como lo conoce el equipo, y marca «(tú)» a quien
// mira. Se hace aquí y no en `listAgents`, que también usan el espejo y los
// pushes en cada webhook: ahí una consulta más por llamada no aporta nada.
export default defineLogicFunction({
  universalIdentifier: CHAT_LIST_AGENTS_FN,
  name: 'chat-list-agents',
  description:
    'Fetches Chatwoot’s support agents with their ids and availability, each with the Twenty workspace member it is (memberId, memberName) when known. The ids are the ones `chat-assign` expects.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/chat/list-agents',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: { type: 'object', properties: {} },
  },
  handler: chatOperation<Record<string, never>>(async (ctx) => {
    const result = await listAgents(ctx);

    if (!result.ok || !Array.isArray(result.data)) return result;

    const members = await loadWorkspaceMembers();

    return members === null ? result : { ...result, data: withMembers(result.data as ChatwootAgent[], members) };
  }),
});
