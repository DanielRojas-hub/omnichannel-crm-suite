import type {
  LogicFunctionExecutionContext,
  RoutePayload,
} from 'twenty-sdk/logic-function';

import { isFailure } from './client';
import { type OperationContext, prepare } from './operations';

// Envoltorio común de las operaciones de F7.
//
// POR QUÉ ESTO Y NO UNA FÁBRICA
// Lo natural sería una función que devolviera la definición entera y ahorrara
// repetir `defineLogicFunction` en diez ficheros. No se puede: la CLI de Twenty
// **no evalúa** los módulos, los lee con el AST de TypeScript y busca una
// llamada directa a `defineLogicFunction`. Envolverla en una fábrica hace que la
// función deje de existir para la CLI, y lo peor es que no falla: el build sale
// en verde y el `plan` dice «0 to add». Se descubrió así.
//
// Así que cada operación llama a `defineLogicFunction` en su propio fichero, y
// lo único que se comparte es el cuerpo del handler, que es donde estaba la
// repetición que de verdad dolía.

export const chatOperation =
  <TBody>(run: (ctx: OperationContext, body: TBody) => Promise<unknown>) =>
  async (payload: RoutePayload, context: LogicFunctionExecutionContext) => {
    const ctx = await prepare(context);

    if (isFailure(ctx)) return ctx;

    // El mismo handler lo invocan el navegador —con el cuerpo en `payload.body`—
    // y la IA o un workflow, que pasan los argumentos en la raíz. Aceptar las
    // dos formas evita tener que duplicar la operación por llamante.
    const body = (payload?.body ?? payload ?? {}) as TBody;

    const result = await run(ctx, body);

    // `signedByMember` dice si la acción se firmó con el token propio del agente
    // o si se cayó al compartido. Sin esto, una degradación silenciosa haría que
    // toda la autoría volviera a ser de «Twenty Chat» sin que nadie se enterara.
    //
    // `workspaceMemberId` viaja por el mismo sitio y por un motivo parecido: es
    // un dato que el servidor tiene gratis y que el navegador no puede deducir.
    // La bandeja lo usa para la pestaña «Mías»; ver el comentario en
    // `OperationContext`.
    return typeof result === 'object' && result !== null
      ? {
          ...result,
          signedByMember: ctx.perMember,
          workspaceMemberId: ctx.workspaceMemberId,
        }
      : result;
  };

/**
 * Para los pasos de workflow que tienen que **verse** cuando fallan.
 *
 * El motor de Twenty marca un paso como fallido solo si el ejecutor lanza: un
 * `{ ok: false }` devuelto es SUCCESS con el error dentro. Así un aviso al
 * cliente que no salía —«la persona no tiene teléfono», «Chatwoot rechazó el
 * mensaje»— dejaba el paso en verde y nadie se enteraba de que el cliente no
 * recibió nada (#100).
 *
 * No va en `chatOperation` porque las operaciones de la bandeja sí quieren el
 * `{ ok: false }`: el navegador lo lee y enseña el error en su sitio. Esto es
 * solo para las acciones que llama un workflow, que en el catálogo de
 * Subscriptions ya llevan `continueOnFailure`: el paso sale en rojo con su
 * motivo y la ejecución sigue.
 */
export const failLoudly =
  <TArgs extends unknown[], TResult>(handler: (...args: TArgs) => Promise<TResult>) =>
  async (...args: TArgs): Promise<TResult> => {
    const result = await handler(...args);

    if (
      typeof result === 'object' &&
      result !== null &&
      (result as { ok?: unknown }).ok === false
    ) {
      const error = (result as { error?: unknown }).error;

      throw new Error(typeof error === 'string' && error !== '' ? error : 'la acción de chat falló');
    }

    return result;
  };
