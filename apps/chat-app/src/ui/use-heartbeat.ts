import { type MutableRefObject, useCallback, useEffect, useRef } from 'react';

// EL LATIDO DE LA BANDEJA: CUÁNDO, NO QUÉ
//
// Lo que hace cada latido —preguntar si algo se movió y releer lo que haga
// falta— vive en la bandeja, porque depende de la lista y del hilo. Aquí está
// cuándo: la cadencia, que se degrada cuando no pasa nada, y el bucle que se
// reprograma y se puede adelantar.
//
// Refresco por polling, y **no hay alternativa**: el sandbox tiene origen opaco y
// el navegador le corta WebSocket y EventSource (ADR-0001). Lo caro no es la
// frecuencia sino lo que se pide, y el latido pide solo agregados
// (`fetchPulse`); ver `docs/tres-huecos-medidas-alternas.md`, §1.2.

// Cadencias del latido, según lo que haga tiempo que no pasa nada.
export const BEAT_ACTIVE_MS = 1000;
export const BEAT_IDLE_MS = 5000;
export const BEAT_ASLEEP_MS = 30000;

export const ACTIVE_WINDOW_MS = 2 * 60_000;
export const IDLE_WINDOW_MS = 10 * 60_000;

/**
 * Cuánto esperar hasta el siguiente latido, según cuánto hace que no pasa nada.
 *
 * La señal de actividad no es «el agente tecleó»: es «pasa algo». El propio
 * latido pone el reloj a cero cuando el servidor se mueve, así que un agente que
 * solo está leyendo una conversación viva no se degrada. Sin eso, el backoff
 * estrangularía justo a quien está atendiendo en silencio.
 */
export const beatDelay = (idleMs: number): number => {
  if (idleMs < ACTIVE_WINDOW_MS) return BEAT_ACTIVE_MS;
  if (idleMs < IDLE_WINDOW_MS) return BEAT_IDLE_MS;

  return BEAT_ASLEEP_MS;
};

/**
 * Si la actividad del agente adelanta el latido: solo si veníamos degradados.
 * Colgar un adelanto de cada tecla del composer dispararía una consulta por
 * pulsación, que es peor que el problema que esto arregla.
 */
export const wakesBeat = (idleMs: number): boolean => idleMs >= ACTIVE_WINDOW_MS;

export type Heartbeat = {
  /** Adelanta el siguiente latido. */
  kick: () => void;
  /** El agente hizo algo: cuenta como actividad y, si el latido dormía, lo despierta. */
  noteActivity: () => void;
  /** El servidor se movió: cuenta como actividad, sin adelantar nada. */
  markActivity: () => void;
  /** Para `useBeatLoop`. */
  kickRef: MutableRefObject<(() => void) | null>;
  nextDelay: () => number;
};

/**
 * La cadencia, separada del bucle: `kick` y `noteActivity` hacen falta antes de
 * que exista el latido, que depende de la lista y del hilo. Las dos son
 * estables entre renders.
 */
export const useHeartbeat = (): Heartbeat => {
  const kickRef = useRef<(() => void) | null>(null);
  const activityRef = useRef(Date.now());

  const kick = useCallback(() => {
    kickRef.current?.();
  }, []);

  const noteActivity = useCallback(() => {
    const now = Date.now();
    const wasIdle = wakesBeat(now - activityRef.current);

    activityRef.current = now;

    if (wasIdle) kick();
  }, [kick]);

  const markActivity = useCallback(() => {
    activityRef.current = Date.now();
  }, []);

  const nextDelay = useCallback(() => beatDelay(Date.now() - activityRef.current), []);

  return { kick, noteActivity, markActivity, kickRef, nextDelay };
};

/**
 * El bucle: un `setTimeout` que se reprograma, no un `setInterval`. Hace falta
 * poder cambiar la cadencia entre un tick y el siguiente, y poder adelantar el
 * siguiente con `kick()`.
 *
 * Ese `kick` es el que sustituyó a los tres `setTimeout(..., 1200/1500)` que
 * había sueltos por la bandeja — ninguno se limpiaba, así que cambiar de
 * conversación dentro de ese segundo disparaba igual la relectura de la
 * anterior y pisaba el hilo recién abierto.
 *
 * Se vuelve a montar cuando cambia `beat` —otro filtro, otra conversación— y
 * entonces late en el acto: es lo que carga la lista y el hilo nuevos.
 */
export const useBeatLoop = (heartbeat: Heartbeat, beat: () => Promise<void>) => {
  const { kickRef, nextDelay } = heartbeat;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = async () => {
      if (cancelled) return;

      try {
        await beat();
      } finally {
        if (!cancelled) timer = setTimeout(tick, nextDelay());
      }
    };

    kickRef.current = () => {
      if (cancelled) return;
      if (timer) clearTimeout(timer);

      void tick();
    };

    void tick();

    return () => {
      cancelled = true;

      if (timer) clearTimeout(timer);

      kickRef.current = null;
    };
  }, [beat, nextDelay, kickRef]);
};
