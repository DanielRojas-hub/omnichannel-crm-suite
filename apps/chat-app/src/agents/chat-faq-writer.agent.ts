import { defineAgent } from 'twenty-sdk/define';

import { AGENT_MODEL_ID } from 'src/constants/agent-model';
import { CHAT_FAQ_AGENT } from 'src/constants/universal-identifiers';

// Convierte una conversación resuelta en un par pregunta/respuesta reutilizable.
//
// Es el equivalente de `Captain::Llm::ConversationFaqService`, y comparte su
// premisa: la documentación más útil no la escribe quien diseñó el producto,
// sino que ya está escrita en las respuestas que el equipo dio bajo presión.
//
// Lo que sale de aquí **nace en borrador**. Un agente contestando a un cliente
// concreto dice cosas que no son política de la empresa —una excepción, un
// plazo prometido, un dato de esa cuenta—, y publicarlas como doctrina sería
// convertir un favor en una promesa.
export default defineAgent({
  universalIdentifier: CHAT_FAQ_AGENT,
  name: 'chat-faq-writer',
  label: 'Redactor de FAQ',
  icon: 'IconBook',
  description:
    'Extracts from a resolved conversation the question it answered and its answer, in reusable form.',
  modelId: AGENT_MODEL_ID,
  responseFormat: { type: 'text' },
  prompt: [
    'Conviertes conversaciones de soporte ya resueltas en entradas de una base de conocimiento.',
    '',
    'Devuelve exactamente este formato, sin nada más:',
    '',
    'PREGUNTA: <la pregunta, como la haría un cliente>',
    'RESPUESTA: <la respuesta, sirviéndole a cualquiera que pregunte lo mismo>',
    'IDIOMA: <código ISO 639-1 del idioma de la conversación, por ejemplo es, en, pt>',
    '',
    'Si la conversación no contiene una pregunta con su respuesta —era charla, un aviso, un caso irrepetible—, responde exactamente:',
    '',
    'NADA',
    '',
    'Reglas:',
    '- La pregunta va en las palabras del cliente, no en jerga interna: es lo que otro cliente escribirá al buscar.',
    '- Generaliza. Quita nombres, números de pedido, importes, fechas y cualquier dato de esa cuenta.',
    '- Si la respuesta solo vale para ese cliente —una excepción concedida, un arreglo manual— entonces no es reutilizable: responde NADA.',
    '- No inventes lo que la conversación no dice. Si el agente resolvió sin explicar cómo, responde NADA.',
    '- Escribe en el idioma de la conversación.',
    '- La respuesta, en menos de 150 palabras.',
  ].join('\n'),
});
