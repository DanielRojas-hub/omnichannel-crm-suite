# F11 — El trabajo del agente alrededor de la conversación

Lo que queda cuando la conversación ya funciona: enterarse de lo que pasa,
actuar sin ratón, y que el resto del CRM sepa que el chat existe.

## Qué se entregó

| Pieza | Dónde | En Chatwoot |
|---|---|---|
| Objeto `chatNotification` + vista «Sin leer» + ítem de navegación | `objects/`, `views/`, `navigation-menu-items/` | el módulo *Inbox* |
| Avisos de SLA vencido y por vencer | `chat-sla-sweep` | `sla_missed_*` (premium) |
| Aviso de asignación | receptor de webhooks | `conversation_assignment` |
| Comandos ⌘K: Resolver, Asignármela, Marcar urgente | `front-components/commands/`, `command-menu-items/` | la barra de comandos |
| Disponibilidad online / ocupado / ausente | cabecera de la bandeja + `chat-set-availability` | el selector del perfil |
| Pestaña «Conversaciones» en Company y Opportunity | `page-layouts/` | no existe: allí «empresa» es premium y no hay oportunidades |
| Relación conversación → oportunidad | `chat-conversation.object.ts` | — |

## Las decisiones que no son obvias

**El aviso se crea cuando el color cambia, no mientras esté mal.** El barrido de
SLA corre cada cinco minutos sobre todo lo abierto: sin freno, una conversación
vencida el lunes generaría 288 avisos al día y el módulo se convertiría en lo
primero que la gente aprende a ignorar. Hay dos barreras y las dos se probaron:
`onlyChanged` no avisa si el estado no cambió, y `notifyOnce` no duplica mientras
el aviso anterior siga sin leer. Si alguien lo marca leído y el problema vuelve,
sí se crea otro — eso ya no es ruido.

**Resolver confirma; asignarme y marcar urgente, no.** No es inconsistencia: los
comandos actúan sobre lo *seleccionado*, y en una tabla es facilísimo tener
cincuenta filas marcadas sin querer. Resolver cincuenta conversaciones las saca
de la bandeja de todo el equipo y se deshace de una en una. Cogerte una
conversación o marcarla urgente se deshace en un clic, así que el modal sobra.

**Los comandos van en serie, no en paralelo.** Chatwoot limita a 3000 peticiones
por minuto y por IP, y el proxy sale por una sola IP para todo el workspace. Un
`Promise.all` sobre cincuenta conversaciones se gastaría el presupuesto de todos
de golpe.

**«Yo» se resuelve con el token del propio miembro.** `assignToSelf` pregunta por
`/api/v1/profile` con el token que `prepare` ya eligió: si el token es mío, el
perfil es el mío. Y **falla si no hay token propio**, en vez de caer al
compartido: con el token de administrador, «asignármela» se la asignaría a otra
persona sin avisar. Lo mismo vale para la disponibilidad.

**La disponibilidad no es una herramienta de la IA.** Es la segunda operación que
se queda fuera del catálogo del asistente, después de enviar mensajes. Decir que
estás disponible es una declaración sobre una persona; un asistente marcando
«ausente» a alguien que está trabajando le quita el trabajo sin que se entere.

**La relación con la oportunidad no se deduce.** A diferencia de persona y
empresa —que salen del contacto y de su dominio de email—, esta la escribe quien
usa «Crear oportunidad desde esta conversación». Adivinarla por contacto o por
fecha daría una lista plausible y falsa, que es peor que una lista corta y
cierta.

## Dos huecos y uno cerrado

**1 · No hay badge de no leídos en la navegación.** Twenty no cuenta registros en
un ítem de menú y no hay forma de pedírselo desde una app. El número de avisos
sin leer se ve entrando en la vista, no antes. Es la única cosa del módulo *Inbox*
de Chatwoot que no tiene equivalente.

**2 · Los avisos ya tienen destinatario. (Resuelto.)** El campo existía y iba
vacío: `chatConversation` guardaba el asignado como **texto** (`assigneeName`),
sin relación a `WorkspaceMember` — el agente de Chatwoot no estaba
correlacionado con el miembro de Twenty en el espejo. Ahora `chatConversation`
tiene además `assigneeMember`, una relación real: se resuelve al espejar la
asignación con una llamada a `/agents`, cruzando
`custom_attributes.twenty_member_id` del usuario de Chatwoot (con email como
respaldo si falta). Ver `handlers/chatwoot/assignee.ts`.

Consecuencia práctica: `chatNotification.workspaceMember` ya se rellena, tanto
al asignar como en el barrido de SLA — la vista de avisos puede ser de cada uno,
no solo del equipo.

**3 · La disponibilidad se declara, no se lee.** El selector arranca en
«Disponible», que es el valor por defecto de Chatwoot, y a partir de ahí refleja
lo elegido. Si alguien se puso «ausente» ayer desde el panel de Chatwoot, aquí
verá «Disponible» hasta que vuelva a elegir. Se podría consultar al cargar la
bandeja; se decidió no gastar una petición por carga en un dato que casi nunca
cambia.

## Workflows disparados por eventos de chat

Este punto del plan **estaba cerrado por construcción** y solo faltaba decirlo:
en cuanto el espejo tuvo sus campos, cualquiera puede crear un workflow con
disparador `DATABASE_EVENT` sobre `chatConversation.updated` filtrando por
`status` o `priority`, y encadenar `FIND_RECORDS`, `UPDATE_RECORD`, `SEND_EMAIL`
o cualquiera de nuestras acciones `chat-*`. Tres recetas que funcionan hoy:

- **Escalar lo urgente**: `chatConversation.updated` con filtro `priority IS
  urgent` → `SEND_EMAIL` al responsable de la cuenta.
- **Tarea de seguimiento al resolver**: filtro `status IS resolved` →
  `CREATE_RECORD` de una tarea a los siete días.
- **Barrido a horas**: disparador `CRON` → paso «Recalcular SLA del chat» o
  «Reconciliar catálogos del chat», que se declaran como acción de workflow.

Un workflow es metadato del workspace y no viaja en el manifiesto, así que estas
son recetas para el usuario, no código nuestro. Lo que sí se puede es montarlos
por código desde la app — ver `docs/pendientes.md`.

## Cómo se verificó

| Qué | Cómo |
|---|---|
| Aviso de SLA | se ensució el `slaState` a mano; el barrido lo corrigió y creó un aviso |
| No duplica | segunda pasada sin cambios → 0 avisos; y ensuciando otra vez con el aviso aún sin leer → 0 avisos |
| Aviso de asignación | ciclo completo: comando ⌘K → Chatwoot → webhook → espejo → aviso «Asignada a Daniel Rojas» |
| `assignToSelf` | asignó la conversación 4 a «Daniel Rojas» resolviendo el «yo» con su token; contra la conversación 1, borrada upstream, devolvió 404 en vez de fingir éxito |
| Disponibilidad | `busy` cambió `account_users.availability` a 2 solo para ese usuario; el otro agente quedó intacto |
| Comandos en ⌘K | aparecen anclados en la barra al seleccionar y buscables en el menú |
| Pestañas nuevas | la de Company aparece y renderiza |
| Tema claro y oscuro | revisados los dos |

Y un fallo propio que la prueba destapó: el barrido leía
`assigneeWorkspaceMemberId`, un campo **que no existe** — lo inventé y el
typecheck lo dejó pasar porque el constructor de consultas de genql no valida
nombres desconocidos. Se quitó, y de ahí sale el hueco 2 de arriba.

El validador de definiciones también se quedaba corto: no miraba subdirectorios,
así que los tres comandos de ⌘K se desplegaban sin pasar por él. Ahora recorre en
profundidad y, para los front components —que no se pueden importar fuera del
navegador—, hace una segunda pasada estática que busca identificadores repetidos
en todo el árbol. Comprobado que esa pasada puede fallar, no solo pasar.
