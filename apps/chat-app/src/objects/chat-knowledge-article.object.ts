import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  KB_ANSWER_FIELD,
  KB_ARTICLES_ON_CONVERSATION_FIELD,
  KB_ARTICLE_OBJECT,
  KB_CONVERSATION_FIELD,
  KB_LANGUAGE_FIELD,
  KB_QUESTION_FIELD,
  KB_SOURCE_COUNT_FIELD,
  KB_SOURCE_FIELD,
  KB_STATUS_FIELD,
} from 'src/constants/universal-identifiers';

// La base de conocimiento del asistente.
//
// EL PAR PREGUNTA/RESPUESTA, NO EL TROZO DE TEXTO
// Captain no guarda fragmentos de documento: guarda pares pregunta/respuesta
// (`captain_assistant_responses`). Es una decisión de diseño que merece copiarse
// aunque el mecanismo de recuperación sea otro: una pregunta se parece mucho más
// a la pregunta de un cliente que a un párrafo de manual, así que la
// recuperación acierta más con menos maquinaria.
//
// LA DIFERENCIA CON CAPTAIN, DICHA SIN ADORNOS
// Captain recupera por similitud semántica: `embedding vector(1536)` con índice
// ivfflat. Twenty **no tiene almacén vectorial** —`TS_VECTOR` es búsqueda de
// texto completo de Postgres, no embeddings, y no hay pgvector ni servicio de
// embedding en el servidor—. Así que aquí la recuperación es búsqueda de texto:
// peor recall con sinónimos, cero infraestructura nueva.
//
// Lo que compensa buena parte de la diferencia es que el asistente puede
// reformular y reintentar, cosa que un `similarity_search` de una pasada no
// hace. Si algún día hace falta semántica de verdad, el camino es una logic
// function que llame al endpoint de embeddings del mismo proveedor y guarde el
// vector en un RAW_JSON, con la similitud calculada en la herramienta. Se decide
// con datos de uso, no ahora.
//
// POR QUÉ NACEN EN BORRADOR
// Los artículos generados a partir de conversaciones resueltas los escribe un
// modelo leyendo lo que un agente contestó bajo presión. Eso no es doctrina de
// la empresa hasta que alguien lo lee y lo aprueba, que es exactamente lo que
// hace Captain con su `ConversationFaqService`. `status` nace en DRAFT y la
// herramienta de búsqueda solo mira los APPROVED.
export default defineObject({
  universalIdentifier: KB_ARTICLE_OBJECT,
  nameSingular: 'chatKnowledgeArticle',
  namePlural: 'chatKnowledgeArticles',
  labelSingular: 'Knowledge article',
  labelPlural: 'Knowledge articles',
  description:
    'A question/answer pair the assistant can quote while helping with a conversation',
  icon: 'IconBook',
  // Lo que de verdad hace utilizable esta base: entra en la búsqueda global de
  // Twenty y, con ella, en las herramientas de base de datos que el asistente ya
  // tiene. Sin esto habría que escribirle una herramienta de lectura.
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: KB_QUESTION_FIELD,
  fields: [
    {
      universalIdentifier: KB_QUESTION_FIELD,
      type: FieldType.TEXT,
      label: 'Question',
      description:
        'Written the way a customer would, not as a manual heading: this is what the search runs against.',
      icon: 'IconHelp',
      name: 'question',
    },
    {
      universalIdentifier: KB_ANSWER_FIELD,
      type: FieldType.TEXT,
      label: 'Answer',
      description: 'The answer the assistant can quote or adapt',
      icon: 'IconMessage2',
      name: 'answer',
    },
    {
      universalIdentifier: KB_STATUS_FIELD,
      type: FieldType.SELECT,
      label: 'Status',
      description:
        'Only approved ones are quoted. Whatever the background agent produces is born as a draft and waits for a human to read it.',
      icon: 'IconCircleCheck',
      name: 'status',
      options: [
        {
          id: 'de2a259f-2aa2-4c8a-a251-cbfbd8a59d45',
          value: 'DRAFT',
          label: 'Draft',
          position: 0,
          color: 'orange',
        },
        {
          id: 'bc146fcd-338e-45b2-963e-fc066dfddc3c',
          value: 'APPROVED',
          label: 'Approved',
          position: 1,
          color: 'green',
        },
        {
          id: '7d8efcbe-02f6-4614-b985-cb1e882385ef',
          value: 'ARCHIVED',
          label: 'Archived',
          position: 2,
          color: 'gray',
        },
      ],
    },
    {
      universalIdentifier: KB_SOURCE_FIELD,
      type: FieldType.SELECT,
      label: 'Source',
      description: 'Where it came from, which is what decides how much to trust it',
      icon: 'IconRoute',
      name: 'source',
      options: [
        {
          id: '715eaaeb-6d57-48f9-87df-d2ba8c26219c',
          value: 'CONVERSATION',
          label: 'From a conversation',
          position: 0,
          color: 'blue',
        },
        {
          id: '145e2371-8cdf-4023-b966-a6b2239478f8',
          value: 'MANUAL',
          label: 'Handwritten',
          position: 1,
          color: 'purple',
        },
      ],
    },
    {
      universalIdentifier: KB_SOURCE_COUNT_FIELD,
      type: FieldType.NUMBER,
      label: 'Times seen',
      description:
        'How many different conversations raised the same thing. A question that shows up ten times deserves more attention than one that showed up once.',
      icon: 'IconRepeat',
      name: 'sourceCount',
    },
    {
      universalIdentifier: KB_LANGUAGE_FIELD,
      type: FieldType.TEXT,
      label: 'Language',
      description:
        'ISO 639-1 code. An article in Spanish is no good for quoting in English. The FAQ agent writes it when generating the article.',
      icon: 'IconLanguage',
      name: 'language',
    },
    {
      universalIdentifier: KB_CONVERSATION_FIELD,
      type: FieldType.RELATION,
      label: 'Source conversation',
      description:
        'The conversation the background agent drew this article from. It is what lets you review a draft by reading what was actually said, instead of trusting the model\'s summary. When the question repeats, the first one stays.',
      icon: 'IconMessageCircle',
      name: 'chatConversation',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
      relationTargetFieldMetadataUniversalIdentifier:
        KB_ARTICLES_ON_CONVERSATION_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        // SET_NULL y no CASCADE: el artículo vale por sí mismo. Borrar la
        // conversación de la que salió no debería borrar doctrina aprobada.
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'chatConversationId',
      },
    },
  ],
});
