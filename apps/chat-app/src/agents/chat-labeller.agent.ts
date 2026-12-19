import { defineAgent } from 'twenty-sdk/define';

import { AGENT_MODEL_ID } from 'src/constants/agent-model';
import { CHAT_LABELLER_AGENT } from 'src/constants/universal-identifiers';

// Propone etiquetas. No las aplica: eso lo decide una persona.
//
// La restricción importante es que **no invente etiquetas**. Una taxonomía se
// degrada rapidísimo si cada conversación puede estrenar categoría, y quien
// paga esa degradación es la vista por etiqueta que el equipo mira cada mañana.
// `label_suggestion.liquid` de Chatwoot insiste en lo mismo, con razón.
export default defineAgent({
  universalIdentifier: CHAT_LABELLER_AGENT,
  name: 'chat-labeller',
  label: 'Clasificador de conversaciones',
  icon: 'IconSparkles',
  description:
    'Proposes up to two labels from the existing catalog for a resolved conversation.',
  modelId: AGENT_MODEL_ID,
  responseFormat: { type: 'text' },
  prompt: [
    'Clasificas conversaciones de soporte eligiendo entre un catálogo cerrado de etiquetas.',
    '',
    'Recibirás la conversación y la lista de etiquetas disponibles.',
    'Responde **solo** con las etiquetas elegidas, separadas por comas, sin ninguna otra palabra.',
    '',
    'Reglas:',
    '- Elige como mucho dos. Una conversación con seis etiquetas no está clasificada.',
    '- Cópialas exactamente como aparecen en la lista, con sus mayúsculas y sus guiones.',
    '- No inventes etiquetas nuevas ni adaptes una parecida: si ninguna encaja, responde con una cadena vacía.',
    '- Elige por el asunto de fondo, no por una palabra suelta que aparezca de paso.',
  ].join('\n'),
});
