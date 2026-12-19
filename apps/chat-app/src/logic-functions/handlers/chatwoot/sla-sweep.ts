import { type CoreApiClient } from 'twenty-client-sdk/core';

import { onlyChanged } from 'src/logic-functions/handlers/chatwoot-webhook/diff';
import { loadReader, slaNotice } from 'src/logic-functions/handlers/chatwoot/notice-texts';
import { notifyOnce, settleSlaNotices } from 'src/logic-functions/handlers/chatwoot/notify';
import { evaluateSla } from 'src/logic-functions/handlers/chatwoot/sla';

// El barrido del semáforo de SLA. Vive aquí y no en la logic function para
// poder probarlo con un cliente falso; el porqué de que sea un cron está en
// `chat-sla-sweep.logic-function.ts`.

const BATCH_SIZE = 200;

/**
 * Lo que puede estar esperando respuesta. Las que aún no tienen estado —recién
 * creado el SELECT, hasta que el espejo lo escribe— entran: un `neq` a secas
 * las dejaría fuera sin que nada lo dijera.
 */
export const WAITING_FILTER = {
  or: [{ status: { neq: 'RESOLVED' as const } }, { status: { is: 'NULL' as const } }],
};

/**
 * Las resueltas que todavía llevan semáforo (#132).
 *
 * El espejo ya lo apaga en el evento que resuelve la conversación, pero se
 * quedaban en rojo dos casos: las que se resolvieron antes de ese arreglo, y
 * las que este mismo barrido marcó mientras no tenían estado, como pasó al
 * desplegar #72. `evaluateSla` las deja en nulo, y en la pasada siguiente ya no
 * entran aquí.
 *
 * Va en una consulta aparte para no quitarles sitio en la página a las que sí
 * esperan: la primera pasada después de desplegar puede encontrar muchas.
 */
export const RESOLVED_LIT_FILTER = {
  and: [
    { status: { eq: 'RESOLVED' as const } },
    { or: [{ slaState: { is: 'NOT_NULL' as const } }, { slaDueAt: { is: 'NOT_NULL' as const } }] },
  ],
};

type SweptConversation = {
  id: string;
  title: string | null;
  status: string | null;
  waitingSince: string | null;
  firstReplyAt: string | null;
  slaDueAt: string | null;
  slaState: string | null;
  assigneeMemberId: string | null;
  isLive?: boolean | null;
};

const readPage = async (
  client: CoreApiClient,
  filter: typeof WAITING_FILTER | typeof RESOLVED_LIT_FILTER,
): Promise<SweptConversation[]> => {
  const result = await client.query({
    chatConversations: {
      __args: { filter, first: BATCH_SIZE },
      edges: {
        node: {
          id: true,
          title: true,
          status: true,
          waitingSince: true,
          firstReplyAt: true,
          slaDueAt: true,
          slaState: true,
          assigneeMemberId: true,
          isLive: true,
        },
      },
    },
  });

  const edges: { node: unknown }[] = result.chatConversations?.edges ?? [];

  return edges.map((edge) => edge.node as SweptConversation);
};

export type SlaSweepResult = {
  /** Las que se evaluaron, de las dos consultas. */
  revisadas: number;
  /** Las que cambiaron de plazo o de color. */
  actualizadas: number;
  /** De esas, las resueltas a las que se les apagó el semáforo. */
  apagadas: number;
  /** Los avisos que se crearon (los que ya existían sin leer no cuentan). */
  avisos: number;
  /** Los avisos de SLA dados por leídos porque su semáforo se apagó (#221). */
  leidos: number;
};

export const sweepSla = async (client: CoreApiClient, now: Date): Promise<SlaSweepResult> => {
  const waiting = await readPage(client, WAITING_FILTER);
  const resolvedLit = await readPage(client, RESOLVED_LIT_FILTER);
  const result: SlaSweepResult = {
    revisadas: waiting.length + resolvedLit.length,
    actualizadas: 0,
    apagadas: 0,
    avisos: 0,
    leidos: 0,
  };

  const evaluate = async (node: SweptConversation): Promise<boolean> => {
    const verdict = evaluateSla(node, now);

    // Solo lo que cambió: Twenty apunta en el timeline cada campo presente en un
    // update, y este cron corre cada cinco minutos sobre todo lo abierto.
    //
    // Una conversación que ya no existe en Chatwoot tampoco espera: nadie
    // puede contestarla. Su «esperando desde» se vacía aquí, porque ningún
    // evento de Chatwoot va a volver a traerla (#221); si reaparece, el espejo
    // lo repone con lo que diga.
    const changes = onlyChanged(
      {
        slaDueAt: verdict.slaDueAt,
        slaState: verdict.slaState,
        ...(node.isLive === false ? { waitingSince: null } : {}),
      },
      node,
    );

    if (Object.keys(changes).length === 0) return false;

    await client.mutation({
      updateChatConversation: {
        __args: { id: node.id, data: changes },
        id: true,
      },
    });

    result.actualizadas += 1;

    // Se apagó un semáforo encendido: sus avisos hablan de algo que ya no corre.
    if (verdict.slaState === null && (node.slaState === 'DUE_SOON' || node.slaState === 'BREACHED')) {
      result.leidos += await settleSlaNotices(client, node.id);
    }

    // El aviso se crea **solo cuando el color cambia**, que es lo que
    // `onlyChanged` acaba de decidir: un SLA que lleva vencido desde el lunes no
    // vuelve a avisar cada cinco minutos. Y `notifyOnce` pone el segundo
    // cinturón, por si alguien reabre y vuelve a vencer dentro del mismo barrido.
    //
    // El destinatario ya se resolvió al espejar la asignación (ver
    // `mirror-conversation.ts` y `handlers/chatwoot/assignee.ts`): este barrido
    // solo enhebra `assigneeMemberId`, sin llamar a Chatwoot de nuevo. Queda
    // `null` cuando la conversación no tiene asignado o no se pudo correlacionar
    // con ningún `WorkspaceMember` — el aviso se crea igual, solo que sin
    // destinatario (vista de equipo en vez de personal para ese caso).
    if (verdict.slaState === 'BREACHED' || verdict.slaState === 'DUE_SOON') {
      // En el idioma y la hora de quien lo recibe, y en el tiempo que toca: «vence» o «venció» (#236).
      const texto = slaNotice(await loadReader(client, node.assigneeMemberId), {
        breached: verdict.slaState === 'BREACHED',
        title: node.title,
        conversationId: node.id,
        dueAt: verdict.slaDueAt ?? null,
      });

      const creado = await notifyOnce(client, {
        kind: verdict.slaState === 'BREACHED' ? 'SLA_BREACHED' : 'SLA_DUE_SOON',
        conversationId: node.id,
        workspaceMemberId: node.assigneeMemberId ?? null,
        ...texto,
      });

      if (creado === 'creado') result.avisos += 1;
    }

    return true;
  };

  for (const node of waiting) await evaluate(node);

  for (const node of resolvedLit) {
    if (await evaluate(node)) result.apagadas += 1;
  }

  return result;
};
