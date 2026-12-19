import { defineTimelineActivityType } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CONV_PERSON_FIELD,
  TIMELINE_CONVERSATION_LINKED,
} from 'src/constants/universal-identifiers';

// Hace que las conversaciones aparezcan en la línea de tiempo de la persona,
// junto a sus notas, tareas y emails. Es la mitad del "que trabajen juntos":
// sin esto, el chat vive en una pantalla aparte y el CRM no se entera.
//
// Se emite sobre `linked` y no sobre `created` a propósito. Una conversación se
// crea antes de saber a quién pertenece —la resolución de contacto puede quedar
// ambigua y esperar a que un agente decida—, así que el momento en que importa
// para el CRM es cuando queda enlazada a una ficha, no cuando nace.
export default defineTimelineActivityType({
  universalIdentifier: TIMELINE_CONVERSATION_LINKED,
  name: 'chatConversationLinked',
  label: 'started a conversation',
  icon: 'IconMessageCircle',
  emit: {
    on: 'linked',
    objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
    through: {
      relationFieldUniversalIdentifier: CONV_PERSON_FIELD,
    },
  },
});
