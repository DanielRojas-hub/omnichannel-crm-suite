import { defineSkill } from 'twenty-sdk/define';

import { CHAT_KB_SKILL } from 'src/constants/universal-identifiers';

// Cómo usar la base de conocimiento, y por qué hay que insistir en reformular.
//
// Captain recupera por similitud semántica (`vector(1536)` + ivfflat): le da
// igual que el cliente diga «no me llega la factura» y el artículo diga
// «recepción de comprobantes», porque los vectores caen cerca. Aquí la
// recuperación es búsqueda de texto completo de Postgres, así que esa distancia
// **no se salva sola**: la salva el asistente reformulando.
//
// Por eso esta skill existe aparte y es tan insistente con ese punto. Es la
// compensación de una carencia real de la plataforma, no un adorno.
export default defineSkill({
  universalIdentifier: CHAT_KB_SKILL,
  name: 'chat-knowledge',
  label: 'Base de conocimiento de soporte',
  description:
    'How to search and quote knowledge articles, and how to propose a new one.',
  icon: 'IconBook',
  content: [
    'El objeto `chatKnowledgeArticle` guarda pares pregunta/respuesta que el equipo de soporte ha validado.',
    'Cuando una conversación plantee algo que pueda estar respondido ahí, búscalo antes de redactar nada por tu cuenta.',
    '',
    '## Cómo buscar',
    '',
    'Es buscable con las herramientas de base de datos que ya tienes.',
    '',
    '**La búsqueda es por palabras, no por significado.** No hay similitud semántica detrás: si tu consulta no comparte palabras con el artículo, no lo encontrarás aunque hablen de lo mismo.',
    'Así que no te rindas al primer intento vacío. Reformula con las palabras que usaría quien escribió el artículo:',
    '',
    '- prueba el término técnico y el coloquial: «facturación» y «cobro», «credenciales» y «contraseña»',
    '- prueba en singular y en plural',
    '- quita las palabras de relleno y deja los dos o tres sustantivos que importan',
    '- si el cliente escribe en otro idioma, prueba también en el idioma de los artículos',
    '',
    'Dos o tres reformulaciones antes de concluir que no hay nada. Concluir demasiado pronto es el fallo típico aquí.',
    '',
    '## Qué artículos valen',
    '',
    'Cita solo los que tienen `status` en `APPROVED`.',
    'Los `DRAFT` los ha escrito un agente de fondo leyendo conversaciones y **nadie los ha revisado todavía**: pueden estar mal. Si uno te parece útil, dilo como sugerencia para que alguien lo apruebe, no como respuesta.',
    'Los `ARCHIVED` están retirados a propósito. No los uses.',
    '',
    '## Cómo citar',
    '',
    'Adapta la respuesta al caso concreto en vez de pegarla tal cual, y di de qué artículo sale para que el agente pueda comprobarlo.',
    'Si el artículo responde solo a una parte, dilo: es mejor media respuesta señalada que una entera inventada.',
    '',
    '## Cuando no hay nada',
    '',
    'Dilo claramente en vez de rellenar el hueco.',
    'Si la pregunta parece repetirse entre clientes, propón crear un artículo — pero créalo siempre con `status: DRAFT` y `source: MANUAL`, para que pase por la misma revisión que el resto.',
  ].join('\n'),
});
