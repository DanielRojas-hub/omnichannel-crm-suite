import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';

// El cuerpo compartido de los comandos de ⌘K sobre conversaciones.
//
// LO QUE HAY QUE TRADUCIR, Y NO ES OBVIO
// ⌘K entrega los ids de **Twenty** de los registros seleccionados. La API de
// Chatwoot se direcciona por `display_id`, que es otro número distinto. Si se
// mandara el id de Twenty, Chatwoot respondería 404 o —peor— actuaría sobre la
// conversación equivocada de otro número. Así que lo primero es traducir.
//
// POR QUÉ EN SERIE Y NO EN PARALELO
// Chatwoot limita a 3000 peticiones por minuto y por IP, y el proxy sale por una
// sola IP para todo el workspace. Un `Promise.all` sobre cincuenta
// conversaciones seleccionadas gastaría el presupuesto de todos de golpe. En
// serie tarda más y no tumba la bandeja de nadie.

export type BulkOutcome = { hechas: number; fallidas: number; error?: string };

export const runOnSelected = async (
  recordIds: string[],
  path: string,
  body: (displayId: number) => Record<string, unknown>,
): Promise<BulkOutcome> => {
  if (recordIds.length === 0) return { hechas: 0, fallidas: 0 };

  const client = new CoreApiClient();

  const result = await client.query({
    chatConversations: {
      __args: {
        filter: { id: { in: recordIds } },
        first: recordIds.length,
      },
      edges: { node: { id: true, displayId: true } },
    },
  });

  // El tipo de `edges` se declara en vez de dejarlo inferir, y no es manía: el
  // cliente generado solo existe DESPUÉS de aplicar la app, así que la primera vez
  // que se despliega en un workspace virgen —CI, siempre— `tsc` corre contra el
  // paquete genérico de npm y estos parámetros quedan implícitamente `any`.
  // Declararlos rompe ese círculo. Ver ESQUEMA §9.
  const edges = (result.chatConversations?.edges ?? []) as {
    node?: { displayId?: number | null };
  }[];

  const displayIds = edges
    .map((edge) => edge.node?.displayId)
    .filter((value): value is number => typeof value === 'number');

  const rest = new RestApiClient();
  let hechas = 0;
  let fallidas = 0;

  for (const displayId of displayIds) {
    try {
      const response = (await rest.post(`/s/chat/${path}`, body(displayId))) as {
        ok?: boolean;
      };

      if (response?.ok === false) fallidas += 1;
      else hechas += 1;
    } catch {
      fallidas += 1;
    }
  }

  // Las que no llegaron a tener `displayId` cuentan como fallidas: son
  // conversaciones del espejo que nunca terminaron de sincronizarse, y decir
  // «5 hechas» cuando había 7 seleccionadas sería mentir por omisión.
  fallidas += recordIds.length - displayIds.length;

  return { hechas, fallidas };
};
