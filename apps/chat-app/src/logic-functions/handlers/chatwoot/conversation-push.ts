import { CoreApiClient } from 'twenty-client-sdk/core';

import { type ChatwootStatus, chatwootStatusOf, mirrorStatusOf } from 'src/shared/conversation-status';

import type { ChatwootAgent } from './assignee';
import {
  type OperationContext,
  assign,
  listAgents,
  setLabels,
  setPriority,
  toggleStatus,
} from './operations';
import { failure } from 'src/shared/operation-errors';

// Lo que un agente cambia en la ficha de la conversación, llevado a Chatwoot.
//
// POR QUÉ HACE FALTA
// La conversación es un espejo de Chatwoot: el webhook escribe estado,
// prioridad, agente, etiquetas y la fecha de posponer, y hasta ahora solo en ese
// sentido. Desde que las
// acciones viven en la propia ficha —el panel lateral de la bandeja es la ficha
// nativa, sin otro panel al lado—, esos campos se editan ahí, y sin esto la
// edición cambiaría solo la copia de Twenty hasta que el webhook siguiente la
// pisara.
//
// CÓMO NO SE MUERDE LA COLA
// El evento de Twenty dice quién hizo el cambio (`workspaceMemberId`, del
// contexto de autenticación). El webhook escribe con el token de la app, sin
// miembro: esas escrituras no se empujan. Y el eco de lo que sí se empuja vuelve
// con los mismos valores, que `onlyChanged` descarta antes de escribir, así que
// ni siquiera genera un evento.
//
// SI CHATWOOT DICE QUE NO
// Se devuelve a la ficha el valor anterior de lo que falló, y solo de eso. Una
// ficha que dice «urgente» cuando Chatwoot no lo aceptó miente justo en el dato
// por el que se mira.
//
// POSPONER DESDE LA FICHA (2026-09-26)
// Los comandos de posponer se fueron: ahora se pone la fecha en «Pospuesto
// hasta». Una fecha futura pospone la conversación hasta entonces, en una sola
// llamada. Una fecha pasada no se manda: Chatwoot la aceptaría, y una de hace más
// de tres días no despertaría nunca. Una resuelta no se pospone, como en el menú
// de la fila: primero se reabre. Borrar la fecha de una pospuesta la reabre
// (decisión del dueño). Lo rechazado vuelve atrás en la ficha sin llamar a
// Chatwoot.
//
// El equipo ya no se empuja: el campo está oculto y es de solo lectura, y el
// dueño quiere fuera la asignación de equipos (2026-09-26).

export type ConversationSnapshot = {
  displayId?: number | null;
  status?: string | null;
  priority?: string | null;
  labels?: string[] | null;
  assigneeMemberId?: string | null;
  snoozedUntil?: string | null;
};

/** Lo que vuelve atrás en la ficha si el paso falla: por defecto, el estado. */
type Revertible = 'status' | 'snoozedUntil';

export type PushStep =
  | { kind: 'status'; status: ChatwootStatus; snoozedUntil?: string; reverts?: Revertible[] }
  | { kind: 'refused'; reason: string; reverts: Revertible[] }
  | { kind: 'priority'; priority: string | null }
  | { kind: 'labels'; labels: string[] }
  | { kind: 'assignee'; memberId: string | null };

const touched = (updatedFields: string[], ...names: string[]) =>
  names.some((name) => updatedFields.includes(name));

/** Un instante del espejo, comparado como número: el mismo instante puede venir escrito de dos formas. */
const instantOf = (value: string | null | undefined): number | null => {
  if (!value) return null;

  const ms = Date.parse(value);

  return Number.isNaN(ms) ? null : ms;
};

const sameList = (left: string[] | null | undefined, right: string[] | null | undefined) => {
  const a = [...(left ?? [])].sort();
  const b = [...(right ?? [])].sort();

  return a.length === b.length && a.every((value, index) => value === b[index]);
};

/**
 * Qué hay que llevar a Chatwoot. Pura, y es la que decide si una edición se
 * empuja: se mira `updatedFields` **y** que el valor cambiara de verdad, porque
 * una relación aparece en `updatedFields` con dos nombres (`assigneeMember` y
 * `assigneeMemberId`) y un campo puede figurar con el mismo valor.
 *
 * Estado y prioridad van en minúsculas: el espejo guarda los SELECT en
 * MAYÚSCULAS y Chatwoot solo acepta los suyos. Un estado vacío no se empuja:
 * Chatwoot no tiene «sin estado».
 *
 * La fecha de posponer manda sobre el estado cuando cambian juntos: una fecha
 * futura es «pospuesta hasta entonces», así que va en la misma llamada. `now`
 * se recibe para poder probarla.
 */
export const planConversationPush = (
  updatedFields: string[],
  before: ConversationSnapshot,
  after: ConversationSnapshot,
  now: Date = new Date(),
): PushStep[] => {
  const steps: PushStep[] = [];
  const statusChanged =
    touched(updatedFields, 'status') && mirrorStatusOf(before.status) !== mirrorStatusOf(after.status);
  const dateChanged =
    touched(updatedFields, 'snoozedUntil') && instantOf(before.snoozedUntil) !== instantOf(after.snoozedUntil);
  let statusDone = false;

  if (dateChanged) {
    const date = instantOf(after.snoozedUntil);
    const reverts: Revertible[] = statusChanged ? ['status', 'snoozedUntil'] : ['snoozedUntil'];

    if (date !== null) {
      if (date <= now.getTime()) {
        steps.push({ kind: 'refused', reason: 'the snooze date is in the past', reverts });
      } else if (mirrorStatusOf(after.status) === 'RESOLVED') {
        steps.push({ kind: 'refused', reason: 'a resolved conversation is not snoozed: reopen it first', reverts });
      } else {
        steps.push({ kind: 'status', status: 'snoozed', snoozedUntil: new Date(date).toISOString(), reverts });
      }

      statusDone = true;
    } else if (!statusChanged && mirrorStatusOf(after.status) === 'SNOOZED') {
      // Borrar la fecha de una pospuesta la reabre (decisión del dueño). Si
      // falla, vuelve la fecha: el estado no se tocó en la ficha.
      steps.push({ kind: 'status', status: 'open', reverts: ['snoozedUntil'] });
      statusDone = true;
    }
  }

  if (statusChanged && !statusDone) {
    const status = chatwootStatusOf(after.status);

    // Si la fecha se vació en la misma edición, vuelve con el estado.
    if (status) steps.push({ kind: 'status', status, ...(dateChanged ? { reverts: ['status', 'snoozedUntil'] as Revertible[] } : {}) });
  }

  if (touched(updatedFields, 'priority') && (before.priority ?? null) !== (after.priority ?? null)) {
    steps.push({ kind: 'priority', priority: after.priority ? after.priority.toLowerCase() : null });
  }

  if (touched(updatedFields, 'labels') && !sameList(before.labels, after.labels)) {
    steps.push({ kind: 'labels', labels: after.labels ?? [] });
  }

  if (
    touched(updatedFields, 'assigneeMember', 'assigneeMemberId') &&
    (before.assigneeMemberId ?? null) !== (after.assigneeMemberId ?? null)
  ) {
    steps.push({ kind: 'assignee', memberId: after.assigneeMemberId ?? null });
  }

  return steps;
};

/**
 * El agente de Chatwoot de un miembro de Twenty: la misma correlación que el
 * espejo usa en el otro sentido (`matchAgentToWorkspaceMember`), primero por el
 * `twenty_member_id` que se escribe al aprovisionar y después por email. Ambiguo
 * es null: nunca se asigna a quien no es.
 */
export const agentIdForMember = (
  agents: ChatwootAgent[],
  memberId: string,
  memberEmail: string | null,
): number | null => {
  const byId = agents.filter((agent) => agent.custom_attributes?.twenty_member_id === memberId);

  if (byId.length === 1) return byId[0].id;

  const email = memberEmail?.trim().toLowerCase();

  if (!email) return null;

  const byEmail = agents.filter((agent) => agent.email?.trim().toLowerCase() === email);

  return byEmail.length === 1 ? byEmail[0].id : null;
};

/** Lo que se devuelve a la ficha cuando Chatwoot rechazó estos pasos. */
export const revertDataFor = (
  steps: PushStep[],
  before: ConversationSnapshot,
): Record<string, unknown> => {
  const data: Record<string, unknown> = {};

  for (const step of steps) {
    if (step.kind === 'status' || step.kind === 'refused') {
      const reverts = step.reverts ?? ['status'];

      if (reverts.includes('status')) data.status = mirrorStatusOf(before.status);
      if (reverts.includes('snoozedUntil')) data.snoozedUntil = before.snoozedUntil ?? null;
    }
    if (step.kind === 'priority') data.priority = before.priority ?? null;
    if (step.kind === 'labels') data.labels = before.labels ?? [];
    if (step.kind === 'assignee') data.assigneeMemberId = before.assigneeMemberId ?? null;
  }

  return data;
};

type Outcome = { ok?: boolean; error?: string };

const agentsOf = (data: unknown): ChatwootAgent[] => {
  if (Array.isArray(data)) return data as ChatwootAgent[];

  const payload = (data as { payload?: unknown } | null)?.payload;

  return Array.isArray(payload) ? (payload as ChatwootAgent[]) : [];
};

const runStep = async (
  ctx: OperationContext,
  client: CoreApiClient,
  conversationId: number,
  step: PushStep,
): Promise<Outcome> => {
  switch (step.kind) {
    case 'status':
      // Sin fecha, «Pospuesta» en el campo Estado es «hasta que conteste».
      return toggleStatus(ctx, {
        conversationId,
        status: step.status,
        ...(step.snoozedUntil ? { snoozedUntil: step.snoozedUntil } : {}),
      });
    case 'refused':
      // Sin llamar a Chatwoot: lo que decide es la regla, y la ficha vuelve atrás.
      return failure('INVALID_REQUEST', step.reason);
    case 'priority':
      return setPriority(ctx, { conversationId, priority: step.priority });
    case 'labels':
      return setLabels(ctx, { conversationId, labels: step.labels });
    case 'assignee': {
      if (!step.memberId) return assign(ctx, { conversationId, assigneeId: null });

      const [agents, member] = await Promise.all([
        listAgents(ctx),
        client.query({
          workspaceMember: {
            __args: { filter: { id: { eq: step.memberId } } },
            id: true,
            userEmail: true,
          },
        }),
      ]);

      if ((agents as Outcome).ok === false) return agents as Outcome;

      const agentId = agentIdForMember(
        agentsOf((agents as { data?: unknown }).data),
        step.memberId,
        (member.workspaceMember as { userEmail?: string | null } | null)?.userEmail ?? null,
      );

      if (agentId === null) {
        return failure('MEMBER_NOT_IN_CHATWOOT', 'that member has no agent in Chatwoot, or more than one');
      }

      return assign(ctx, { conversationId, assigneeId: agentId });
    }
  }
};

/**
 * Empuja los pasos a Chatwoot, uno detrás de otro, y devuelve a la ficha lo que
 * falló. En serie y no en paralelo: son como mucho cuatro llamadas, y así un
 * fallo de sesión no deja varias escrituras a medias compitiendo.
 */
export const pushConversationEdit = async (
  ctx: OperationContext,
  recordId: string,
  steps: PushStep[],
  before: ConversationSnapshot,
  displayId: number | null | undefined,
) => {
  const client = new CoreApiClient();
  const failed: { step: PushStep; error: string }[] = [];

  for (const step of steps) {
    try {
      const outcome = typeof displayId === 'number'
        ? await runStep(ctx, client, displayId, step)
        : failure('INVALID_REQUEST', 'the conversation has no Chatwoot number');

      if (outcome?.ok === false) failed.push({ step, error: outcome.error ?? 'Chatwoot refused it' });
    } catch (caught) {
      failed.push({ step, error: caught instanceof Error ? caught.message : 'the call failed' });
    }
  }

  if (failed.length > 0) {
    await client.mutation({
      updateChatConversation: {
        __args: {
          id: recordId,
          data: revertDataFor(failed.map((entry) => entry.step), before),
        },
        id: true,
      },
    });
  }

  return {
    ok: failed.length === 0,
    pushed: steps.length - failed.length,
    failed: failed.map((entry) => ({ kind: entry.step.kind, error: entry.error })),
  };
};
