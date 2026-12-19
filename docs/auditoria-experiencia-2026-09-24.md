# Repaso de la experiencia del empleado y del dueño — 2026-09-24

> Un dueño y un empleado **nuevos**, de principio a fin: desde que el Admin invita al
> dueño hasta que el dueño da de baja al empleado, pasando por todos los flujos de las
> dos apps. Medido en el Twenty local (`tcs`, v2.41.0) con Chatwoot 4.18, en tema
> oscuro, suplantando a cada rol desde el Admin Panel. En paralelo, ocho lecturas del
> código de cada superficie. **No se arregló nada**: los cambios se discuten en los
> issues.

El plan de mejoras del cliente (#197–#214) está terminado en código, pero solo en
local. Antes de la prueba con empleados reales y del despliegue, este repaso busca tres
cosas:

- **bugs**;
- **cómo se reparte la información** en cada pantalla;
- **cómo está organizada la app**: barra lateral, páginas, fichas, paneles, ⌘K y las
  costuras entre Chat y Subscriptions.

**Resultado:**
- **5 críticos**, abiertos en cuanto se confirmaron: #216 a #220.
- **24 issues nuevos**: #221 a #244.
- **Evidencia añadida a #195**, el reembolso.

## Cómo leer esto

- **Cada afirmación va marcada**:
  - **medido** (visto en el navegador, o por SQL o la API);
  - **código** (`fichero:línea`);
  - **(inferencia)**.
- **Los IDs** remiten al registro del repaso:
  - E0–E9: el recorrido;
  - W0–W7: la ventana de WhatsApp;
  - A: anchos y teclado;
  - L, H, C, S, I, F, D y X: la lectura del código de cada área, en orden: lista de la
    Bandeja, hilo y composer, comandos de Chat, servidor de Chat, Inicio y panel Cliente,
    formularios, dinero y embudo, y transversal.
- **Gravedad:**
  - **S1**: puede avisar a un tercero, deja dinero mal, pierde datos o da un acceso
    indebido;
  - **S2**: bloquea o engaña en un trabajo diario, o enseña números mal al dueño;
  - **S3**: fricción, nombres confusos, estados pobres o idioma mezclado;
  - **S4**: cosmético.
- **El detalle de cada hallazgo** (qué pasa, por qué y qué se puede hacer) está en su
  issue. Este documento es la vista de conjunto: el recorrido, la organización de la app
  y la prioridad.

**Quién hizo de quién:**

| Papel | Usuario de prueba | Rol |
|---|---|---|
| El dueño | «Dueño AUD», con correo `@example.com` | Member al entrar → **Owner** |
| El empleado | «Agente AUD», con correo `@example.com` | Member al entrar → **Agent** |
| El compañero | Agente QA (ya existía) | Agent |
| Quien instala | el Admin | Admin |

- **Los datos** son un escenario ficticio «AUD»: una plataforma nueva, 24 clientes
  **sin teléfono ni correo**, 16 suscripciones, pagos, tareas y una bandeja API de
  Chatwoot sin webhook.
- **El único chat real** fue la conversación de WhatsApp del dueño del repo, en una
  ventana corta con túnel. Más en [La seguridad del repaso](#la-seguridad-del-repaso).

---

## Las diez primeras

Ordenadas por gravedad × frecuencia: lo que primero conviene decidir antes de poner la
app en manos de empleados.

| # | Qué | Por qué primero |
|---|---|---|
| 1 | [#216](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/216) · Quien entra con el rol por defecto (Member) ve el dinero y pasa el cerrojo de pagar comisiones | Le pasa a **cada** alta nueva, desde el primer minuto |
| 2 | [#220](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/220) · «1.000» se guarda como $1 | Cada cobro con miles; alarga un mes entero por $1 |
| 3 | [#219](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/219) · El borrador de la Bandeja pasa a otro cliente al abrir un aviso | Diario; un clic y le llega a quien no era |
| 4 | [#217](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/217) · Cualquier miembro lee el token de Twilio | Credenciales de producción al alcance de cualquier sesión |
| 5 | [#218](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/218) · Las rutas de aviso aceptan cualquier sesión | WhatsApp a cualquier persona con teléfono, sin la Bandeja |
| 6 | [#230](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/230) + [#195](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/195) · Los números del dueño no cuadran y un reembolso no retira nada | El dueño decide con números mal: euros como dólares, neto que falta, reembolsos que cuentan |
| 7 | [#226](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/226) · Fallos de dinero en verde | Una comisión perdida y un pago al equipo que no se hizo salen «Completed» |
| 8 | [#228](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/228) · La baja de un empleado deja su trabajo sin nadie y su usuario de Chatwoot dentro | Pasará con el primer empleado que se vaya |
| 9 | [#221](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/221) · El SLA sigue corriendo en conversaciones contestadas | Diario; avisos falsos que enseñan a ignorar los avisos |
| 10 | [#231](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/231) · Inicio deja fuera trabajo que existe | Diario; tareas y leads que no salen en ningún sitio |

Justo detrás:
- [#222](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/222): «Reabrir» se lleva la conversación de un compañero.
- [#224](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/224): cobrar a un bloqueado o reactivar una cancelada.
- [#233](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/233): la Bandeja no se puede usar desde un teléfono.

---

## El recorrido

### Preparación (G0–G6)

- **Línea base:**
  - `plan` sin cambios en las dos apps;
  - lint, test, `validate:definitions` y typecheck en verde;
  - 47 de 47 sondas de contrato.
- **Chatwoot, antes de arrancar Sidekiq:** se revisó que no hubiera nada que saliera
  solo (saludos, CSAT, reglas, campañas, macros) y que no quedara nada en cola.
- **El worker se recreó** y se vigiló 16 minutos: solo «Trial ending» cada 5 minutos,
  que son unas 288 ejecuciones vacías al día (**medido**).

### E1 · Llega el dueño

- **El alta de Twenty:** correo → nombre, apellido y cargo → bienvenida → Inicio. No
  pregunta el idioma y enseña ejemplos de Apple («Tim / Apple / Head of Partnerships»).
- **Entra como Member**, el rol por defecto, y **ve el dinero**:
  - «Este mes» en Inicio;
  - la carpeta Negocio entera: comisiones con importes, liquidaciones, empleados y
    equipos;
  - «Import Commissions» en ⌘K;
  - la ruta de pagar comisiones → **#216**.
- **Pasarlo a Owner** son 4 clics, en un selector de roles que no explica nada. La lista
  de miembros no enseña el rol de nadie.
- **Entra en inglés.** Toda la app sale en inglés hasta que cada uno cambia su idioma en
  el perfil. Con español, los formatos siguen los del sistema: «Mar 12, 2024» y
  «1,234.56».

### E2 · El dueño monta la plataforma AUD

- **La cascada** plataforma → servicio → plan → paquete funciona bien desde las fichas,
  con «+ Agregar nuevo».
- **Falta la ayuda:**
  - un paquete nuevo queda **sin nombre**;
  - MV PLAY y ENLINEA tienen la tasa y los métodos de comisión vacíos y usan, en
    silencio, valores por defecto que solo ve el Admin;
  - el catálogo mezcla idiomas: «+ Nuevo Plataforma», «No Plataforma», «Pricing».
- **Las vistas «· AUD» no existen** hasta que el Admin pulsa «Colocar las fichas», y
  salen en el idioma de quien pulsa → **#240**.
- **Etiquetas:** en local no había ninguna. Solo se crean en el panel de Chatwoot, y la
  interfaz no dice qué hace cada una → **#240**.
- **Roles:** el dueño puede crear roles y dar Admin a otro miembro → **#234**.

### E3 · Llega el empleado

- **La fila de empleado**, sin la cual sus ventas no comisionan, la crea el dueño a mano,
  con el nombre escrito a mano. Nada avisa si falta, salvo «Team setup», que solo ve el
  Admin → **#240**.
- **Su primer día:** Inicio todo a cero, sin orientación. El ⌘K trae «Quick Lead» y
  unos 25 «Ir a…» técnicos. En «Negocio» ve una sola entrada (Empleados), con «Not
  shared» en la columna de equipo.
- **Su usuario de Chatwoot** se crea al abrir la Bandeja por primera vez. Firma con su
  nombre, no con el usuario compartido: la respuesta de WhatsApp de W4 salió como «Agente
  AUD» (**medido**).
- **#76 no regresa.** Una bandeja creada después de su primer acceso la pudo usar a los
  20 segundos, porque el barrido metió a **todos** los agentes en ella → S-21 confirmado:
  no se puede reservar una bandeja para algunos agentes.

### E5 · La Bandeja (bandeja API y WhatsApp)

- **Lo que funciona:**
  - responder, nota interna, respuesta rápida, prioridad, pendiente, reabrir, etiquetas
    que mueven el embudo, asignar desde la tabla, un cambio hecho en el panel de
    Chatwoot (llega en menos de 6 s) y el panel Cliente desde el hilo;
  - los mensajes de WhatsApp (texto, imagen, audio y respuesta citada) llegan en ~1 s.
- **Lo que no:**
  - [#219](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/219): el borrador pasa a otro cliente;
  - [#221](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/221): SLA falso;
  - [#222](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/222): reabrir se lleva la conversación de un compañero;
  - [#223](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/223): posponer una hora da un error falso;
  - [#235](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/235): no se abre una conversación en la Bandeja desde fuera;
  - [#238](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/238): el atajo «/» cortado, la actividad que llega 12-14 min tarde, los comandos de IA sin IA, la lista de agentes confusa;
  - [#239](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/239): no se opera con el teclado.

### E6 · Los clientes

- **Inicio, bloque a bloque** → [#231](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/231):
  - las tareas sin fecha no salen;
  - un lead sin responsable no sale en ningún Inicio;
  - lo que vence hoy no sale;
  - cada bloque se corta en 5 filas.
- **Nuevo cliente** → [#225](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/225):
  - cambiar de persona arrastra todo lo de la anterior;
  - una segunda suscripción del mismo servicio se crea con el aviso después;
  - el doble clic **no** duplicó el registro (**medido**).
- **Registrar pago** → [#224](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/224): acepta un Bloqueado y reactiva una Cancelada.
- **Panel Cliente** → [#232](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/232): «Move to» miente y «Take it» no confirma.
- **Cotizar, marcar perdido y la tarea de seguimiento funcionan.** Sus textos mezclan
  idiomas → [#237](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/237).
- **Borrar un cliente** es un clic sin confirmar y deja su suscripción viva. La
  contraseña de acceso queda en el historial, la vieja y la nueva → [#234](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/234).
- **Las tres búsquedas** → [#241](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/241).

### E7 · Lo que pasa con el tiempo

Lanzado con «Probar» como dueño, y midiendo por SQL
→ [#229](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/229):

- **Stale leads** da por perdido al lead de 8 días en silencio.
- **Churn** pasa a Inactivo a un cliente de Agente QA sin decírselo.
- **El fin de una prueba** no deja nada.
- **Commissions to pay** deja sus tareas al Admin, sin fecha.

Además:
- **Una venta del dueño**, que no tiene fila de empleado, pierde la comisión dentro de
  una ejecución verde → [#226](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/226).
- **Asignarse una conversación** convierte al agente en responsable del cliente y le
  pone la plataforma de la bandeja. Es lo esperado, pero no se ve en ningún sitio.

### E8 · El ciclo del dueño

- **«Este mes»** y los tres tableros no cuadran entre sí → [#230](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/230).
- **Un reembolso** deja la comisión pendiente, el mes alargado y el cliente Activo →
  [#195](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/195), con la medición en un comentario.
- **Pagar al equipo** no dice cuánto ni a quién → [#227](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/227).
- **Reasignar clientes en bloque** sí se puede, con «Actualizar» de Twenty: 16 clics para
  10 clientes. El selector sale vacío hasta que escribes, y el mismo panel deja cambiar
  en bloque la etapa y la fecha de «cliente desde».
- **Los workflows:** mucho ruido y ningún fallo a la vista → [#242](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/242).
  El dueño puede añadir pasos o borrar automatismos → [#234](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/234).

### E9 · Se va el empleado → [#228](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/228)

- **Antes de la baja:**
  - el dueño reasignó la mitad de sus 20 clientes y desactivó sus dos filas de empleado;
  - el dueño del repo pulsó «Eliminar miembro».
- **Después (medido):**
  - 12 personas AUD sin responsable;
  - sus 5 tareas sin asignar;
  - sus 4 conversaciones con asignado nulo en Twenty y **suyas en Chatwoot**;
  - su usuario de Chatwoot en la cuenta, en las 4 bandejas, con su token;
  - sus filas de empleado huérfanas;
  - «Sin asignar»: 5 en el tablero y 1 en la Bandeja.
  - «Pagar al equipo» salió «Completed» sin pagar nada.

### La ventana de WhatsApp (W0–W7)

- **Cómo se montó:** 20 minutos con el Inbound Request URL del Messaging Service apuntando
  a un túnel.
- **Qué se probó:** el dueño del repo mandó texto, imagen, nota de voz y una respuesta
  citada, y todo llegó en ~1 s. Agente AUD contestó con texto, nota interna y la
  respuesta rápida «aud-hola»; lo enviado se entregó y se leyó.
- **Qué entró:** de otros números, **nada**.
- **Qué no se miró:**
  - el banner de ventana cerrada, porque la ventana se abrió con el primer mensaje;
  - el adjunto y la nota de voz salientes, porque el navegador integrado no elige
    ficheros ni graba.

---

## Cómo está organizada la app

### T1 · La barra lateral por rol

| Rol | Entradas (**código**) | Lo que sobra o confunde (**medido**) |
|---|---|---|
| Agent | 24 | People y Clientes · Tasks y My tasks · Bandeja y «Open · Conversations»: pares que llevan a lo mismo. «Negocio» con una sola entrada. «Drafts to approve», siempre vacío sin IA. Pulsar una carpeta abre su primera vista |
| Owner | 31 | Lo del Agent, más Comisiones, Liquidaciones, Equipos, Tableros y Flujos de trabajo |
| Admin | 31 | Igual que el Owner, más Ajustes completos |
| Member | 28 (31 con WORKFLOWS) | La carpeta Negocio entera: #216 |

### T2 · Cada objeto, y dónde se ve

| Objeto | Lista / vistas | Ficha | Panel Cliente | Formulario | Inicio | Bandeja | ⌘K | Tablero |
|---|---|---|---|---|---|---|---|---|
| Cliente (Person) | Clientes, Prospectos, Embudo, Mi embudo (Twenty) | sí, con pestaña Cliente | Subscriptions | Nuevo cliente, Cotizar, Perdido, Seguimiento | leads, pruebas, renovar, buscar | cabecera del hilo | Cliente nuevo y acciones | Overview |
| Suscripción | Subscriptions, «Expiring in 7 days» | sí | la resume | Nueva suscripción, Registrar pago | renovar | — | Registrar pago | Overview |
| Pago | Payments, «Pending by method» | sí, con pestaña Comisión | — | Registrar pago | «Este mes» | — | — | Sales & commissions |
| Conversación | Open, Mine, Unassigned, SLA breached, By channel | solo ficha, sin hilo | — | — | «Chats waiting for you» | lista e hilo | comandos de Chat | Chat · Atención |
| Tarea | Tasks, My tasks | sí | — | Seguimiento | «Tus tareas de hoy» (solo con fecha) | — | — | — |
| Comisión / Liquidación | Negocio (Owner) | sí | — | Pagar al equipo (workflow) | — | — | — | Sales & commissions |
| Empleado / Equipo | Negocio | sí | — | — | — | — | — | — |
| Aviso | My notices | sí | — | — | — | franja de avisos | — | — |

Una conversación se **lee y contesta en un solo sitio**, la Bandeja, y a la Bandeja no
se llega desde ningún otro sitio con una conversación elegida, salvo desde un aviso
(#235).

### T3 · Trabajo → dónde se hace

| Trabajo | Dónde | Pantallas y clics (**medido**) | Tropiezo |
|---|---|---|---|
| Empezar el día | Inicio | 1 | tareas sin fecha y leads sin responsable no salen (#231) |
| Contestar un chat | Bandeja | 2 · ~4 | borrador que viaja (#219) |
| Dejar una nota | Bandeja → Internal note | 1 · 2 | — |
| Respuesta rápida | composer → «/» | 1 · 3 | atajo cortado (#238) |
| Etiquetar | «⋯» → Labels | 1 · 3 | no dice qué hace cada una (#240) |
| Posponer | «⋯» → Snooze | 1 · 3 | error falso (#223) |
| Reabrir | «⋯» → Reopen | 1 · 2 | se lleva la de un compañero (#222) |
| Cliente nuevo desde el chat | cabecera → Nuevo cliente | 2 · ~8 | manda a crear la persona en People (#240) |
| Cliente nuevo | Inicio → Nuevo cliente | 1 · ~8 | cambiar de persona arrastra datos (#225) |
| Cobrar / renovar | Inicio → Pago, o Subscriptions → Registrar pago | 1-2 · ~5 | «1.000» = $1 (#220); bloqueados (#224) |
| Cotizar, perdido, seguimiento | ⌘K en la persona o panel Cliente | 1 · ~5 | textos mezclados (#237) |
| Buscar un cliente | Inicio, ⌘K o Bandeja | 1 · 2 | homónimos iguales (#241) |
| Ver el acceso del cliente | suscripción | 2-3 | contraseña en el historial (#234) |
| Ver el mes (dueño) | Inicio → Este mes, tableros | 1 | no cuadra (#230) |
| Pagar al equipo (dueño) | equipo → botón | 2 · ~5 | no dice cuánto (#227); fallo en verde (#226) |
| Montar una plataforma (dueño) | Catálogo | ~4 fichas · ~25 | vistas y etiquetas solo del Admin (#240) |
| Dar de alta a un empleado (dueño) | Miembros, Roles, Empleados | 3 · ~12 | nada avisa de la fila (#240) |
| Reasignar clientes (dueño) | Clientes → Actualizar | 1 · 16 | selector vacío hasta escribir (#228) |
| Dar de baja a un empleado (dueño) | Miembros → Eliminar cuenta | 1 · 3 | deja su trabajo sin nadie (#228) |

### T4 · Palabras que chocan

| Palabra | Significados que conviven |
|---|---|
| Owner / dueño / responsable | el rol Owner · el campo «Owner» (`customerOwner`) de la persona · el dueño del negocio · `OWNER_EMAIL`, que es el Admin |
| Pending | conversación pendiente · pago pendiente · comisión pendiente · suscripción PENDING |
| Sin asignar / Unassigned | pestaña de la Bandeja (texto de Chatwoot) · vista *Unassigned* (por miembro) · tablero «Sin asignar» (por miembro): cifras distintas (#228) |
| Cliente / Customer / Person / Contact / Lead | Person de Twenty · «Clientes» (vista filtrada por etapa) · contacto de canal (Chatwoot) · «Lead» (etapa) |
| Team / Equipo | «Team» de la conversación = equipo de soporte de Chatwoot · «Equipos» de Negocio = bolsa de comisiones |
| Canal / Bandeja / Inbox | la página «Bandeja» · «Channels · Inboxes» · el campo «Inbox» de la conversación |
| Aviso | registro interno de Chat (*My notices*) · mensaje al cliente (ajustes de Subscriptions) |
| Inicio | la página de entrada · la primera pestaña de la persona en el panel lateral |
| You / Tú | en la vista previa, el negocio; no quien escribió |
| Tono | voseo en formularios, ajustes y la Bandeja en español; tuteo en el panel y en Inicio |

### T5 · Las costuras entre Chat y Subscriptions

- **Dos pantallas de ajustes** que se necesitan entre sí: la de Chat (canales, plantillas)
  y la de Subscriptions (automatismos, plantillas de aviso, Team setup).
- **Botones que cruzan de app:**
  - «Customer» y «New customer» en la cabecera del hilo abren el panel y el formulario de
    Subscriptions;
  - «Chats waiting for you» de Inicio (Subscriptions) abre la ficha de Chat, no la
    Bandeja.
- **La plataforma de un cliente se decide en cuatro sitios**, sin una fuente que mande:
  - la etiqueta con el código («aud») en Chat;
  - la marca de la bandeja;
  - el campo de la persona;
  - la plataforma de la suscripción.
- **El tablero «Chat · Atención»** lo instala Subscriptions, pero depende de la app de
  Chat.

### T6 · Las tres búsquedas

⌘K busca registros de cualquier objeto. Inicio busca personas: pide 8 y pinta 5. La
Bandeja busca conversaciones por contacto, número o texto. Ninguna distingue homónimos
(#241).

### T7 · ⌘K

| Dónde | Qué ofrece (**medido**) |
|---|---|
| Bandeja (Agent) | «Cliente nuevo», ~25 «Ir a…» técnicos, «Quick Lead», nueve «Go to … · Chat» y «Ir a {objectLabelPlural}» sin traducir |
| Conversación marcada | fijados: Asignármela, Resolver y Etiquetas. Además, cinco «Posponer…», tres del asistente, leída o pendiente, exportar y crear vista. Los comandos en español en una interfaz en inglés (#236) |
| Persona | Cliente nuevo, Tarea de seguimiento, Nueva suscripción, Cotización enviada y Marcar perdido. También en un Bloqueado (#224). Además, «Eliminar Person» sin confirmar (#234) |
| Suscripción | «Registrar pago» fijado en la lista, también en una Cancelada o de un Bloqueado (#224). En la ficha, «Eliminar» y «Exportar» |
| Workflow (Owner) | Probar, Ver ejecuciones, **Añadir un nodo**, Eliminar y Duplicar (#234) |

### T8 · Los estados de cada pantalla

| Estado | Dónde falla (**medido** salvo lo indicado) |
|---|---|
| Cargando | la Bandeja dice «No conversations» 1-3 s al entrar (L-01, **código**); Inicio en blanco 5-10 s la primera vez |
| Vacío | Inicio del primer día sin orientación; «Drafts to approve» siempre vacío sin IA |
| Error | posponer da un error falso sobre otra conversación (#223); el formulario pone el error al pie (#225); «Este registro ya existe» sin decir qué choca |
| Sin permiso | la pestaña Comisión vacía para el Agent parece «no hubo comisión»; la URL de un tablero da una página en blanco; Teams dice «Object not shared» (bien) |
| Éxito que no lo es | «Stage changed» sin cambio (#232); «Completed» sin pagar (#226) |

### T9 · La zona horaria

| Sitio | Hora (**medido** o **código**) |
|---|---|
| Inicio | la del navegador |
| Tableros «by month» | UTC (I-07, D-07) |
| Disparadores de workflows | UTC sin decirlo: «Every day at 08:00» son las 04:00 en Caracas |
| Tarea de seguimiento | se guarda a las 16:00 UTC, el mediodía local |
| Aviso de SLA | ISO en UTC en el cuerpo (#236) |
| Nombres de pagos y «cliente desde» | día UTC: tras las 20:00 locales, el día siguiente (F-07) |
| Vence en 7 días | empieza mañana: lo de hoy no sale (#231) |

### T10 · Cada vía de salida hacia un cliente

| Vía | Guarda hoy |
|---|---|
| Composer de la Bandeja (respuesta, respuesta rápida, plantilla) | la del agente; el borrador puede viajar a otro cliente (#219) |
| Macros («#» y la IA) | ejecutan al elegirlas, sin confirmar (H-24, S-05, **código**); 0 macros en local |
| Adjuntar y nota de voz | reenvío por un barrido, con riesgos de repetición (S-15, **código**) |
| Rutas de aviso (`chat-notify-*`) | cualquier sesión (#218) |
| Pasos de workflow de aviso | quitados en producción; el Owner puede volver a ponerlos (#234) |
| Ajustes de Subscriptions (bandeja y plantillas de aviso) | en «ninguna» (**medido**) |
| Panel de Chatwoot | solo el Admin, como usuario compartido (#174) |

### T11 · El impacto de la baja

| Qué | Después de «Eliminar miembro» (**medido**) |
|---|---|
| Clientes sin reasignar | sin responsable, fuera de todo Inicio |
| Tareas | sin asignar, fuera de «Mis tareas» |
| Conversaciones | asignado nulo en Twenty; nombre intacto; suyas en Chatwoot |
| Avisos | pasan al equipo |
| Filas de empleado | huérfanas; siguen en el equipo como «Agente AUD · Falso» |
| Comisión pendiente de su equipo | bloqueada: «Pagar al equipo» falla en verde |
| Usuario de Chatwoot | activo, en todas las bandejas, con su token |

---

## Los hallazgos, por gravedad

### S1 · Crítico (abiertos durante el repaso)

| Issue | Qué |
|---|---|
| [#216](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/216) | Member, el rol por defecto, ve el dinero y pasa el cerrojo de pagar comisiones |
| [#217](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/217) | `listInboxes` devuelve el token de Twilio y las credenciales de los canales a cualquier miembro |
| [#218](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/218) | Las rutas de aviso aceptan cualquier sesión |
| [#219](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/219) | El borrador de la Bandeja pasa a otro cliente |
| [#220](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/220) | «1.000» se guarda como $1 |
| [#195](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/195) | (ya abierto) Un reembolso conserva su comisión y no retira el mes: reproducido |

### S2 · Alto

| Issue | Qué |
|---|---|
| [#221](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/221) | El SLA y el «esperando» siguen en conversaciones contestadas, pendientes o que ya no existen |
| [#222](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/222) | «Reabrir» se lleva la conversación de un compañero sin avisar |
| [#223](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/223) | «Posponer una hora» acaba siempre en un error falso |
| [#224](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/224) | Registrar pago no respeta Bloqueado ni Cancelada |
| [#225](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/225) | Nuevo cliente: cambiar de persona arrastra datos; los avisos llegan tarde |
| [#226](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/226) | Fallos de dinero en verde |
| [#227](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/227) | Pagar al equipo no dice cuánto, a quién ni qué pasó |
| [#228](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/228) | La baja de un empleado |
| [#229](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/229) | Automatismos que mueven clientes en silencio; tareas del dueño al Admin |
| [#230](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/230) | Los números del dueño no cuadran |
| [#231](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/231) | Inicio deja fuera trabajo que existe |
| [#232](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/232) | Panel Cliente: «Move to» y «Take it» |
| [#233](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/233) | Bandeja en tableta y móvil |
| [#234](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/234) | Permisos del Agent y del Owner; contraseñas en el historial |
| [#235](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/235) | No se abre una conversación en la Bandeja desde fuera de ella |

### S3 y S4 · Por tema

| Issue | Tema |
|---|---|
| [#236](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/236) | Chat: textos e idioma |
| [#237](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/237) | Subscriptions: textos, idioma, tono y dinero |
| [#238](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/238) | Bandeja: menú «/», actividad, asignar, sin IA, disponibilidad |
| [#239](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/239) | Bandeja: teclado |
| [#240](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/240) | Poner en marcha miembros y plataformas |
| [#241](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/241) | Búsquedas y homónimos |
| [#242](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/242) | Workflows del dueño |
| [#243](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/243) | Restos del espejo |
| [#244](https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues/244) | Documentación desactualizada |

---

## Lo que ya se conocía, y cómo está

- **#195** (reembolso): reproducido y ampliado; tampoco retira el mes ni cambia la etapa.
- **#139** (los workflows con iterador en DRAFT): sigue. Con él, nada recuerda un
  vencimiento antes de que llegue, y «Vence hoy» no sale en ningún sitio (#231).
- **#100** (paso de aviso en verde): arreglado en Chat, pero el mismo patrón sigue en
  «Pagar al equipo» (#226).
- **#76** (bandeja nueva sin colaboradores): no regresa; el barrido la cubre en ≤15 min.
- **#35** (anchos): cubre la columna estrecha, no el panel a pantalla completa del móvil
  (#233).
- **#12** (avisos y memoria): la memoria que reabre la última conversación es la que
  tapa la Bandeja en el móvil (#233).
- **#174** (usuario de Chatwoot compartido): el Admin entra al panel como «Agente Demo»,
  y ese usuario sale en «Assign agent» (#238).
- **#194** (i18n de prompts y errores): lo visible que queda va en #236.

## Límites de Twenty que no se reportan como fallos nuestros

- El botón «Stop impersonating» es azul sobre el banner azul y no se lee.
- Con Twenty abierto durante un cambio en vivo, una tabla de relación sale solo con el
  título hasta recargar dos veces (ya documentado).
- «Actualizar» en bloque:
  - el selector de una relación sale vacío hasta que escribes;
  - avisa «no se puede deshacer» aunque solo cambie el responsable.
- El error de índice único es genérico («Este registro ya existe…»).
- El ⌘K de Twenty:
  - trae decenas de «Ir a…» técnicos, e «Ir a {objectLabelPlural}» sin traducir;
  - dice «1 seleccionados».
- Mismo destino, dos resultados: el Owner abre Roles desde la pestaña de Miembros y
  recibe «Página no encontrada» en `/settings/roles`.
- Borrar un registro desde ⌘K no pide confirmación; se deshace con «Restore».
- Los datos de ejemplo del workspace (599 empresas de Apple) se ven detrás de una página
  no encontrada.

## Lo que no se hizo, y por qué

| Punto | Por qué |
|---|---|
| Banner de ventana cerrada en WhatsApp (W2) | La ventana se abrió con el primer mensaje antes de mirarlo. Queda por código (H-07/H-08) y se puede mirar sin escribir desde el 25/09 |
| Adjunto y nota de voz salientes (W4) | El navegador integrado no elige ficheros ni graba |
| Macros (E5.6) | 0 macros en local |
| Chatwoot parado un minuto (E5.24) | Opcional; queda por código (L-04, H-09) |
| Cambio de método de pago, empleado de otra plataforma, reenvío de adjuntos, IA al resolver (E7.8, E7.9, E7.13, E7.14) | Por código (D-11, D-10, S-15, S-06) |
| Importar CSV (E8.11) | El navegador integrado no elige ficheros; por código (X-04) |
| Reinvitar al empleado (E9.7) | Habría hecho falta otra alta manual |
| Formularios a 375 px y teclado en formularios | No dio tiempo; el panel lateral en móvil ya tapa la pantalla (#233) |
| Cambiar una vista compartida (E2.12) | No se probó; el Agent tiene «Crear vista» y las vistas son de todos |

## La seguridad del repaso

- **A quién se escribió:**
  - la conversación de WhatsApp del dueño del repo: 2 mensajes y 1 nota interna,
    entregados y leídos;
  - la bandeja API local, que no tiene webhook ni sale de la máquina.

  El semáforo de solo lectura, antes y después de cada etapa, no vio salientes en
  ninguna otra conversación. De otros números no entró nada durante la ventana.
- **Twilio:** el Inbound Request URL del Messaging Service apuntó al túnel solo durante
  la ventana. Se devolvió a producción y se comprobó recargando la consola. El túnel se
  cerró, y `CHATWOOT_FRONTEND_URL` volvió a `localhost:3001`.
- **Sidekiq, tres minutos después de reiniciarlo:** solo el webhook hacia
  `twenty-server`.
- **Teléfonos y correos:** los datos AUD no tienen ninguno. La siembra rechaza cualquier
  campo de teléfono o de correo. Este documento y los issues no llevan números ni
  correos.
- **Lo irreversible.** La baja del empleado la pulsó el dueño del repo. Las etiquetas,
  la respuesta rápida y la bandeja API de Chatwoot las borra él.
- **Corrección del 2026-09-24: los datos AUD no fueron a la papelera, se destruyeron.**
  Este informe decía lo contrario.
  - **Por qué:** la limpieza usó el `DELETE` de la API REST. En Twenty 2.41 es un borrado
    definitivo si no lleva `?soft_delete=true` (**código:** `rest-api-core.service` y
    `parse-soft-delete-rest-request.util` del servidor).
  - **Qué se destruyó:** 180 filas, todas creadas por el repaso y ficticias:
    - 98 de la limpieza final: personas, catálogo, dinero, tareas y avisos;
    - 28 del espejo de la bandeja AUD API;
    - 54 de la siembra duplicada por error.

    Las 126 primeras ya no están en la base, ni vivas ni en la papelera (**medido**). Las 54
    se borraron por el mismo camino (**código**).
  - **Qué más pudo tocar:** las funciones que reaccionan a un borrado solo cambian datos de
    la app (**código**). La excepción es la de respuestas rápidas, que borra en Chatwoot;
    allí «aud-hola» ya la había borrado el dueño.
  - **Desde entonces:** las limpiezas llevan el parámetro y se comprueba que la fila sigue
    en la base con `deletedAt`.
