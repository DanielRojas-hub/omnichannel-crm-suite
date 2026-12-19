// EL BORRADOR ES DE SU CONVERSACIÓN (#219)
//
// El texto a medio escribir y el modo —respuesta o nota interna— vivían en la
// bandeja, uno para todas las conversaciones. Abrir otra desde un aviso, desde
// «marcar como no leída» o desde «volver a la lista» lo dejaba puesto, y lo
// escrito para un cliente quedaba listo para salir hacia otro con un clic: se
// midió con el aviso, en una bandeja de prueba y sin enviar. Un envío fallido,
// además, devolvía el texto al composer de la conversación que estuviera
// abierta en ese momento, y en el modo que tuviera: una nota podía volver como
// respuesta al cliente.
//
// Ahora cada conversación tiene el suyo, por su id. Cambiar de conversación,
// por el camino que sea, no arrastra ni borra nada: el composer enseña el de la
// abierta. Un envío fallido vuelve al de la suya.
//
// Puro, sin React: la bandeja guarda el mapa en su estado y lo cambia con estas
// funciones, y las pruebas recorren los caminos sin montar nada.

/**
 * El mensaje que se cita al responder (#293): lo justo para pintarlo encima del
 * composer y mandarlo. Vive en el borrador de su conversación, como el texto, y
 * por el mismo motivo: una cita de un cliente no puede acabar en la respuesta a
 * otro.
 */
export type Quote = { chatwootMessageId: number; author: string; text: string; isPrivate: boolean };

export type ComposerDraft = { text: string; isNote: boolean; replyTo?: Quote | null };

export type ComposerDrafts = Readonly<Record<string, ComposerDraft>>;

const EMPTY: ComposerDraft = { text: '', isNote: false };

// Sin la clave de la cita cuando no la hay: un borrador sin cita tiene la forma de siempre.
const withoutQuote = (draft: ComposerDraft): ComposerDraft => ({ text: draft.text, isNote: draft.isNote });

/** Lo que enseña el composer de una conversación; vacío y en respuesta si no hay nada. */
export const draftOf = (drafts: ComposerDrafts, conversationId: string | null | undefined): ComposerDraft =>
  (conversationId ? drafts[conversationId] : undefined) ?? EMPTY;

// Un borrador vacío en modo respuesta y sin cita es lo mismo que no tener
// ninguno, y no se guarda: el mapa no crece con cada conversación que se abre y
// se cierra.
const put = (drafts: ComposerDrafts, conversationId: string, draft: ComposerDraft): ComposerDrafts => {
  if (draft.text !== '' || draft.isNote || draft.replyTo) return { ...drafts, [conversationId]: draft };
  if (!(conversationId in drafts)) return drafts;

  const rest = { ...drafts };

  delete rest[conversationId];

  return rest;
};

export const withText = (drafts: ComposerDrafts, conversationId: string, text: string): ComposerDrafts =>
  put(drafts, conversationId, { ...draftOf(drafts, conversationId), text });

export const withNote = (drafts: ComposerDrafts, conversationId: string, isNote: boolean): ComposerDrafts =>
  put(drafts, conversationId, { ...draftOf(drafts, conversationId), isNote });

/** Citar un mensaje al responder, o dejar de citarlo con `null` (#293). */
export const withReplyTo = (drafts: ComposerDrafts, conversationId: string, replyTo: Quote | null): ComposerDrafts =>
  put(
    drafts,
    conversationId,
    replyTo ? { ...draftOf(drafts, conversationId), replyTo } : withoutQuote(draftOf(drafts, conversationId)),
  );

/**
 * Lo que se acaba de mandar sale del composer en el acto, con su cita; el modo
 * se queda, para escribir otra nota seguida.
 */
export const sent = (drafts: ComposerDrafts, conversationId: string): ComposerDrafts =>
  put(drafts, conversationId, withoutQuote({ ...draftOf(drafts, conversationId), text: '' }));

/**
 * Un envío que no salió vuelve a **su** conversación, con el modo y la cita con
 * que se escribió, esté abierta o no. Si el agente ya empezó otro texto allí, se
 * respeta: no se pisa lo nuevo con lo viejo.
 */
export const restored = (drafts: ComposerDrafts, conversationId: string, draft: ComposerDraft): ComposerDrafts =>
  draftOf(drafts, conversationId).text === '' ? put(drafts, conversationId, draft) : drafts;
