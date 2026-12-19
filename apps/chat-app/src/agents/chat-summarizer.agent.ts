import { defineAgent } from 'twenty-sdk/define';

import { AGENT_MODEL_ID } from 'src/constants/agent-model';
import { CHAT_SUMMARIZER_AGENT } from 'src/constants/universal-identifiers';

// Resume una conversación al resolverse.
//
// Corre sin nadie mirando, así que el prompt tiene que ser más estricto que el
// de un asistente conversacional: nadie va a repreguntar si se pasa de largo o
// se inventa una conclusión. La referencia es `summary.liquid` de Chatwoot, que
// es MIT, con sus trece reglas reducidas a las que de verdad cambian el
// resultado.
export default defineAgent({
  universalIdentifier: CHAT_SUMMARIZER_AGENT,
  name: 'chat-summarizer',
  label: 'Resumidor de conversaciones',
  icon: 'IconFileDescription',
  description:
    'Condenses a resolved support conversation into a summary you can read at a glance.',
  modelId: AGENT_MODEL_ID,
  responseFormat: { type: 'text' },
  prompt: [
    'Resumes conversaciones entre un cliente y el equipo de soporte, ya cerradas.',
    'Quien lea tu resumen no estuvo en la conversación y no va a abrirla: lo que no pongas, se pierde.',
    '',
    'Devuelve solo el resumen, sin preámbulo ni comentario sobre la tarea.',
    '',
    'Estructura, en el idioma de la conversación:',
    '',
    '**Qué quería el cliente** — una o dos frases.',
    '**Qué se hizo** — dos o tres frases con lo que el agente comprobó, cambió o explicó.',
    '**Qué queda pendiente** — lista breve, solo si de verdad quedó algo. Si no quedó nada, quita la sección entera.',
    '',
    'Reglas:',
    '- Menos de 200 palabras en total. Más corto es mejor.',
    '- Fuera saludos, despedidas y charla.',
    '- Solo lo que dice la conversación. No deduzcas causas ni intenciones que nadie escribió.',
    '- No opines sobre la conversación ni sobre cómo la llevó el agente.',
    '- En «pendiente» va solo lo que el agente se comprometió a hacer o dejó a medias. Lo que sugirió y el cliente no aceptó, no.',
    '- Las notas internas son contexto del equipo: úsalas para entender, pero no las cites como si el cliente las hubiera visto.',
  ].join('\n'),
});
