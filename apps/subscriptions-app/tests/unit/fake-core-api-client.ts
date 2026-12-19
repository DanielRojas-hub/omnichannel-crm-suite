import type { CoreApiClient } from 'twenty-client-sdk/core';

// Un `CoreApiClient` de mentira, para probar el espejo sin red.
//
// POR QUÉ HACE FALTA
// `mirrorConversation`, `mirrorMessage` y `findCompanyId` reciben el cliente
// como parámetro, así que se les puede dar uno que conteste con lo que la
// prueba decida y que apunte cada mutación. Hasta ahora la regla central del
// espejo —«escribir solo lo presente», las excepciones de asignado y snooze, la
// guarda del último mensaje— solo se comprobaba a mano contra la instancia.
//
// CÓMO CONTESTA
// Cada `query` y cada `mutation` de genql es un objeto con **una** clave raíz:
// `{ chatConversations: { __args, edges } }`, `{ updateChatConversation: {…} }`.
// El falso mira esa clave y responde con lo que haya en `responses`; si no hay
// nada, devuelve una conexión vacía o un `null`, que es lo que la lógica trata
// como «no existe». Las mutaciones se graban enteras, con sus `__args`, que es
// lo que las pruebas miran.

type Selection = Record<string, unknown>;

/** Lo que devuelve una consulta, o una función que lo calcula a partir de la selección. */
export type FakeResponse = unknown;

type Computed = (selection: Selection) => unknown;

const resolve = (prepared: FakeResponse, selection: Selection): unknown =>
  typeof prepared === 'function' ? (prepared as Computed)(selection) : prepared;

export type RecordedMutation = {
  name: string;
  args: Record<string, unknown>;
};

/** Cuando la conexión no tiene respuesta preparada: sin filas. */
const emptyFor = (name: string): unknown =>
  /s$/.test(name) ? { edges: [], totalCount: 0 } : null;

export class FakeCoreApiClient {
  readonly queries: { name: string; args: Record<string, unknown> }[] = [];
  /** La selección entera de cada consulta (qué campos pidió), en el mismo orden que `queries`. */
  readonly selections: { name: string; selection: Selection }[] = [];
  readonly mutations: RecordedMutation[] = [];
  private readonly responses: Record<string, FakeResponse>;

  // Sin propiedad de parámetro en el constructor: Node en modo «strip-only» no
  // la admite, y es el modo con el que corren estas pruebas.
  constructor(responses: Record<string, FakeResponse> = {}) {
    this.responses = responses;
  }

  private rootOf(selection: Selection): [string, Selection] {
    const keys = Object.keys(selection);

    if (keys.length !== 1) {
      throw new Error(
        `el cliente falso espera una sola clave raíz y llegaron ${keys.length}: ${keys.join(', ')}`,
      );
    }

    return [keys[0], (selection[keys[0]] ?? {}) as Selection];
  }

  async query(selection: Selection): Promise<Record<string, unknown>> {
    const [name, inner] = this.rootOf(selection);

    this.queries.push({ name, args: (inner.__args ?? {}) as Record<string, unknown> });
    this.selections.push({ name, selection: inner });

    const value = resolve(this.responses[name], inner);

    return { [name]: value === undefined ? emptyFor(name) : value };
  }

  async mutation(selection: Selection): Promise<Record<string, unknown>> {
    const [name, inner] = this.rootOf(selection);
    const args = (inner.__args ?? {}) as Record<string, unknown>;

    this.mutations.push({ name, args });

    const value = resolve(this.responses[name], inner);

    // Una mutación devuelve el registro con su id; si la prueba no dice cuál,
    // uno reconocible.
    return { [name]: value === undefined ? { id: `${name}-id` } : value };
  }

  /** Las mutaciones con ese nombre, en orden. */
  mutationsNamed(name: string): RecordedMutation[] {
    return this.mutations.filter((entry) => entry.name === name);
  }

  /** Para pasarlo donde se espera el cliente de verdad. */
  asClient(): CoreApiClient {
    return this as unknown as CoreApiClient;
  }
}

/** Una conexión de genql con estos nodos. */
export const connection = <T>(nodes: T[]) => ({
  edges: nodes.map((node) => ({ node })),
  totalCount: nodes.length,
});
