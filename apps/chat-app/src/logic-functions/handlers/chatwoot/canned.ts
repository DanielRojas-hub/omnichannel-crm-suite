import { CoreApiClient } from 'twenty-client-sdk/core';

import { onlyChanged } from '../chatwoot-webhook/diff';
import { createUnlessRaced, includingDeleted } from '../chatwoot-webhook/mirror-shared';
import { callChatwoot } from './client';
import type { OperationContext } from './operations';

// Respuestas rápidas en las dos direcciones.
//
// EL CRM ESCRIBE, CHATWOOT GUARDA
// Una respuesta creada en Twenty viaja a Chatwoot por evento de base de datos
// (`chat-push-canned-response-*`), y su id de Chatwoot vuelve a la fila. Lo que
// alguien cree o edite en el panel de Chatwoot vuelve por `reconcileCannedResponses`
// cada quince minutos, como el resto de catálogos.
//
// EL BUCLE QUE NO HAY QUE CERRAR
// La reconciliación escribe `shortCode`/`content` en Twenty, y eso dispara el
// evento `updated`, que empujaría lo mismo a Chatwoot otra vez. Se corta con
// `lastSyncedAt`: la reconciliación lo escribe en la misma actualización, y el
// empuje ignora cualquier evento que lo traiga entre los campos cambiados.

type CannedRow = {
  id: string;
  shortCode: string | null;
  content: string | null;
  chatwootCannedResponseId: number | null;
  deletedAt?: string | null;
};

type ChatwootCanned = { id?: number; short_code?: string; content?: string };

const SYNC_FIELDS = new Set(['lastSyncedAt', 'chatwootCannedResponseId', 'syncError']);

const request = <T = unknown>(ctx: OperationContext, method: string, path: string, body?: unknown) =>
  callChatwoot<T>(ctx.session.baseUrl, ctx.token, method, ctx.session.account(path), body);

const loadRow = async (client: CoreApiClient, id: string): Promise<CannedRow | null> => {
  const result = await client.query({
    chatCannedResponses: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: { id: true, shortCode: true, content: true, chatwootCannedResponseId: true } },
    },
  });

  return (result.chatCannedResponses?.edges?.[0]?.node as CannedRow | undefined) ?? null;
};

const errorText = (data: unknown): string => {
  const text = typeof data === 'string' ? data : JSON.stringify(data);

  return text.slice(0, 240);
};

const markSynced = (client: CoreApiClient, id: string, patch: Record<string, unknown>) =>
  client.mutation({
    updateChatCannedResponse: {
      __args: { id, data: { lastSyncedAt: new Date().toISOString(), syncError: '', ...patch } },
      id: true,
    },
  });

const markFailed = (client: CoreApiClient, id: string, error: string) =>
  client.mutation({
    updateChatCannedResponse: { __args: { id, data: { syncError: error } }, id: true },
  });

/**
 * Una fila nueva en el CRM se da de alta en Chatwoot. Si ya trae id, la creó la
 * reconciliación.
 *
 * El cliente entra por parámetro —con el de verdad por defecto— para que esto se
 * pueda probar sin red, que es lo que pedía #52 y lo que hizo falta para fijar
 * el arreglo de #82.
 */
export const pushCannedCreated = async (
  ctx: OperationContext,
  recordId: string,
  client: CoreApiClient = new CoreApiClient(),
) => {
  const row = await loadRow(client, recordId);

  if (!row) return { ok: false, error: 'row not found' };
  if (row.chatwootCannedResponseId) return { ok: true, skipped: 'already in Chatwoot' };
  // Crear desde la lista escribe primero el atajo —que es lo que identifica la
  // fila— y el texto un momento después. Esa fila a medio escribir es el paso
  // intermedio normal, no un fallo, y marcarla de rojo le enseñaba al agente un
  // error que no lo era (#82). Sin id y sin error ya significa «pendiente»: el
  // evento `updated` la dará de alta cuando estén los dos campos, y si eso no
  // llega a pasar, la sube el barrido.
  if (!row.shortCode?.trim() || !row.content?.trim()) {
    return { ok: true, skipped: 'shortCode and content are still incomplete' };
  }

  const response = await request<ChatwootCanned>(ctx, 'POST', '/canned_responses', {
    canned_response: { short_code: row.shortCode.trim(), content: row.content },
  });

  if (!response.ok || typeof response.data?.id !== 'number') {
    await markFailed(client, row.id, errorText(response.data));

    return { ok: false, error: errorText(response.data) };
  }

  await markSynced(client, row.id, { chatwootCannedResponseId: response.data.id });

  return { ok: true, chatwootCannedResponseId: response.data.id };
};

/** Un cambio de atajo o texto viaja a Chatwoot; un cambio que vino de la reconciliación, no. */
export const pushCannedUpdated = async (
  ctx: OperationContext,
  recordId: string,
  updatedFields: string[],
  client: CoreApiClient = new CoreApiClient(),
) => {
  if (updatedFields.some((field) => SYNC_FIELDS.has(field))) {
    return { ok: true, skipped: 'written by the reconciliation' };
  }

  const row = await loadRow(client, recordId);

  if (!row) return { ok: false, error: 'row not found' };
  if (!row.chatwootCannedResponseId) return pushCannedCreated(ctx, recordId, client);

  const response = await request<ChatwootCanned>(
    ctx,
    'PATCH',
    `/canned_responses/${row.chatwootCannedResponseId}`,
    { canned_response: { short_code: row.shortCode?.trim() ?? '', content: row.content ?? '' } },
  );

  if (!response.ok) {
    await markFailed(client, row.id, errorText(response.data));

    return { ok: false, error: errorText(response.data) };
  }

  await markSynced(client, row.id, {});

  return { ok: true };
};

/**
 * Borrada en el CRM, borrada en Chatwoot. Un 404 es «ya no estaba», no un fallo.
 *
 * El id de Chatwoot se busca en dos sitios: en el `before` del evento y, si no
 * viene, en la propia fila, que sigue ahí borrada en suave (`deletedAt`) y se
 * lee pidiéndola con el filtro que incluye las borradas.
 */
export const pushCannedDeleted = async (
  ctx: OperationContext,
  { recordId, before }: { recordId: string; before?: { chatwootCannedResponseId?: number | null } },
) => {
  let id = before?.chatwootCannedResponseId ?? null;

  if (typeof id !== 'number') {
    const client = new CoreApiClient();
    const result = await client.query({
      chatCannedResponses: {
        __args: { filter: { and: [{ id: { eq: recordId } }, includingDeleted] }, first: 1 },
        edges: { node: { chatwootCannedResponseId: true } },
      },
    });

    id = (result.chatCannedResponses?.edges?.[0]?.node as { chatwootCannedResponseId?: number | null } | undefined)
      ?.chatwootCannedResponseId ?? null;
  }

  if (typeof id !== 'number') return { ok: true, skipped: 'never reached Chatwoot' };

  const response = await request(ctx, 'DELETE', `/canned_responses/${id}`);

  return response.ok || response.status === 404
    ? { ok: true, chatwootCannedResponseId: id }
    : { ok: false, error: errorText(response.data) };
};

export const reconcileCannedResponses = async (
  ctx: OperationContext,
  client: CoreApiClient = new CoreApiClient(),
): Promise<{ checked: number; updated: number; deleted: number; pushed: number; failed: number }> => {
  const response = await request(ctx, 'GET', '/canned_responses');

  if (!response.ok) return { checked: 0, updated: 0, deleted: 0, pushed: 0, failed: 0 };

  const rows = (Array.isArray(response.data) ? response.data : []) as ChatwootCanned[];
  const existing = await client.query({
    chatCannedResponses: {
      __args: { first: 500, filter: includingDeleted },
      edges: {
        node: {
          id: true,
          deletedAt: true,
          shortCode: true,
          content: true,
          chatwootCannedResponseId: true,
          lastSyncedAt: true,
        },
      },
    },
  });

  const mirrored = new Map<number, CannedRow & { lastSyncedAt: string | null }>();
  /** Vivas en el CRM y sin id de Chatwoot: o están a medio escribir, o su alta falló. */
  const pending: CannedRow[] = [];

  for (const edge of existing.chatCannedResponses?.edges ?? []) {
    const node = edge.node as CannedRow & { lastSyncedAt: string | null };

    if (typeof node.chatwootCannedResponseId === 'number') {
      mirrored.set(node.chatwootCannedResponseId, node);
      continue;
    }

    if (!node.deletedAt) pending.push(node);
  }

  const now = new Date().toISOString();
  let updated = 0;

  for (const row of rows) {
    if (typeof row.id !== 'number' || !row.short_code) continue;

    const desired = { shortCode: row.short_code, content: row.content ?? '' };
    const node = mirrored.get(row.id);

    if (node?.deletedAt) continue;

    if (!node) {
      await createUnlessRaced(
        () =>
          client.mutation({
            createChatCannedResponse: {
              __args: {
                data: { ...desired, chatwootCannedResponseId: row.id, lastSyncedAt: now, syncError: '' },
              },
              id: true,
            },
          }),
        async () => null,
      );
      updated += 1;
      continue;
    }

    const changes = onlyChanged(desired, node as unknown as Record<string, unknown>);

    if (Object.keys(changes).length === 0) continue;

    await client.mutation({
      updateChatCannedResponse: {
        __args: { id: node.id, data: { ...changes, lastSyncedAt: now, syncError: '' } },
        id: true,
      },
    });
    updated += 1;
  }

  // Borrada en Chatwoot: se borra aquí también. Solo las que llegaron a estar
  // en los dos lados; una fila sin id todavía está esperando su alta.
  const live = new Set(rows.map((row) => row.id));
  let deleted = 0;

  for (const [chatwootId, node] of mirrored) {
    if (live.has(chatwootId) || node.deletedAt) continue;

    await client.mutation({
      deleteChatCannedResponse: { __args: { id: node.id }, id: true },
    });
    deleted += 1;
  }

  // Y al final, lo que va en el otro sentido: las filas que nunca llegaron a
  // Chatwoot. Si el POST falló —Chatwoot caído, o un atajo que ya existía— la
  // fila se quedaba solo en Twenty y **nada la reintentaba** salvo que alguien
  // la editara a mano (#82). Mientras tanto la respuesta funciona en la bandeja,
  // porque el composer la lee del CRM, y no existe para quien use el panel de
  // Chatwoot.
  //
  // Va después del bucle de borrado a propósito: lo que se sube ahora tiene id y
  // no está en el listado de esta vuelta, así que al revés se borraría solo.
  const byShortCode = new Map<string, ChatwootCanned>();

  for (const row of rows) {
    if (row.short_code) byShortCode.set(row.short_code.trim(), row);
  }

  let pushed = 0;
  let failed = 0;

  for (const row of pending) {
    const shortCode = row.shortCode?.trim();

    // A medio escribir: no es pendiente de subir, es pendiente de terminar.
    if (!shortCode || !row.content?.trim()) continue;

    const twin = byShortCode.get(shortCode);

    if (twin && typeof twin.id === 'number') {
      // Chatwoot no admite dos atajos iguales en una cuenta
      // (`validates :short_code, uniqueness: { scope: :account_id }`). Con el
      // mismo texto es la misma respuesta y basta con adoptar su id; con otro
      // texto la decisión es del agente, y el error se la explica en vez de
      // reintentar un 422 cada quince minutos.
      if ((twin.content ?? '') === row.content) {
        await markSynced(client, row.id, { chatwootCannedResponseId: twin.id });
        pushed += 1;
      } else {
        await markFailed(
          client,
          row.id,
          `El atajo «${shortCode}» ya existe en Chatwoot con otro texto: cambiá el atajo, o igualá el texto`,
        );
        failed += 1;
      }

      continue;
    }

    const result = await pushCannedCreated(ctx, row.id, client);

    if (result.ok) pushed += 1;
    else failed += 1;
  }

  return { checked: rows.length, updated, deleted, pushed, failed };
};
