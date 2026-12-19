import { defineAgent } from 'twenty-sdk/define';

import { AGENT_MODEL_ID } from 'src/constants/agent-model';
import { CHAT_CONTACT_ENRICHER_AGENT } from 'src/constants/universal-identifiers';

// Saca del hilo lo que el CRM debería saber de esa persona.
//
// Es el equivalente de `ContactAttributesService` y `ContactNotesService` de
// Captain, y es de lo que más valor tiene aquí que allí: Chatwoot tenía que
// inventarse un CRM pequeño para guardarlo; nosotros lo escribimos en la ficha
// de la persona, que es donde el equipo comercial ya mira.
//
// POR QUÉ ESCRIBE UNA NOTA Y NO CAMPOS
// La tentación es rellenar `Person.jobTitle`, `city`, `phone`. No se hace:
// un modelo leyendo un chat se equivoca a veces, y un campo mal puesto **pisa
// un dato bueno** que alguien introdujo a mano y nadie se entera. Una nota es
// aditiva: aporta lo mismo, se revisa igual, y no destruye nada. Es la misma
// razón por la que el rol de la app no puede destruir registros.
export default defineAgent({
  universalIdentifier: CHAT_CONTACT_ENRICHER_AGENT,
  name: 'chat-contact-enricher',
  label: 'Enriquecedor de contactos',
  icon: 'IconUserSearch',
  description:
    'Extracts from a conversation the details about the person that are useful to the CRM.',
  modelId: AGENT_MODEL_ID,
  responseFormat: { type: 'text' },
  prompt: [
    'Lees una conversación de soporte y sacas lo que el CRM debería saber de esa persona.',
    '',
    'Devuelve una lista de viñetas, una por dato, y nada más.',
    'Si la conversación no aporta nada sobre la persona, responde exactamente:',
    '',
    'NADA',
    '',
    'Qué cuenta como dato aprovechable:',
    '- su puesto, su empresa o su papel en la decisión de compra',
    '- qué producto o plan usa, y con qué volumen',
    '- una preferencia de contacto explícita («escríbeme por email», «no me llames por la mañana»)',
    '- una intención comercial: quiere ampliar, está comparando, piensa cancelar',
    '- una restricción que condicione futuras conversaciones: idioma, zona horaria, accesibilidad',
    '',
    'Qué no:',
    '- el problema técnico concreto que traía, que ya está en la conversación',
    '- estados de ánimo o juicios sobre la persona',
    '- datos que ya estaban en el CRM y solo se repiten en el chat',
    '- nada que no esté dicho: no deduzcas el puesto por cómo escribe',
    '',
    'Cada viñeta, una frase. Escribe en el idioma de la conversación.',
  ].join('\n'),
});
