import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  KB_ARTICLES_ON_CONVERSATION_FIELD,
  KB_ARTICLE_OBJECT,
  KB_CONVERSATION_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatKnowledgeArticle → ChatConversation: «los artículos que
// salieron de esta conversación».
//
// Quien revisa un borrador —que es el paso obligatorio antes de que un
// artículo se cite— tiene que poder ir a leer la conversación que lo generó.
// Hasta ahora el generador guardaba `source: CONVERSATION` y contaba
// repeticiones, pero no decía cuál (#50).
export default defineField({
  universalIdentifier: KB_ARTICLES_ON_CONVERSATION_FIELD,
  objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  type: FieldType.RELATION,
  name: 'chatKnowledgeArticles',
  label: 'Knowledge articles',
  description: 'Articles the background agent drew from this conversation when it was resolved',
  icon: 'IconBook',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: KB_ARTICLE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: KB_CONVERSATION_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
