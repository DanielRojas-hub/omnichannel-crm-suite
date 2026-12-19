import { type Dispatch, type MutableRefObject, type SetStateAction, useCallback, useRef } from 'react';

import type { Conversation } from './chat-types';
import { type Hold, applyHolds, holdFor } from './inbox-merge';

/**
 * Los cambios optimistas sobre las conversaciones de la lista.
 *
 * Una operación —resolver, posponer, asignar— se ve en la fila al instante, y se
 * sostiene sobre lo que traigan los latidos hasta que el espejo la confirma o
 * caduca (`applyHolds`). Sin eso, entre el parche y el webhook pasa más de un
 * latido y el cambio se desharía un segundo para volver después.
 */
export const useOptimisticHolds = (
  rowsRef: MutableRefObject<Conversation[]>,
  setRows: Dispatch<SetStateAction<Conversation[]>>,
) => {
  const holdsRef = useRef<Map<string, Hold>>(new Map());

  const applyPatch = useCallback(
    (id: string, patch: Partial<Conversation>) => {
      const row = rowsRef.current.find((entry) => entry.id === id);

      holdsRef.current.set(id, holdFor(row, patch, Date.now()));
      setRows((previous) =>
        previous.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
      );
    },
    [rowsRef, setRows],
  );

  /**
   * Al fallar se revierte **solo lo que se tocó**, no la fila entera: si el
   * latido trajo datos frescos de otros campos mientras la operación estaba en
   * vuelo, no hay por qué llevárselos por delante.
   */
  const revertPatch = useCallback(
    (id: string) => {
      const hold = holdsRef.current.get(id);

      holdsRef.current.delete(id);

      if (!hold) return;

      setRows((previous) =>
        previous.map((entry) => (entry.id === id ? { ...entry, ...hold.before } : entry)),
      );
    },
    [setRows],
  );

  /** Las filas recién leídas, con los cambios optimistas vivos encima. */
  const holdOver = useCallback(
    (rows: Conversation[]) => applyHolds(rows, holdsRef.current, Date.now()),
    [],
  );

  return { applyPatch, revertPatch, holdOver };
};
