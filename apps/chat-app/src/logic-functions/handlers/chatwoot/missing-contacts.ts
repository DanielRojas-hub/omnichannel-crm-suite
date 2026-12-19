import { CoreApiClient } from 'twenty-client-sdk/core';
import { kv } from 'twenty-sdk/logic-function';

import { missingContactsCursorKey } from 'src/constants/universal-identifiers';

import type { CursorStore } from './backfill';
import { callChatwoot } from './client';
import type { OperationContext } from './operations';

// Los contactos que el espejo tiene y Chatwoot ya no (#63, la mitad que faltaba
// después de #33).
//
// Chatwoot no avisa de un borrado por webhook —`ALLOWED_WEBHOOK_EVENTS` no trae
// ninguno—, así que la única forma de enterarse es preguntar. Y es la misma
// pasada que la de las conversaciones con dos diferencias:
//
//   · No hay listado del que saltarse los vistos: el barrido recorre
//     conversaciones, no contactos. Se confirma todo por turnos.
//   · No hace falta el token de administrador: Chatwoot busca el contacto en la
//     cuenta sin filtrar por el rol de quien pregunta
//     (`contacts_controller.rb`, `Current.account.contacts.find`), así que un
//     404 es «no existe en la cuenta» con cualquier token. Un 401 o un 403 no
//     son 404, y no marcan nada.
//
// Marcar y no borrar, igual que bandejas y conversaciones: el contacto conserva su
// enlace con la persona y el historial de sus conversaciones. Si la marca sobra,
// la cura el siguiente evento que traiga ese contacto (`mirror-contact.ts`).

/** Cuántos contactos se confirman contra Chatwoot en cada pasada. */
const CONFIRM_BUDGET = 25;

const kvCursor: CursorStore = {
  read: async () => (await kv.get<number>(missingContactsCursorKey, { scope: 'WORKSPACE' })) ?? 0,
  write: async (value) => {
    await kv.set(missingContactsCursorKey, value, { scope: 'WORKSPACE' });
  },
};

export type MissingContacts = {
  /** Preguntados a Chatwoot, y vivos. */
  confirmed: number;
  /** Marcados como «ya no está» en esta pasada. */
  gone: number;
  /** Estaban marcados y Chatwoot sí los tiene: vuelven. */
  restored: number;
  /** Chatwoot contestó algo que no es ni sí ni 404: se dejan como estaban. */
  confirmFailed: number;
  skipped?: string;
};

export const reconcileMissingContacts = async (
  ctx: OperationContext,
  client: CoreApiClient = new CoreApiClient(),
  cursor: CursorStore = kvCursor,
): Promise<MissingContacts> => {
  const result: MissingContacts = { confirmed: 0, gone: 0, restored: 0, confirmFailed: 0 };
  const from = await cursor.read();

  const candidates = await client.query({
    chatContacts: {
      __args: {
        filter: { chatwootContactId: { gt: from } },
        orderBy: [{ chatwootContactId: 'AscNullsLast' as const }],
        first: CONFIRM_BUDGET,
      },
      edges: { node: { id: true, chatwootContactId: true, isLive: true } },
    },
  });

  const rows = ((candidates.chatContacts?.edges ?? []) as {
    node?: { id: string; chatwootContactId?: number | null; isLive?: boolean | null };
  }[])
    .map((edge) => edge.node)
    .filter(
      (node): node is { id: string; chatwootContactId: number; isLive?: boolean | null } =>
        typeof node?.chatwootContactId === 'number',
    );

  const setLive = (id: string, isLive: boolean) =>
    client.mutation({ updateChatContact: { __args: { id, data: { isLive } }, id: true } });

  for (const row of rows) {
    const response = await callChatwoot(
      ctx.session.baseUrl,
      ctx.token,
      'GET',
      ctx.session.account(`/contacts/${row.chatwootContactId}`),
    );

    if (response.ok) {
      result.confirmed += 1;

      if (row.isLive === false) {
        await setLive(row.id, true);
        result.restored += 1;
      }

      continue;
    }

    if (response.status === 404) {
      if (row.isLive !== false) {
        await setLive(row.id, false);
        result.gone += 1;
      }

      continue;
    }

    result.confirmFailed += 1;
  }

  // Con una página llena se sigue desde el último; con una corta se llegó al
  // final, y la próxima pasada empieza otra vez desde el principio.
  const last = rows[rows.length - 1]?.chatwootContactId;

  await cursor.write(rows.length < CONFIRM_BUDGET || typeof last !== 'number' ? 0 : last);

  return result;
};
