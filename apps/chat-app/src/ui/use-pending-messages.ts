import { useCallback, useRef, useState } from 'react';

import type { Message } from './chat-types';
import {
  type Pending,
  agePending,
  confirmPendingIn,
  failPendingIn,
  prunePendingFor,
} from './inbox-merge';

/**
 * Las burbujas que el agente ya mandó y que todavía no han vuelto por el
 * webhook.
 *
 * No viven dentro del hilo: se funden con él al pintar (`unechoed` + `ghostOf`),
 * así que la relectura del hilo puede seguir reemplazando su array entero sin
 * reconciliar nada. Las transiciones son funciones puras de `inbox-merge.ts`.
 */
export const usePendingMessages = () => {
  const [pending, setPending] = useState<Pending[]>([]);
  const counterRef = useRef(0);

  /** Una burbuja nueva, «enviando». Devuelve su clave. */
  const addPending = useCallback((conversationId: string, content: string, isPrivate: boolean, inReplyToId: number | null = null) => {
    counterRef.current += 1;

    const key = `p${counterRef.current}`;

    setPending((previous) => [
      ...previous,
      {
        key,
        conversationId,
        content,
        isPrivate,
        createdAt: Date.now(),
        chatwootMessageId: null,
        inReplyToId,
        state: 'sending',
      },
    ]);

    return key;
  }, []);

  const failPending = useCallback((key: string, keepAsUnconfirmed: boolean) => {
    setPending((previous) => failPendingIn(previous, key, keepAsUnconfirmed));
  }, []);

  const confirmPending = useCallback((key: string, chatwootMessageId: number | null) => {
    setPending((previous) => confirmPendingIn(previous, key, chatwootMessageId));
  }, []);

  /** Retira las de una conversación cuyo eco ya está en su hilo. */
  const prunePending = useCallback((conversationId: string, rows: Message[]) => {
    setPending((previous) => prunePendingFor(previous, conversationId, rows));
  }, []);

  /** Las envejece. Se llama en cada latido, sin temporizadores sueltos. */
  const expirePending = useCallback(() => {
    setPending((previous) => agePending(previous, Date.now()));
  }, []);

  return { pending, addPending, failPending, confirmPending, prunePending, expirePending };
};
