# ¿Aguantan repetirse las funciones que envían?

Revisión del 2026-10-22, tras meter el worker de Twenty dentro de `twenty-server` (#340) y
Sidekiq dentro de `chatwoot-rails` (#339). Al parar, `main.ts` de Twenty sale con
`process.exit(0)` sin esperar al worker, así que un trabajo puede cortarse a medias. La
pregunta es si eso, o cualquier caída, puede hacer que algo le llegue **dos veces** a un
cliente.

Todo lo que sale hacia fuera sale por Chatwoot, y solo desde `chat-app`. `subscriptions-app` no
llama a nadie de fuera: instala workflows que usan dos acciones de `chat-app`,
`chat-notify-template` y `chat-notify-message`. No hay cliente de correo, SMS ni Twilio
propio.

## Lo que hace Twenty con un trabajo cortado

- **Un workflow cortado no se repite entero.** BullMQ relanza el `RunWorkflowJob` atascado,
  pero `startWorkflowExecution` sale sin hacer nada si la ejecución ya está en `RUNNING`
  (`run-workflow.job.ts`). La ejecución se queda atascada; el cron de ejecuciones atascadas
  solo las marca en el registro (modo de vigilancia), no las termina ni las retoma.
- **El peligro está en el siguiente cron.** Si lo que impide volver a enviar se escribe
  *después* de enviar y el corte cae entre las dos cosas, el siguiente cron vuelve a
  elegir ese registro.
- Nuestro cliente de Chatwoot (`client.ts`) no reintenta, y Chatwoot no deduplica: no se le
  pasa `echo_id` (que allí solo es un `attr_accessor`) y `source_id` no es único.

## Camino por camino

| Camino | Cómo se dispara | Qué lo protege | ¿Aguanta repetirse? |
|---|---|---|---|
| Adjuntos y notas de voz (`attachments.ts`) | evento `attachment.created` + cron cada minuto | **Marca y después envía**: `SENDING` antes de mandar, `SENT`/`FAILED` después; un `SENDING` de más de 5 min pasa a `FAILED` y no se reenvía | **Sí.** Un corte deja el adjunto en `FAILED`, sin reenvío. Queda una carrera teórica: el `mark` no es comparar-y-escribir, y el candado por conversación tampoco es atómico |
| «Pago recibido» (`apply-payment` → filtro → aviso) | evento `payment.upserted` | `apply-payment` reclama el pago con `appliedAt IS NULL`; una repetición sale con `applied: false` y el filtro corta el aviso | **Sí.** Si el corte cae entre el reclamo y el aviso, el aviso **se pierde**, no se duplica |
| **«Vence pronto» y «La prueba termina»** (`expiring/remind` → `expiring/mark`) | cron diario y **cron cada 5 min** | `reminderSentAt`, que `needsReminder` mira al buscar… pero se escribe **después** de enviar (`catalog.ts`, orden `remind` → `mark`) | **No.** Un corte entre el aviso y la marca vuelve a enviar en el siguiente cron: al día siguiente o **a los 5 minutos** en las pruebas. Además el resto del bucle se queda sin hacer, con la ejecución atascada |
| «Venció» y «Terminó la prueba» | evento `subscription.updated` con `status = EXPIRED` | solo el cambio de estado (el barrido elige `ACTIVE` y pone `EXPIRED`) | **Casi.** Un corte no repite el workflow. Duplicaría si el trabajo que crea la ejecución (`CallDatabaseEventTriggerJobsJob`) se repitiera después de crearla: una ventana de milisegundos |
| «Empezó la prueba» y «Bienvenida» | evento `payment.updated` / `person.updated` | solo el filtro del disparador | **Casi**, por lo mismo que la fila de arriba |
| Mensaje y plantilla desde la Bandeja (`/chat/send-message`, `/chat/send-template`) | petición HTTP de una persona | ninguna en el servidor; la Bandeja desactiva el botón mientras envía | **No le afecta el corte del worker** (va por HTTP). Pero si el servidor se reinicia a media petición, el texto vuelve al borrador aunque quizá ya salió, e invita a reenviarlo a mano. La plantilla sí queda como «sin confirmar» |
| Macro de Chatwoot (`/chat/execute-macro`, también herramienta de IA) | HTTP, IA o paso de workflow | ninguna | Una macro puede llevar `send_message`. Hoy no hay ningún workflow que la use |
| Resolver una conversación (`toggle_status`) | HTTP, IA, paso o edición en Twenty | se salta las ediciones que escribe la propia app | Puede hacer que Chatwoot mande su encuesta CSAT si la bandeja la tiene activa. Repetir el mismo estado no la vuelve a mandar (**inferencia**: no lo probé) |

**En producción hoy no sale nada de esto a clientes:** los pasos de aviso están quitados a
propósito (CLAUDE.md, desde 2026-09-11). El riesgo de «vence pronto» y «la prueba termina» es
latente: aparece el día que se vuelvan a poner.

## Qué cambiar

1. **Recordatorios: marcar antes de enviar** (#341, hecho en #344). En el bucle de «vence pronto» y «la prueba
   termina», poner `expiring/mark` antes de `expiring/remind`. Un corte entonces pierde un
   recordatorio en vez de mandarlo dos veces, que es lo mismo que ya pasa con los adjuntos y
   con «pago recibido».
   - Hoy un aviso que falla también se marca (`continueOnFailure: true`), así que eso no
     cambia.
   - Es el único camino que de verdad no aguanta repetirse.
2. **El borrador de la Bandeja** (#342, hecho en #345): tras un error de transporte en un texto,
   dejarlo como «sin confirmar», como ya hace la plantilla, en vez de devolverlo al
   borrador. Así no invita a reenviar algo que quizá salió.
3. Lo demás aguanta o se queda en una ventana de milisegundos que no compensa cerrar.
