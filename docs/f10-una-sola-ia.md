# F10 — Captain disuelto dentro de la IA de Twenty

> La regla que gobierna esta fase: **no se instala una segunda IA.** No hay panel
> de copiloto propio, ni hilo de chat paralelo, ni modelo aparte. Lo que Captain
> hace se traduce a herramientas, skills y agentes de fondo del asistente que
> Twenty ya trae, con su historial, su selector de modelo y sus permisos.

## Qué se entregó

| Pieza | Dónde | Equivalente en Chatwoot |
|---|---|---|
| 12 herramientas `chat-*` | ya existían, con `toolTriggerSettings` | herramientas del Copilot y del Assistant |
| Skill `chat-support` | `src/skills/chat-support.skill.ts` | las cinco tareas del composer de Captain |
| Skill `chat-knowledge` | `src/skills/chat-knowledge.skill.ts` | `search_articles`, `search_documentation` |
| Agente `chat-summarizer` | `src/agents/` | `summarize` |
| Agente `chat-labeller` | `src/agents/` | `label_suggestion` |
| Agente `chat-faq-writer` | `src/agents/` | `ConversationFaqService` |
| Agente `chat-contact-enricher` | `src/agents/` | `ContactAttributesService` / `ContactNotesService` |
| Objeto `chatKnowledgeArticle` | `src/objects/` | `captain_documents` + `captain_assistant_responses` |
| Bloque «Asistente» en la bandeja | `src/ui/ChatActions.tsx` | los botones de IA del composer |

Los cuatro agentes se disparan solos con `databaseEventTriggerSettings` sobre
`chatConversation.updated` filtrando por `status`, y cada uno tiene además su
ruta HTTP para relanzarlo a mano.

## Las tres decisiones que no son obvias

**1 · El asistente no envía mensajes al cliente.** `chat-send-message` es la única
operación sin `toolTriggerSettings`, y es a propósito: quien firma un mensaje
tiene que haberlo leído. La IA redacta y deja el borrador; la persona lo envía. La
regla está escrita en la skill *y* impuesta por construcción, que es lo que hace
que se cumpla.

Chatwoot llegó a la misma conclusión por el camino largo: tuvo que añadir un
`assistant_false_promise_service` para atajar las promesas que su bot hacía a los
clientes.

**2 · Las etiquetas se proponen, no se aplican.** Van a `suggestedLabels`, un
campo nuestro, y no a `labels`. No es prudencia: `labels` es lo que el webhook
sobrescribe con `cached_label_list` en cada evento, así que una sugerencia escrita
ahí la borraría el siguiente mensaje sin dejar rastro.

**3 · El contacto se enriquece con una nota, no con campos.** Rellenar
`Person.jobTitle` sería más vistoso y pisaría datos buenos metidos a mano cuando
el modelo se equivoque. Una nota aporta lo mismo, se revisa igual y no destruye
nada.

## La base de conocimiento, y en qué es peor que la de Captain

Captain recupera por similitud semántica: `embedding vector(1536)` con índice
ivfflat. **Twenty no tiene almacén vectorial** — `TS_VECTOR` es búsqueda de texto
completo de Postgres, y no hay pgvector ni servicio de embedding en el servidor.

Así que `chatKnowledgeArticle` se recupera por texto. La consecuencia concreta:
si el cliente dice «no me llega la factura» y el artículo dice «recepción de
comprobantes», Captain lo encuentra y esto no.

Lo que compensa parte de la diferencia es que el asistente puede reformular y
reintentar, cosa que una búsqueda vectorial de una pasada no hace — y por eso la
skill `chat-knowledge` insiste tanto en ese punto. Si algún día hace falta
semántica de verdad, el camino es una logic function que llame al endpoint de
embeddings del proveedor y guarde el vector en un `RAW_JSON`, con la similitud
calculada en la herramienta.

## Lo que hay que configurar a mano

**Un proveedor de IA en el workspace.** Sin él, `runAgent()` devuelve
«No AI models are available. Configure at least one AI provider» y los cuatro
agentes de fondo no hacen nada. Se configura en los ajustes de IA de Twenty con
la clave del proveedor propio; no viaja con la app y no puede viajar.

Lo que sí viaja: el rol de la app declara la flag de sistema `AI`
(`1c7f09a7-367d-568b-a0e8-c274eccd6ee3`), que `runAgent` exige. Sin ella el fallo
es «Entity performing the request does not have permission», que despista. Es el
mismo permiso que declara la app oficial `call-recorder`.

## El hueco del panel de IA

El botón «Resumir el hilo» **escribe la pregunta pero no abre el panel**. No es un
fallo nuestro: el hook de Twenty (`useOpenAskAiPageWithPreprompt`) solo mueve
estado —crea un chat nuevo y le pone el borrador— y la rama de `AskAI` del puente
de front components sale antes de llamar a `navigateSidePanel`. Desde el sandbox
no hay forma de abrirlo.

Medido: la primera vez que se probó, el botón parecía roto. Se palía con un aviso
(`enqueueSnackbar`) que dice que la pregunta está lista y hay que abrir el
asistente. Se quitará el día que Twenty abra el panel.

## Cómo se verificó

Sin proveedor de IA configurado, así que la cadena se comprobó hasta el modelo:

| Qué | Resultado |
|---|---|
| El disparador por evento se activa | resolver una conversación encoló exactamente 4 trabajos, uno por agente |
| La puerta `gateOnResolved` filtra | «el estado no cambió», «solo N mensajes útiles», «estado open, no resuelta» |
| Los permisos | «Entity performing the request does not have permission» → desapareció al declarar la flag `AI` |
| La llamada al modelo | «No AI models are available» — el único paso que falta, y depende de una clave |
| El catálogo de etiquetas | Chatwoot no tiene ninguna, y la función lo dice en vez de inventarse etiquetas |
| La preprompta de la bandeja | llega al editor del asistente con las voces separadas, incluida la nota interna marcada como tal |
| Tema claro y oscuro | revisados los dos, según exige `design-backlog.md` |

Un fallo propio encontrado en esa verificación: la ruta HTTP de reintento no
funcionaba porque el cuerpo llega en `payload.body` y el evento de base de datos
llega en la raíz. Respondía `ok` y no hacía nada, que es la peor forma de fallar.
