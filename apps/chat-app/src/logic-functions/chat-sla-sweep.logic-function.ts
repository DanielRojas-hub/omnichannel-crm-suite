import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { CHAT_SLA_SWEEP_FN } from 'src/constants/universal-identifiers';
import { wakeSnoozedNotices } from 'src/logic-functions/handlers/chatwoot/notify';
import { sweepSla } from 'src/logic-functions/handlers/chatwoot/sla-sweep';

// Recalcula el semáforo de SLA de las conversaciones sin resolver, y lo apaga
// en las resueltas que todavía lo lleven (#132).
//
// POR QUÉ UN CRON Y NO EL RECEPTOR DE WEBHOOKS
// El SLA cambia **por el paso del tiempo**, no por un evento. Una conversación
// que nadie toca pasa de «a tiempo» a «vencida» sin que Chatwoot mande nada,
// que es justamente el caso que hay que ver venir. Calcularlo solo al recibir un
// webhook dejaría en verde precisamente lo que se está escapando.
//
// Corre cada cinco minutos, que es la resolución con la que un jefe de soporte
// mira esto. Más fino no aporta y multiplica escrituras.
//
// SOBRE EL CRON: FUNCIONA, PERO COSTÓ ENTENDER POR QUÉ NO LO PARECÍA
// Durante un tiempo esto se dio por roto: los trabajos se encolaban en
// `logic-function-queue`, se marcaban completados, y no escribían nada ni
// dejaban un `console.log` en los logs. El mismo handler por la ruta HTTP sí
// funcionaba.
//
// No era la plataforma. Los disparadores de cron ejecutan en el **worker**, y
// las rutas HTTP en el **servidor**. Twenty le pasa `SERVER_URL` a la función
// como `TWENTY_API_URL`, que es contra quien habla `CoreApiClient`; en local
// vale `http://localhost:3000`, que dentro del contenedor del worker no es
// nadie. El cuerpo corría y moría en el primer `fetch`. Y moría callado porque
// `LogicFunctionTriggerJob` se traga los errores no reintentables sin
// registrarlos, así que el trabajo quedaba «completado».
//
// Arreglado en `infra/docker-compose.yml`, donde el worker comparte ahora el
// namespace de red del servidor. Verificado: se ensució a mano el `slaState` de
// una conversación y el barrido de las 22:50 lo corrigió solo.

const handler = async () => {
  const client = new CoreApiClient();
  const now = new Date();

  // Lo que espera respuesta, y las resueltas que aún llevan semáforo (#132).
  // El detalle, en `handlers/chatwoot/sla-sweep.ts`.
  const barrido = await sweepSla(client, now);

  // Los avisos pospuestos que ya vencieron (#12). Van al final y con su propio
  // fallo blando: si esto falla, el SLA de arriba ya quedó escrito.
  let despertados = 0;

  try {
    despertados = await wakeSnoozedNotices(client, now);
  } catch (error) {
    console.warn(
      `chat-sla-sweep: no se pudieron despertar los avisos pospuestos: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return { ok: true, ...barrido, despertados };
};

export default defineLogicFunction({
  universalIdentifier: CHAT_SLA_SWEEP_FN,
  name: 'chat-sla-sweep',
  description:
    'Recomputes the SLA state of unresolved conversations and clears it on resolved ones. Chatwoot’s SLA is a paid feature; this one is computed from the data its webhook already sends.',
  timeoutSeconds: 60,
  // Además del cron, una ruta para relanzarla a mano. Un barrido periódico que
  // solo se puede esperar es difícil de operar: cuando algo se ve mal, lo
  // primero que uno quiere es volver a pasarlo y mirar el resultado.
  httpRouteTriggerSettings: {
    path: '/chat/sla-sweep',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  // También como paso de workflow. No sustituye al cron —ese es el que manda y
  // viaja con la app—: es la puerta para que un workspace lo encadene a su
  // manera, con su propio horario o seguido de un aviso.
  //
  // Sin entrada: el barrido no necesita que le digan nada. La salida sí se
  // declara, para que un paso posterior pueda ramificar sobre `actualizadas`
  // —avisar solo cuando algo cambió de color, por ejemplo.
  workflowActionTriggerSettings: {
    label: 'Recompute the chat SLA',
    icon: 'IconAlarm',
    inputSchema: [],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'OK' },
          revisadas: { type: 'number', label: 'Conversations checked' },
          actualizadas: { type: 'number', label: 'Conversations updated' },
          despertados: { type: 'number', label: 'Snoozed notices that came back' },
        },
      },
    ],
  },
  cronTriggerSettings: { pattern: '*/5 * * * *' },
  handler,
});
