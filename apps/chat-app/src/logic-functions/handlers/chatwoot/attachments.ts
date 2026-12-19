// @ts-expect-error — módulo JS sin tipos, del submódulo de Chatwoot.
import { remuxWebmToOgg } from '../../../../../../vendor/chatwoot/app/javascript/dashboard/components/widgets/WootWriter/utils/webmOpusToOgg.js';

import { CoreApiClient } from 'twenty-client-sdk/core';
import { type LogicFunctionExecutionContext, kv } from 'twenty-sdk/logic-function';

import { type ChatwootFailure, callChatwoot, isFailure } from './client';
import { attachmentNotice, loadReader } from './notice-texts';
import { notifyOnce } from './notify';
import { isOgg, withMonoOutput } from './opus-mono';
import { type OperationContext, prepare } from './operations';

// Manda al canal los ficheros que el agente suelta en la pestaña «Adjuntos» de
// la conversación (2026-09-26).
//
// POR QUÉ EXISTE ESTE RODEO
// El puente del sandbox serializa un `<input type="file">` a cuatro metadatos y
// **descarta el contenido**, así que un clip en el composer no se puede: el
// componente nunca obtiene el `Blob` que `uploadFile` pide. La elección del
// fichero se saca del sandbox y se le da a la UI nativa de Twenty —el widget de
// ficheros de la pestaña, con su zona de soltar y su selector—, que crea un
// `attachment` estándar de la conversación. Esto es la otra mitad, la que lo
// manda. Las notas de voz de la bandeja entran por el mismo sitio.
//
// UN ESTADO POR ADJUNTO, Y NUNCA DOS VECES
// Cada adjunto guarda cómo fue (`chatDeliveryStatus`, `chatDeliveryError`,
// campos de esta app en el objeto de Twenty). Solo se manda uno **sin estado**,
// de una persona y de la última media hora, y lo primero que se escribe es
// «Enviando»: el que lleva así cinco minutos se cortó, y pudo haber llegado,
// así que pasa a fallido y se avisa en vez de reenviarse. Lo de antes de este
// camino no tiene estado y es más viejo: no se manda nunca.
//
// Tres puertas, un mismo reclamo por conversación en el key-value: el evento
// `attachment.created`, que es quien lo manda; el barrido de cada minuto, que
// recoge lo que ese evento no llegó a mandar —deja el último minuto al evento—;
// y la ruta, para relanzar una conversación a mano. Dentro de una conversación
// van en orden, del más viejo al más nuevo.
//
// QUÉ NO SE MANDA
// Lo que Chatwoot rechazaría o no entregaría: una conversación que ya no está
// allí, la ventana de respuesta cerrada —se le pregunta a Chatwoot, como antes
// de un texto— o un fichero de más de 16 MB, el tope de WhatsApp para un medio.
// Eso queda «No enviado», con el motivo, y quien lo soltó recibe un aviso en
// «Mis avisos». En una prueba en seco (`CHAT_ATTACHMENTS_DRY_RUN=true`) se hace
// todo —reclamar, leer, preguntar a Chatwoot, descargar— menos mandarlo.
//
// CON EL TOKEN DE QUIEN LO SOLTÓ
// El mensaje sale firmado por el agente que soltó el fichero, no por el token
// compartido: `prepare` resuelve el suyo, como en cualquier otra operación.
//
// DE DÓNDE SALE UNA URL DESCARGABLE
// No de aquí: una logic function no puede firmar un token de fichero —el guard
// de `/files/:folder/:id` exige un JWT firmado con el secreto del servidor—. La
// saca **Twenty al leer**: `FilesFieldQueryResultGetterHandler` firma una URL
// fresca por cada fichero en cada lectura de un campo FILES. De ahí que **haya
// que releer el adjunto**: el `properties.after` del evento lo arma el emisor de
// eventos, que no pasa por ese camino, y sus URLs no vienen firmadas.
//
// POR QUÉ REST Y NO EL CLIENTE TIPADO
// `CoreApiClient` lleva el mapa de tipos de genql **compilado dentro del bundle**
// de la función, y ese bundle se arma con el cliente que había al construirlo:
// un campo recién creado no está ahí, y la consulta muere con «type … does not
// have a field …» —y solo por el disparador de base de datos, porque la ruta
// corre en el servidor, con otra copia—. REST no lleva mapa de tipos, así que no
// puede quedarse viejo. Los avisos sí van por el cliente tipado: su objeto es de
// siempre.

/**
 * Prefijo que pone la grabadora del composer.
 *
 * Es una convención, y se documenta como tal: Chatwoot marca una nota de voz con
 * `is_voice_message`, pero solo lo usa WhatsApp Cloud para pintarla como PTT.
 * No se puede deducir del MIME —Chatwoot cuenta como audio **cualquier** content
 * type que contenga `audio/`— y un `.mp3` que alguien adjunte a mano no es una
 * nota de voz aunque lo parezca.
 */
export const VOICE_NOTE_PREFIX = 'nota-de-voz-';

/**
 * Preparar una nota de voz para que el canal la acepte **como voz**.
 *
 * Aquí hay tres problemas encadenados y hay que resolver los tres.
 *
 * EL TIPO QUE SE DECLARA
 * Chatwoot decide `file_type` con el content type de la parte multipart
 * (`message_builder.rb` → `attachment_file_type`), no con el del fichero ya
 * guardado. Twenty sirve un `.webm` como `video/webm` —el contenedor WebM es el
 * mismo para audio y para vídeo, así que ningún olfateo de bytes los separa—, y
 * de ahí, en cadena: `attachment_type` lo manda por `sendDocument` y
 * `message_builder.rb:74` descarta `is_voice_message` porque solo lo aplica
 * cuando el tipo ya es `audio`. Medido: `file_type: video`, `meta: {}`.
 *
 * EL CONTENEDOR
 * Y declararlo audio **no basta**, que fue la sorpresa. Telegram solo admite
 * MP3, M4A y OGG como audio; un WebM tipado como audio sigue sin llegar
 * reproducible. Medido con las dos formas seguidas: el `.ogg` llegó como audio
 * y el `.webm` no.
 *
 * La solución es la de Chatwoot, y por eso se usa **su** código: Chrome graba
 * WebM aunque le pidas Ogg, así que su composer recontenedoriza antes de subir
 * (`AudioRecorder.vue` → `convertAudio` → `remuxWebmToOgg`). No transcodifica:
 * los frames de Opus son los mismos, solo cambia el envoltorio, así que no hay
 * pérdida ni coste apreciable. El propio fichero dice para qué nació: WhatsApp
 * Cloud exige OGG/Opus para un mensaje de voz.
 *
 * Se importa del submódulo en vez de copiarlo, para que siga a su origen y la
 * procedencia quede clara. Y se hace aquí y no en el componente porque esto
 * corre en Node, fuera del sandbox, y así cubre también un audio que alguien
 * adjunte a mano por el panel.
 *
 * LOS CANALES
 * WhatsApp no reproduce un Ogg/Opus estéreo, y la grabadora no puede pedir mono:
 * el puente de Twenty no le pasa las opciones al micrófono. Así que la nota sale
 * declarada mono, sin recodificar (`opus-mono.ts`).
 */
const VOICE_CONTENT_TYPES: Record<string, string> = {
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

const declaredContentType = (label: string, fallback: string): string => {
  const extension = label.split('.').pop()?.toLowerCase() ?? '';

  return VOICE_CONTENT_TYPES[extension] ?? fallback;
};

/** Los cuatro bytes de cabecera de un contenedor WebM (`0x1A45DFA3`, EBML). */
const isWebm = (buffer: ArrayBuffer): boolean => {
  if (buffer.byteLength < 4) return false;

  const head = new Uint8Array(buffer, 0, 4);

  return (
    head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3
  );
};

const prepareVoiceNote = async (
  label: string,
  raw: Blob,
): Promise<{ blob: Blob; name: string }> => {
  const buffer = await raw.arrayBuffer();
  const asOgg = label.replace(/\.[^.]+$/, '') + '.ogg';

  // Se mira el contenido y no la extensión: el nombre lo pone la grabadora y el
  // contenido lo pone el navegador, y en Firefox ya no coinciden.
  if (isWebm(buffer)) {
    try {
      const ogg = (await remuxWebmToOgg(raw)) as Blob;

      // Y mono, que es lo único que WhatsApp reproduce (opus-mono.ts).
      return {
        blob: new Blob([withMonoOutput(new Uint8Array(await ogg.arrayBuffer()))], { type: 'audio/ogg' }),
        name: asOgg,
      };
    } catch {
      // Fallo blando a propósito: una nota que llega como fichero adjunto es
      // mucho mejor que una que no llega. Se sigue por el camino de abajo, que
      // al menos la declara como audio.
    }
  }

  // Firefox ya graba Ogg: no hay que recontenedorizarla, pero puede venir estéreo.
  if (isOgg(new Uint8Array(buffer))) {
    return { blob: new Blob([withMonoOutput(new Uint8Array(buffer))], { type: 'audio/ogg' }), name: asOgg };
  }

  return {
    blob: new Blob([raw], { type: declaredContentType(label, raw.type) }),
    name: label,
  };
};

const twentyRest = async (
  path: string,
  init: RequestInit = {},
): Promise<Response> =>
  fetch(`${process.env.TWENTY_API_URL}/rest${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.TWENTY_APP_ACCESS_TOKEN}`,
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

export type DeliveryStatus = 'SENDING' | 'SENT' | 'FAILED' | 'REFUSED' | 'SKIPPED';

/** Un adjunto de la conversación, tal como lo lee esta función. */
export type ConversationAttachment = {
  id: string;
  name: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  chatDeliveryStatus: DeliveryStatus | null;
  /** Quien lo soltó. Sin una persona detrás no se manda. */
  uploaderId: string | null;
  file: { label: string | null; url: string | null } | null;
};

/** El tope por fichero: el de WhatsApp para un medio, el más estrecho de los canales que se usan. */
export const MAX_ATTACHMENT_BYTES = 16 * 1024 * 1024;
/** El camino solo mira lo de esta última media hora: lo de antes no lo manda nunca. */
export const RECENT_WINDOW_MS = 30 * 60_000;
/** El barrido deja el último minuto al evento, que es quien manda lo recién soltado. */
export const SWEEP_GRACE_MS = 60_000;
/** Un «Enviando» más viejo que esto se cortó. No se reenvía: pudo haber llegado. */
export const STALE_SENDING_MS = 5 * 60_000;

const instant = (iso: string | null): number => (iso ? Date.parse(iso) : Number.NaN);

/**
 * Qué hacer ahora con los adjuntos de una conversación. Pura, para probarla.
 *
 *   · `stale`: los que se quedaron «Enviando»; pasan a fallidos, sin reenviarse.
 *   · `pending`: los que se mandan, del más viejo al más nuevo. Sin estado, de
 *     una persona y de la última media hora; desde el barrido, además, de hace
 *     más de un minuto.
 */
export const planDelivery = (
  rows: ConversationAttachment[],
  now: number,
  { fromSweep }: { fromSweep: boolean },
): { stale: ConversationAttachment[]; pending: ConversationAttachment[] } => ({
  stale: rows.filter((row) => row.chatDeliveryStatus === 'SENDING' && now - instant(row.updatedAt) > STALE_SENDING_MS),
  pending: rows
    .filter((row) => {
      const created = instant(row.createdAt);

      return (
        row.chatDeliveryStatus === null &&
        !!row.uploaderId &&
        !Number.isNaN(created) &&
        created >= now - RECENT_WINDOW_MS &&
        (!fromSweep || created <= now - SWEEP_GRACE_MS)
      );
    })
    .sort((a, b) => instant(a.createdAt) - instant(b.createdAt)),
});

/** Por qué no salió. El campo lo guarda en español, la lengua del negocio; el aviso, en la de quien lo lee. */
export type Reason =
  | { code: 'NOT_LIVE' }
  | { code: 'WINDOW_CLOSED' }
  | { code: 'TOO_BIG'; megabytes: string }
  | { code: 'NO_FILE' }
  | { code: 'DOWNLOAD_FAILED'; status: string }
  | { code: 'CHAT_NOT_SET_UP'; detail: string }
  | { code: 'CHATWOOT_REJECTED'; detail: string }
  | { code: 'INTERRUPTED' }
  | { code: 'DRY_RUN' };

export const reasonText = (reason: Reason, spanish: boolean): string => {
  switch (reason.code) {
    case 'NOT_LIVE':
      return spanish ? 'La conversación ya no está en Chatwoot.' : 'The conversation is no longer in Chatwoot.';
    case 'WINDOW_CLOSED':
      return spanish
        ? 'La ventana de respuesta está cerrada: el cliente tiene que escribir primero.'
        : 'The reply window is closed: the customer has to write first.';
    case 'TOO_BIG':
      return spanish
        ? `Pesa ${reason.megabytes} MB y el máximo es 16 MB.`
        : `It weighs ${reason.megabytes} MB and the maximum is 16 MB.`;
    case 'NO_FILE':
      return spanish ? 'El adjunto no trae fichero.' : 'The attachment has no file.';
    case 'DOWNLOAD_FAILED':
      return spanish ? `No se pudo descargar de Twenty (${reason.status}).` : `It could not be downloaded from Twenty (${reason.status}).`;
    case 'CHAT_NOT_SET_UP':
      return spanish ? `Chatwoot no está listo: ${reason.detail}` : `Chatwoot is not ready: ${reason.detail}`;
    case 'CHATWOOT_REJECTED':
      return spanish ? `Chatwoot no lo aceptó: ${reason.detail}` : `Chatwoot refused it: ${reason.detail}`;
    case 'INTERRUPTED':
      return spanish ? 'Se cortó mientras se enviaba.' : 'It was cut off while sending.';
    case 'DRY_RUN':
      return spanish
        ? 'Prueba en seco: se comprobó y se descargó, pero no se envió.'
        : 'Dry run: it was checked and downloaded, but not sent.';
  }
};

/** Lo que queda en el adjunto después de un motivo. */
export const statusFor = (reason: Reason): DeliveryStatus =>
  reason.code === 'DRY_RUN'
    ? 'SKIPPED'
    : reason.code === 'NOT_LIVE' || reason.code === 'WINDOW_CLOSED' || reason.code === 'TOO_BIG'
      ? 'REFUSED'
      : 'FAILED';

/** `CHAT_ATTACHMENTS_DRY_RUN=true`: todo menos mandarlo. Para probar en local sin escribirle a nadie. */
export const isDryRun = (): boolean => ['true', '1', 'yes'].includes((process.env.CHAT_ATTACHMENTS_DRY_RUN ?? '').trim().toLowerCase());

// ── el reclamo por conversación ─────────────────────────────────────────────
//
// Dos caminos pueden llegar a la misma conversación a la vez: el evento de un
// adjunto y el barrido, o dos adjuntos soltados juntos. Twenty no tiene
// escrituras condicionales, así que el reclamo vive en el key-value del
// workspace. Leer y escribir la marca no es atómico: por eso se escribe una
// firma propia y se relee antes de seguir, y por eso lo que de verdad impide
// mandar dos veces es el estado del adjunto, que se escribe antes de mandarlo.

/** Un reclamo más viejo que esto es de una ejecución que murió. */
const CLAIM_TTL_MS = 3 * 60_000;
/** Menor que el `timeoutSeconds` de la función: un barrido colgado no bloquea al siguiente para siempre. */
const SWEEP_OVERLAP_MS = 110_000;

const SWEEP_KEY = 'chat.attachments.sweepStartedAt';
const claimKey = (chatConversationId: string) => `chat.attachments.claim.${chatConversationId}`;

type Claim = { at: number; by: string };

const claimOf = (value: unknown): Claim | null => {
  const claim = value as Partial<Claim> | null;

  return claim && typeof claim.at === 'number' && typeof claim.by === 'string' ? { at: claim.at, by: claim.by } : null;
};

const claimConversation = async (chatConversationId: string): Promise<string | null> => {
  const held = claimOf(await kv.get(claimKey(chatConversationId), { scope: 'WORKSPACE' }));

  if (held && Date.now() - held.at < CLAIM_TTL_MS) return null;

  const by = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  await kv.set(claimKey(chatConversationId), { at: Date.now(), by }, { scope: 'WORKSPACE' });

  // Quien escribió después gana: el otro lo ve al releer y se retira.
  const now = claimOf(await kv.get(claimKey(chatConversationId), { scope: 'WORKSPACE' }));

  return now?.by === by ? by : null;
};

const releaseConversation = async (chatConversationId: string, by: string) => {
  const held = claimOf(await kv.get(claimKey(chatConversationId), { scope: 'WORKSPACE' }));

  if (held?.by === by) await kv.delete(claimKey(chatConversationId), { scope: 'WORKSPACE' });
};

// ── lecturas y escrituras en Twenty, por REST ───────────────────────────────

type ConversationRow = { id: string; title: string | null; chatwootConversationId: number | null; isLive: boolean | null };

const readConversation = async (chatConversationId: string): Promise<ConversationRow | null> => {
  const read = await twentyRest(`/chatConversations/${chatConversationId}`);

  if (!read.ok) return null;

  const node = (await read.json())?.data?.chatConversation as Partial<ConversationRow> | undefined;

  return node?.id
    ? { id: node.id, title: node.title ?? null, chatwootConversationId: node.chatwootConversationId ?? null, isLive: node.isLive ?? null }
    : null;
};

type AttachmentJson = {
  id: string;
  name?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  chatDeliveryStatus?: DeliveryStatus | null;
  createdBy?: { workspaceMemberId?: string | null } | null;
  file?: { label?: string | null; url?: string | null }[] | null;
};

export const attachmentOf = (row: AttachmentJson): ConversationAttachment => ({
  id: row.id,
  name: row.name ?? null,
  createdAt: row.createdAt ?? null,
  updatedAt: row.updatedAt ?? null,
  chatDeliveryStatus: row.chatDeliveryStatus ?? null,
  uploaderId: row.createdBy?.workspaceMemberId ?? null,
  file: row.file?.[0] ? { label: row.file[0].label ?? null, url: row.file[0].url ?? null } : null,
});

/**
 * Los adjuntos de conversación que pueden estar pendientes: sin estado y de la
 * última media hora, o «Enviando». Se filtra en la consulta y no después: una
 * conversación con muchos adjuntos viejos llenaría la página y dejaría fuera el
 * que se acaba de soltar.
 */
const pendingFilter = (now: number, conversation?: string): string => {
  const since = new Date(now - RECENT_WINDOW_MS).toISOString();
  const target = conversation ? `targetChatConversationId[eq]:${conversation}` : 'targetChatConversationId[is]:NOT_NULL';

  return `and(${target},or(and(chatDeliveryStatus[is]:NULL,createdAt[gte]:"${since}"),chatDeliveryStatus[eq]:SENDING))`;
};

const readAttachments = async (filter: string, limit: number): Promise<(ConversationAttachment & { chatConversationId: string | null })[] | null> => {
  const read = await twentyRest(`/attachments?limit=${limit}&order_by=createdAt[AscNullsLast]&filter=${encodeURIComponent(filter)}`);

  if (!read.ok) return null;

  const rows = ((await read.json())?.data?.attachments ?? []) as (AttachmentJson & { targetChatConversationId?: string | null })[];

  return rows.map((row) => ({ ...attachmentOf(row), chatConversationId: row.targetChatConversationId ?? null }));
};

/** Apunta cómo fue. Si no se puede apuntar «Enviando», no se manda: sin la marca, nada impediría mandarlo dos veces. */
const mark = async (attachmentId: string, status: DeliveryStatus, error: string | null): Promise<boolean> => {
  const written = await twentyRest(`/attachments/${attachmentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ chatDeliveryStatus: status, chatDeliveryError: error }),
  });

  return written.ok;
};

// ── mandar ──────────────────────────────────────────────────────────────────

type Outcome = { status: DeliveryStatus; reason: Reason | null };

const refuse = (reason: Reason): Outcome => ({ status: statusFor(reason), reason });

const deliverOne = async (
  row: ConversationAttachment,
  conversation: ConversationRow,
  contexts: Map<string, OperationContext | ChatwootFailure>,
  dryRun: boolean,
): Promise<Outcome> => {
  if (conversation.isLive === false || !conversation.chatwootConversationId) return refuse({ code: 'NOT_LIVE' });

  const uploaderId = row.uploaderId as string;
  const ctx = contexts.get(uploaderId) ?? (await prepare({ workspaceMemberId: uploaderId } as LogicFunctionExecutionContext));

  contexts.set(uploaderId, ctx);

  if (isFailure(ctx)) return refuse({ code: 'CHAT_NOT_SET_UP', detail: ctx.error });

  const displayId = conversation.chatwootConversationId;

  // La ventana, preguntada a Chatwoot como antes de un texto (operations.ts,
  // `sendMessage`): el espejo puede ir por detrás.
  const read = await callChatwoot<{ can_reply?: boolean }>(ctx.session.baseUrl, ctx.token, 'GET', ctx.session.account(`/conversations/${displayId}`));

  if (read.ok && read.data?.can_reply === false) return refuse({ code: 'WINDOW_CLOSED' });

  if (!row.file?.url) return refuse({ code: 'NO_FILE' });

  const download = await fetch(row.file.url);

  if (!download.ok) return refuse({ code: 'DOWNLOAD_FAILED', status: String(download.status) });

  const raw = await download.blob();

  if (raw.size > MAX_ATTACHMENT_BYTES) return refuse({ code: 'TOO_BIG', megabytes: (raw.size / 1024 / 1024).toFixed(1) });

  if (dryRun) return refuse({ code: 'DRY_RUN' });

  const label = row.file.label || row.name || 'adjunto';
  const voice = label.startsWith(VOICE_NOTE_PREFIX);
  // Una nota de voz se prepara; cualquier otro adjunto va tal cual, con el
  // nombre y el tipo que traiga. Un mensaje por fichero, como hace el propio
  // panel de Chatwoot: cada adjunto con su estado, y la marca de voz en el suyo.
  const sendable = voice ? await prepareVoiceNote(label, raw) : { blob: raw, name: label };
  const body = new FormData();

  body.append('attachments[]', sendable.blob, sendable.name);
  body.append('message_type', 'outgoing');

  if (voice) body.append('is_voice_message', 'true');

  // No se usa `callChatwoot`: ese fija `content-type: application/json` y aquí
  // lo tiene que poner `FormData` con su propio boundary.
  const response = await fetch(`${ctx.session.baseUrl}${ctx.session.account(`/conversations/${displayId}/messages`)}`, {
    method: 'POST',
    headers: { api_access_token: ctx.token },
    body,
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 200);

    return refuse({ code: 'CHATWOOT_REJECTED', detail: detail || String(response.status) });
  }

  return { status: 'SENT', reason: null };
};

/** Avisa a quien soltó el fichero, en su idioma. Un aviso por conversación mientras siga sin leer. */
const notifyUploader = async (client: CoreApiClient, row: ConversationAttachment, conversation: ConversationRow, reason: Reason) => {
  if (!row.uploaderId) return;

  try {
    const reader = await loadReader(client, row.uploaderId);

    await notifyOnce(client, {
      kind: 'ATTACHMENT_NOT_SENT',
      conversationId: conversation.id,
      workspaceMemberId: row.uploaderId,
      ...attachmentNotice(reader, {
        file: row.file?.label || row.name || 'adjunto',
        title: conversation.title,
        conversationId: conversation.id,
        reason: reasonText(reason, reader.spanish),
        interrupted: reason.code === 'INTERRUPTED',
      }),
    });
  } catch {
    // El aviso es un extra: el estado ya quedó en el adjunto.
  }
};

export type DeliveryResult = {
  sent: number;
  refused: number;
  failed: number;
  dryRun: number;
  skipped?: string;
};

/** Manda lo pendiente de una conversación, en orden, bajo su reclamo. */
export const deliverConversationAttachments = async (
  chatConversationId: string,
  {
    fromSweep = false,
    now = Date.now(),
    dryRun = isDryRun(),
    client,
  }: { fromSweep?: boolean; now?: number; dryRun?: boolean; /** Para los avisos; las pruebas dan uno falso. */ client?: CoreApiClient } = {},
): Promise<DeliveryResult> => {
  const result: DeliveryResult = { sent: 0, refused: 0, failed: 0, dryRun: 0 };
  const claim = await claimConversation(chatConversationId);

  if (!claim) return { ...result, skipped: 'another run is sending this conversation' };

  try {
    const conversation = await readConversation(chatConversationId);

    if (!conversation) return { ...result, skipped: 'the conversation could not be read' };

    const rows = await readAttachments(pendingFilter(now, chatConversationId), 60);

    if (!rows) return { ...result, skipped: 'its attachments could not be read' };

    const { stale, pending } = planDelivery(rows, now, { fromSweep });
    const notices = client ?? new CoreApiClient();

    for (const row of stale) {
      await mark(row.id, 'FAILED', reasonText({ code: 'INTERRUPTED' }, true));
      await notifyUploader(notices, row, conversation, { code: 'INTERRUPTED' });
      result.failed += 1;
    }

    const contexts = new Map<string, OperationContext | ChatwootFailure>();

    for (const row of pending) {
      if (!(await mark(row.id, 'SENDING', null))) {
        result.skipped = 'the attachment could not be marked as sending, so it was not sent';
        continue;
      }

      let outcome: Outcome;

      try {
        outcome = await deliverOne(row, conversation, contexts, dryRun);
      } catch (caught) {
        outcome = refuse({ code: 'CHATWOOT_REJECTED', detail: caught instanceof Error ? caught.message : String(caught) });
      }

      await mark(row.id, outcome.status, outcome.reason ? reasonText(outcome.reason, true) : null);

      if (outcome.status === 'SENT') result.sent += 1;
      if (outcome.status === 'SKIPPED') result.dryRun += 1;
      if (outcome.status === 'REFUSED') result.refused += 1;
      if (outcome.status === 'FAILED') result.failed += 1;
      if ((outcome.status === 'REFUSED' || outcome.status === 'FAILED') && outcome.reason) {
        await notifyUploader(notices, row, conversation, outcome.reason);
      }
    }

    return result;
  } finally {
    await releaseConversation(chatConversationId, claim);
  }
};

export type SweepResult = DeliveryResult & { conversations: number };

/**
 * Lo que el evento no llegó a mandar: los adjuntos de conversación sin estado
 * de la última media hora, y los que se quedaron «Enviando». Dos barridos no se
 * solapan, y una conversación que falla no se lleva por delante a las demás.
 */
export const sweepAttachments = async ({ now = Date.now(), dryRun = isDryRun() }: { now?: number; dryRun?: boolean } = {}): Promise<SweepResult> => {
  const empty: SweepResult = { conversations: 0, sent: 0, refused: 0, failed: 0, dryRun: 0 };
  const startedBefore = Number(await kv.get(SWEEP_KEY, { scope: 'WORKSPACE' }));

  if (Number.isFinite(startedBefore) && startedBefore > 0 && Date.now() - startedBefore < SWEEP_OVERLAP_MS) {
    return { ...empty, skipped: 'another sweep is running' };
  }

  await kv.set(SWEEP_KEY, Date.now(), { scope: 'WORKSPACE' });

  try {
    const rows = await readAttachments(pendingFilter(now), 200);

    if (!rows) return { ...empty, skipped: 'the attachments could not be listed' };

    const conversationIds = [...new Set(rows.map((row) => row.chatConversationId).filter((id): id is string => !!id))];
    const result: SweepResult = { ...empty, conversations: conversationIds.length };

    for (const chatConversationId of conversationIds) {
      try {
        const outcome = await deliverConversationAttachments(chatConversationId, { fromSweep: true, now, dryRun });

        result.sent += outcome.sent;
        result.refused += outcome.refused;
        result.failed += outcome.failed;
        result.dryRun += outcome.dryRun;
      } catch {
        result.failed += 1;
      }
    }

    return result;
  } finally {
    await kv.delete(SWEEP_KEY, { scope: 'WORKSPACE' });
  }
};
