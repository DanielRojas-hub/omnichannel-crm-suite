# Layout por persona y roles

> Cubre las siete fases del plan: **P1 · roles y cerrojos**, **P2 · arreglos
> de datos**, **P3 · formularios del agente**, **P4 · vistas y barra lateral**,
> **P5 · fichas**, **P6 · ⌘K** y **P7 · dashboard «Atención»**. Código
> pineado: Twenty v2.41.0 y SDK 2.41.0. Las fases se escribieron sobre v2.39.1,
> y lo que cambió al subir está en [twenty-2.41-oportunidades.md](twenty-2.41-oportunidades.md).

El workspace sirve a tres personas: el **agente**, que vende y atiende; el
**dueño**, que lleva el negocio; y el **admin**, que instala y configura. Twenty
no tiene pantallas por rol: hay un solo layout para todo el workspace, y lo que
cambia entre personas es qué objetos, campos y comandos puede leer cada una. El
diseño se apoya en eso: un layout ordenado por frecuencia, que cada rol ve
recortado por sus permisos.

## Los tres roles

La tabla vive en código, en
[`apps/subscriptions-app/src/constants/role-matrix.ts`](../apps/subscriptions-app/src/constants/role-matrix.ts);
los roles se construyen desde ahí y las pruebas (`tests/unit/roles.test.ts`)
la vigilan. Ajustes no puede cambiar los permisos por objeto, por campo ni
las flags de un rol que trae una app
(`validate-role-belongs-to-caller-application.util.ts`): se cambian en el
código y con un `apply`. Los interruptores generales del rol —leer, editar o
borrar todo, «se puede asignar»— son otra cosa. El código deja guardarlos desde
Ajustes, porque un rol de app es editable (`isEditable: true`), y el siguiente
`apply` los devuelve a lo que dice el manifiesto (**inferencia del código**, sin
probar: probarlo es cambiar un rol).

| | Agent | Owner | Admin |
|---|---|---|---|
| Clientes, suscripciones, pagos y el acceso de cada suscripción | leer y editar, sin papelera (#234); del pago no ve `commissionAmount` ni `businessAmount`, y `commissionIssue` solo lo lee (#226) | leer, editar, borrar a la papelera | todo |
| Tareas, notas, tarjetas viejas del embudo | leer, editar, borrar a la papelera | leer, editar, borrar a la papelera | todo |
| Catálogo (plataformas, servicios, planes, paquetes) | solo leer; sin `commissionRate` ni `commissionMethods` | leer, editar, borrar | todo |
| Empleados | solo leer | leer, editar, borrar | todo |
| Equipos, dashboards | — | leer, editar, borrar | todo |
| Comisiones, payouts | — | leer y editar (una comisión se anula con estado VOID) | todo |
| Objetos del chat | leer y editar, nunca borrar | leer y editar, nunca borrar | todo |
| Flags de ajustes | — | Users, Roles (sin Workflows desde #227) | todas |
| Flags de herramientas | Ask AI, Upload/Download files, Edit profile | + Manage Views, Import CSV, Export CSV | todas |

- **Nadie destruye** salvo el admin, y **nadie borra del espejo del chat**: el
  espejo no recrea lo que el CRM borra (`ESQUEMA.md §5`), así que borrar una
  conversación la quitaría de la bandeja de todos.
- Los objetos del chat no se nombran en ningún rol: nombrar un objeto de otra
  app haría que Subscriptions no se pudiera instalar sin Chat. Toman los
  permisos generales del rol.
- **Los espejos del chat no tienen «+ Nuevo»** (#234): bandejas,
  conversaciones, mensajes, adjuntos, contactos, etiquetas, equipos y avisos
  llevan `isUICreatable: false`. Los llena solo la sincronización, y una bandeja
  creada a mano en Twenty no existe en Chatwoot. Vale para todos, admin
  incluido. Es la interfaz y no un cerrojo: en Twenty 2.41 crear un registro
  va con el permiso de editar, y el agente edita los objetos del chat. Los
  campos editables, como la marca de una bandeja, siguen editables. Las
  respuestas rápidas y los artículos de ayuda nacen en Twenty y se siguen
  creando.
- **Agent** es el antiguo «Subscriptions Agent» con el mismo identificador:
  quien lo tenía, lo conserva.
- Los roles de función de las dos apps (con los que corren sus funciones) ya no
  se pueden asignar a personas, agentes de IA ni API keys. Antes salían en el
  selector de roles con lectura, escritura y borrado sobre todo.
- **Vistas del agente**: cualquiera puede guardar vistas privadas sin ningún
  permiso; Manage Views es para cambiar las compartidas, y el agente no la
  tiene. **Con un agujero, medido el 2026-09-26** como el Agent de prueba:
  - crear una vista compartida se rechaza: «You do not have permission to
    create workspace-level views»;
  - pero una vista privada suya **se puede pasar a compartida** por la API
    (`updateView` con `visibility: WORKSPACE`). Twenty solo mira la
    visibilidad al crearla;
  - y a partir de ahí ya no puede tocarla: renombrarla da «You do not have
    permission to modify this view».

  O sea que un agente puede publicar una vista para todos, pero no cambiar las
  que ya hay. Desde la app no se arregla. Está escrito en
  [upstream/twenty-vista-privada-a-compartida.md](upstream/twenty-vista-privada-a-compartida.md),
  que no se publica. Una vista así la quita el admin, que tiene Manage Views.
- **Sin papelera ni exportación para el agente** (desde el 2026-09-25, #234).
  «Eliminar Persona», en ⌘K, mandaba un cliente a la papelera de un clic, y su
  suscripción viva y sus pagos quedaban colgando de una persona borrada.
  Exportar las suscripciones sacaba el usuario y la contraseña de acceso de
  todos los clientes. Quitar un cliente, una suscripción o un pago es cosa del
  dueño o del admin.

### El dueño es de confianza, no una frontera

El Owner conserva **Miembros** y **Roles**: lo decidió el dueño el 2026-09-26
(#234), porque es él quien incorpora a su gente. Lo que eso le deja hacer, leído
en el código de Twenty 2.41:

- **Con Miembros** invita con cualquier rol que se pueda asignar, **Admin
  incluido**. Al invitar solo se comprueba que el rol sea asignable
  (`workspace-invitation.service.ts:308-313`). También quita miembros, salvo al
  último admin.
- **Con Roles** cambia el rol de cualquier miembro, también a Admin. Además
  crea roles con los permisos que quiera y elige el rol por defecto del
  workspace (el de #216). No puede editar ni borrar el rol Admin, que no es
  editable.
- **Nadie puede cambiarse su propio rol** ni quitar al último admin.
- Twenty 2.41 no tiene una regla de qué roles puede repartir cada rol. Por eso
  quitarle solo Roles no sería una frontera: seguiría pudiendo invitar como
  Admin.

Desde #227 ya no tiene Workflows: pagar al equipo es un formulario de la app, y
con esa flag podía editar y borrar los automatismos, pasos de aviso a clientes
incluidos. La separación dueño/admin ordena el día a día y evita accidentes.
Si algún día tiene que ser de seguridad, el dueño pierde Miembros **y** Roles, y
las invitaciones y los roles pasan al admin.

## Lo que cierra el servidor

Esconder un botón no protege nada: un workflow manual o una ruta HTTP los
alcanza cualquiera con sesión. Las decisiones se toman en
[`handlers/caller.ts`](../apps/subscriptions-app/src/logic-functions/handlers/caller.ts),
con los permisos del que llama:

| Acción | Quién pasa | Cómo se decide |
|---|---|---|
| El dinero y el equipo: pagar a un equipo, ver «Este mes», poner en marcha miembros y plataformas, dar de baja a un miembro | Owner y Admin | por rol: el Owner de la app, por su identificador, o un rol con `canUpdateAllSettings`, que es como Twenty reconoce al admin (`handlers/permissions.ts`). Antes era «puede escribir `payout`», y eso también lo pasa el rol Member por defecto (#216) |
| Instalar o reinstalar automatizaciones, cargar las listas de ejemplo | Admin | flag APPLICATIONS |
| Canales, panel de Chatwoot, sincronizar plantillas (Chat) | Admin | flag APPLICATIONS |

Antes, pagar exigía APPLICATIONS, que también abre Ajustes → Apps: para pagar
a un equipo, el dueño habría tenido que poder instalar y desinstalar apps.

**Las acciones del agente corren con su rol.** Una ruta que dispara una
persona actúa con la intersección de su rol y el de la app. Por eso ninguna
consulta de esas rutas selecciona `platform.commissionRate`: Twenty rechaza
la consulta entera si pide un campo que el que llama no puede leer
(`permissions.utils.ts:257-290`). La tasa se lee aparte, y solo desde el
workflow «Payment received», que corre como la app
(`records.ts`, `tests/unit/records-selection.test.ts`).

## Los formularios del agente

Lanzar un workflow manual exige la flag Workflows, que también deja editarlos y
borrarlos, y el rol Agent no la tiene. Por eso los seis formularios del agente
son de la app: un front component por formulario, abierto en el panel lateral
por un comando, que llama a la misma ruta que llamaba el workflow, con el rol de
quien envía.

| Comando | Dónde | Ruta |
|---|---|---|
| New customer | ⌘K, en cualquier página | `onboard-customer` |
| New subscription | botón en Person | `onboard-customer` |
| Register payment | botón en Subscription | `register-payment` |
| Quote sent | botón en Person (desde 2026-09-23; antes, en Opportunity) | `funnel-move` (QUOTED) |
| Mark lost | botón en Person, solo en un lead | `funnel-move` (LOST) |
| Follow-up task | ⌘K en una Person | `create-task` con `assignTo: 'caller'` |

- **Dónde está.** Los formularios en `src/front-components/forms/`, los
  comandos en `src/command-menu-items/` y lo compartido en `src/ui/`:
  `forms-logic.ts` (reglas puras, probadas en `tests/unit/forms-logic.test.ts`),
  `forms-api.ts` (lecturas y envíos) y `form-kit.tsx` (marco, aviso y botones).
- **Qué leen.** Con el token de quien usa el formulario, y nunca
  `platform.commissionRate` (ver la sección anterior).
- **Un registro.** Los comandos de ficha solo aparecen con un registro
  seleccionado (`numberOfSelectedRecords == 1`): Twenty pasa el registro al
  panel solo cuando hay uno (`useCommandMenuItemClick.ts`). La condición se
  escribe como código con las variables del SDK (`numberOfSelectedRecords ===
  1`), y el build la traduce; escrita entre comillas se guardaría como un texto.
- **De qué registro.** El contexto de un front component no dice de qué objeto
  es el registro abierto, así que *New customer* prueba el id como persona,
  oportunidad y suscripción, y por REST como conversación.
- *Pagar al equipo* también es un formulario de la app desde #227: el comando
  fijado en la ficha de un equipo, y el botón «Pagar» de «Comisiones por pagar»
  en el Inicio del dueño. Enseña el bote por moneda, el reparto entre los
  empleados activos y las comisiones de un pago que ya no está confirmado; paga
  con un segundo clic, solo lo que enseñó, y termina con lo que cobró cada uno.
  El workflow manual se retiró, y con él la flag Workflows del Owner.
- Sin esa flag el Owner no abre un workflow. Cómo van lo dice el bloque
  **Automatizaciones** de su Inicio (#242): cuándo corrió cada uno, su último fallo
  de la semana y si uno programado va con retraso. La app lo lee con su propio
  token.
- **Poner en marcha a un miembro o una plataforma** ya no depende del Admin (#240).
  El bloque **Equipo y plataformas** del Inicio del Owner enseña lo que antes solo
  veía el Admin en «Team setup»: quién vende sin Employee, un empleado sin equipo,
  nombres que no son los del miembro, las vistas que le faltan a una plataforma y
  las etiquetas que faltan en Chatwoot, cada paso con su botón (ruta `setup`, solo
  Owner y Admin). Las etiquetas son la excepción: **Crear las etiquetas** solo le sale
  al Admin, porque crearlas es configurar Chatwoot (#282, decisión del dueño del
  2026-09-26). El Owner ve cuáles faltan y que se lo pida al Admin. Las vistas las
  crea con su token, porque el Owner tiene VIEWS; y enseña la comisión que aplica
  cada plataforma, con los valores por defecto de la app cuando sus campos están
  vacíos. El rol y el idioma de un miembro siguen siendo de Twenty: leer el rol de
  otro pide ROLES, que la app no tiene.

## La barra lateral y las vistas

Arriba, lo del día de quien mira; debajo, una carpeta por tema. Las etiquetas
de Subscriptions van en inglés con su traducción `es-ES`; las de Chat, en
español.

| Posición | Entrada | App | Qué abre |
|---|---|---|---|
| -2 | Inicio | subs | la página del día: los chats y las tareas de quien mira, las tareas y los chats del equipo que no tiene nadie, y los leads, pruebas y renovaciones de sus plataformas (desde 2026-09-26, #312), y el mes para el dueño (desde 2026-09-24). Por ser la primera, es la página de entrada |
| -1 | Bandeja | chat | la bandeja |
| -0.9 | My tasks · Mis tareas | subs | sus tareas abiertas, por vencimiento |
| -0.85 | Customer funnel · Embudo de clientes | subs | los clientes, por etapa (desde 2026-09-26, #312; antes, «My funnel», los del responsable que miraba, y antes «My pipeline», sus tarjetas de Opportunity) |
| -0.8 | Customers ▸ | subs | Customers · Leads · Subscriptions · Payments |
| -0.75 | Business ▸ | subs | Commissions · Payouts · Employees · Teams |
| -0.7 | Catalog ▸ | subs | Price list · Platforms · Services · Plans |
| -0.65 | Chat ▸ | chat | Abiertas (las conversaciones) · Disponibles (las etiquetas que se pueden poner, desde 2026-09-23, con lo que hace cada una desde 2026-09-24) · Respuestas rápidas · Plantillas de WhatsApp · Mis avisos (los avisos sin leer de quien mira; hasta el 2026-09-24, arriba, en −0.95) · Canales (con la marca de cada bandeja). «Borradores por aprobar» salió de la barra el 2026-09-26 (#276): sin IA estaba siempre vacía; la vista sigue en Artículos de ayuda |
| 0 a 6 | lo estándar | Twenty | People, Opportunities, Tasks, Notes, Dashboards, Workflows… |

**Las etiquetas se ponen con el selector** desde el 2026-09-24 (plan de mejoras, PR14):
el menú «⋯» de la bandeja y el comando **Etiquetas** de la ficha de la conversación (en «⋯» y ⌘K; sin fijar desde #235).
Ofrecen solo las del catálogo, cada una con su color y lo que otra app hace con ella, las
sugeridas por la IA primero y «Aplicar sugerencias». En la lista, cada chip va en su color
de Chatwoot. El campo Labels de la ficha es de solo lectura.

**Arriba, cuatro entradas** desde el 2026-09-24 (plan de mejoras, PR13): Inicio,
Bandeja, Mis tareas y el embudo, que es el de todo el equipo desde el 2026-09-26
(#312: nadie es responsable de un cliente). Lo demás va en carpetas: los avisos en
Chat. Lo estándar de Twenty (People, Tasks, Notes…) no es
de ninguna app y un `apply` no lo toca: quitarlo o moverlo es un paso a mano del admin,
y People y Tasks repiten Customers y My tasks.

Twenty oculta lo que un rol no lee. Al Agent le desaparecen Dashboards y
Workflows, y de Business solo le queda Employees: ve a todo el equipo, pero no
comisiones, liquidaciones ni equipos. El plan decía que el Agent no vería
Business; la carpeta se ve porque Employees es legible.

Un ítem que abre una vista se muestra con el nombre de la vista y, al lado, el
del objeto (visto en local); el `name` del ítem no se ve. Por eso la entrada de
las conversaciones sale como «Abiertas · Conversaciones».

«Yo» es quien abre la vista: Twenty lo resuelve para cada miembro.

| Objeto | Vista | Filtro · orden |
|---|---|---|
| Task | My tasks · Unassigned | asignada a mí / sin asignar, sin las DONE · por vencimiento |
| Opportunity | My pipeline · My renewals (kanban) · Unowned · Lost | el embudo de antes: se conservan mientras Opportunity esté activa |
| Person | Blocked; Customers y Leads ganan teléfonos y emails | BLOCKED |
| Subscription | Trials · Pending | pruebas, el vencimiento más reciente primero / PENDING, la más antigua primero |
| chatNotification | Mis avisos; «Sin leer» pasa a llamarse «Avisos del equipo» | para mí y sin leer · las recientes primero |
| chatConversation | Mis conversaciones · Sin asignar · SLA vencido; «Abiertas» muestra el miembro asignado y oculta el nombre de Chatwoot | abiertas y asignadas a mí / sin miembro / BREACHED |
| chatKnowledgeArticle | Borradores por aprobar (fuera de la barra desde #276: se llega desde el selector de vistas de Artículos de ayuda, y quien use la IA puede añadirla a sus favoritos) | DRAFT · los más observados primero |

- **El tablero de tareas del equipo** es el «By Status» de Twenty; no se
  duplica.
- **«Sin asignar» quiere decir «sin miembro».** Una conversación asignada en
  Chatwoot a un agente que no es miembro de Twenty sale ahí: su tarjeta nace
  sin dueño y sus avisos, sin destinatario. Se arregla dando de alta al agente.
  Un aviso sin destinatario sale solo en «Avisos del equipo». Desde #228, la
  pestaña «Sin asignar» de la Bandeja cuenta igual que la vista, el tablero y el
  Inicio; antes miraba el nombre que manda Chatwoot.
- **Cuando se va un miembro** (#228), `chat-member-removed` lo saca de la cuenta
  de Chatwoot (su usuario se conserva, con sus mensajes), vacía su nombre en las
  conversaciones del espejo y olvida su token. Chatwoot desasigna sus
  conversaciones, que pasan a «Sin asignar». A un administrador de Chatwoot no
  se le quita solo.
- **«Pending» ordena por la fecha de alta**, porque una suscripción pendiente
  nace sin fecha de inicio. Es el `createdAt` de Twenty, cuyo identificador se
  deriva del de la app y el del objeto (`getFieldUniversalIdentifier`), así que
  es el mismo en todos los workspaces.
- **Un ítem de la barra lateral no cambia de destino.** Twenty no deja cambiar
  el tipo de un ítem, y no compara la vista, el objeto ni la página a la que
  apunta (`viewId`, `targetObjectMetadataId` y `pageLayoutId` van con
  `toCompare: false`): un `apply` le cambia el nombre, la carpeta y la posición,
  pero no lo que abre. Por eso «Packages» pasa a ser «Price list», «Funnel» pasa
  a ser «My pipeline» y «Avisos» pasa a ser «Mis avisos», los tres con
  identificador nuevo. El `apply` borra los viejos y pide `-f`.

## Las fichas

| Ficha | Qué cambia | Quién lo coloca |
|---|---|---|
| Person | El embudo primero en el grupo de emails y teléfonos («General»): etapa, plataforma, fecha de etapa, cotización y motivo; después, Price tier y Customer since. Ocultos los grupos que solo muestran campos de empresa («Work» y «Social») | el instalador |
| Person | Pestaña Subscriptions justo después de Home (12); las conversaciones **no** tienen pestaña: van en un widget al final de la Home (#143, índice 1000: las instancias numeran distinto y Twenty deja compartir índice) | el manifiesto |
| Opportunity | Owner en «Deal», delante del embudo (hasta 2026-09-23: el instalador ya no toca Opportunity) | — |
| Opportunity | Conversaciones justo después de Home (15) | el manifiesto |
| Subscription | Trial junto al estado, en «Service» | el manifiesto |
| Subscription | «Access» (usuario, contraseña y notas, en su propio registro) entre los campos y los pagos; el grupo de campos «Access» viejo, oculto; External ID pasa a «Service» (#292) | el manifiesto |
| Payment | Las comisiones, en su propia pestaña «Commission» (15): el Agent, que no las lee, ve ahí el aviso y no en mitad del pago | el manifiesto |
| Conversación | La bandeja como relación (`chatInbox`, de solo lectura), en «CRM»; oculto el nombre en texto que manda Chatwoot, y también el equipo de Chatwoot y el contacto de canal (#314) | el manifiesto |
| Conversación | Desde el 2026-09-26: «Número» oculto; el equipo, de solo lectura y sin llevarse a Chatwoot; «Pospuesto hasta» se edita (una fecha futura la pospone en Chatwoot, vaciarla reabre una pospuesta; una fecha pasada o una conversación resuelta vuelven atrás). El pie de la ficha, sin botones de Chat: Asignármela, Abrir en la Bandeja y Resolver siguen en «⋯» y ⌘K. Desde el 2026-09-27 el pie lleva el botón «Nuevo servicio» de Subscriptions, junto al corazón; Cotizar y Seguimiento, en «⋯» | el manifiesto de cada app |
| Conversación | Desde el 2026-09-27, dos pestañas para atender. **«Conversación»** (0, antes «Ficha»): los campos de Chat, sueltos en el índice 10. **«Cliente»** (10, la antigua «Conversations» con el mismo id), por índice: los datos del cliente, una lista ordenada (0), sus suscripciones (1) y sus pagos (2), de Subscriptions; sus conversaciones (10) y el aviso de «sin cliente» (11), de Chat. Detrás, Tareas, Notas, Cronología (45) y Adjuntos (50): el widget de ficheros de Twenty, y lo que se suelta ahí va al cliente (`chat-send-attachments`). Sin persona, en «Cliente» solo sale el aviso | el manifiesto de cada app |

- **Por qué el instalador.** Un `apply` no mueve los campos de la ficha de
  **Person** a otro grupo ni oculta sus grupos, porque esos view fields y esos
  grupos son de `twenty-standard` y no de la app.
  - **La causa que decía esta nota era falsa** (corregido el 2026-09-17, #145).
    Twenty **sí** compara `viewFieldGroupUniversalIdentifier` y el `isVisible`
    de un grupo, ya en v2.39.1
    (`all-universal-flat-entity-properties-to-compare-and-stringify`), y
    **medido el 2026-09-17**: mover un campo de grupo en nuestra propia vista
    (`conversation-record-fields.view.ts`) sale en el `plan` como
    `viewFieldGroupUniversalIdentifier` de un grupo a otro.
  - Que la causa real sea la propiedad de las entidades está **sin comprobar**:
    es la explicación que queda cuando se descarta la anterior **(inferencia)**.
  - Lo hace `arrangeLayouts` (`handlers/automations/layouts.ts`) en cada
    Install o Reinstall, y solo eso el botón **Arrange pages**, que no toca los
    workflows. Busca los grupos por sus campos y no por la etiqueta, y no
    vuelve a mover lo que ya está en su sitio.
  - Si alguien vuelve a mostrar «Work», el siguiente Install lo oculta otra
    vez. Un grupo en el que alguien puso otro campo no se oculta.
- **Las pestañas y los widgets sí van en el manifiesto.** Twenty compara la
  posición de una pestaña y la pestaña de un widget: la tabla de comisiones del
  pago se mueve a su pestaña sin cambiar de identificador.
  - **Salvo si la pestaña de la que sale se borra en el mismo apply** (2026-09-27,
    leído en Twenty 2.42.6). Twenty borra las pestañas antes de actualizar los
    widgets, y el borrado cae en cascada sobre los suyos: el widget «mudado»
    desaparece en silencio, y el `plan` siguiente vuelve a proponer crearlo. Por
    eso las tablas de Subscriptions que salieron de sus pestañas a «Cliente»
    llevan ids nuevos.
- **El widget «Company» vacío de Person sigue a mano** (runbook, §1): quitarlo
  pide el permiso de layouts al rol de la app y a la persona.

## ⌘K

Las condiciones esconden un comando cuando no aplica. Son cosméticas: el
cerrojo de verdad está en la ruta de cada comando, que actúa con el rol de
quien lo pulsa.

| Comando | Se ve cuando |
|---|---|
| New customer (⌘K) | quien mira puede escribir personas y suscripciones |
| New subscription · Register payment · Quote sent · Follow-up task | hay un registro, y quien mira puede escribir lo que crea: suscripciones, pagos, personas o tareas |
| Mark lost | lo mismo, y la persona es un lead (Lead, Cotizado o En prueba) |
| Resolver · Reabrir · Pendiente | alguna de las elegidas no está ya en ese estado, y quien mira puede editar conversaciones. Los de posponer se fueron el 2026-09-26: se pospone con la fecha de «Pospuesto hasta» en la ficha |
| Marcar como urgente | alguna de las elegidas no es ya urgente, con la misma condición de permiso |
| Asignármela | quien mira puede editar conversaciones |
| Los tres del asistente | hay una sola conversación, porque el componente rechaza varias |

- **Se escriben como código** con las variables del SDK
  (`targetObjectWritePermissions.payment`, `everyEquals(selectedRecords, …)`).
  El build las traduce al lenguaje de Twenty (`&&` → `and`, `!` → `not`).
  - Nuestros validadores copian esa transformación del CLI, porque el SDK no la
    exporta.
  - Sin ella, importar un comando que lee una propiedad de esas variables
    lanza un error.
- **Fallan hacia visible.** `noneEquals` y `noneDefined` dicen que no con la
  lista vacía, que es lo que hay mientras el registro no está cargado, y
  esconderían el botón. Por eso se usan `!everyEquals` y `!someDefined`.
- **Sin condición de IA.** El SDK no exporta `permissionFlags`, y todos los
  roles del diseño tienen el permiso de IA.
- **Cualquiera puede cambiar el menú de todos.** Las mutaciones de comandos de
  Twenty no comprueban permisos (`NoPermissionGuard`). El informe está en
  [upstream/twenty-comandos-sin-permisos.md](upstream/twenty-comandos-sin-permisos.md),
  para mandarlo a Twenty por correo.

## El dashboard «Atención»

Para el dueño: cómo va la atención sin abrir la bandeja. Vive en Dashboards,
junto a los dos de Subscriptions.

| Widget | Qué cuenta |
|---|---|
| Abiertas · Sin asignar · SLA vencido · SLA por vencer | las conversaciones abiertas; de ellas, las que no tienen miembro asignado y las que tienen el SLA en BREACHED o en DUE_SOON |
| Abiertas por agente | por miembro asignado |
| SLA de las abiertas | por estado del SLA |
| Abiertas por bandeja | por la relación `chatInbox` |
| Nuevas por día (30 días) | por `createdAt`, día a día |

- **El layout es de Chat y el registro lo pone Subscriptions.** Una app
  puede traer layouts pero no registros, así que el instalador de
  Subscriptions crea el registro de Dashboard que lo muestra, como hace con
  los suyos. Sin Chat instalado el layout no existe, y el panel lo marca
  «Needs Chat» en vez de fallar.
- **Aquí Install sí sirve.** El panel cuenta también los dashboards que
  faltan, así que después de desplegar el botón vuelve a estar activo y solo
  crea lo que falta. Si los workflows ya estaban, no crea ninguno.
- **«Abiertas» es `status` CONTAINS `open`**, como en la vista «Abiertas»: el
  estado es texto hasta #72.
- **El Agent no lo ve**, porque su rol no lee dashboards.

## Lo que la plataforma no deja

| Límite | Consecuencia |
|---|---|
| Vistas, fichas, pestañas, widgets, navegación y ⌘K no tienen rol | Un solo layout; se recorta por permisos. La barra lateral oculta sola los objetos que el rol no lee, y una carpeta sin nada legible desaparece (`isNavigationMenuItemReadable.ts`, `useReadableNavigationMenuItems.ts`) |
| Lanzar un workflow manual exige WORKFLOWS, que también deja editarlos y borrarlos | Los formularios del agente son formularios propios de la app (sección anterior) |
| Los botones de los workflows manuales se ven para todos | Ya no queda ninguno: pagar al equipo es un formulario de la app (#227) |
| Permisos por fila («solo lo mío») | Enterprise; no hacen falta: el agente ve todo el equipo |

## Alta, roles y ajustes a mano

En cada workspace, una vez, con sesión de admin:

1. Ajustes → General → pestaña **Security** → **Default Role = Agent** (quien
   entre por invitación entra como agente). Con Member por defecto, quien acaba
   de entrar ve la carpeta Negocio entera (#216); el dinero ya no, porque el
   código lo reserva al Owner y al Admin. Lo vigila la sonda de contrato
   «Quien entra por invitación recibe el rol Agent».
2. El dueño, a **Owner** (Roles → Owner → Assignment).
3. Comprobar que ninguna API key use «Member» y **borrar «Member»**: tiene
   todos los permisos de datos, destruir incluido, y es editable. Sus miembros
   pasan al rol por defecto.
4. Por cada agente, un **Employee** por equipo, y a cada equipo su plataforma: sin
   Employee, sus ventas no generan comisión. Quien vende para dos plataformas va en
   un equipo de cada una ([runbook](runbooks/subscriptions.md), §4, «Comisión»).

## Llevarlo a Railway

Fusionar una PR no despliega nada: no hay despliegue automático. Con `main`
al día:

1. `yarn twenty -r railway apply` en cada app (chat-app y subscriptions-app).
   Viaja todo lo que va en el manifiesto: roles, vistas, navegación, fichas,
   comandos, formularios, layouts de dashboard y el código de las funciones.
   Desde P4, las dos piden `-f`, porque borran los ítems de la barra lateral
   que cambiaron de destino: «Packages» y «Funnel» en subscriptions-app,
   «Avisos» en chat-app. Antes, `yarn twenty -r railway plan` en cada una, para
   comprobar que no se borra nada más.
2. Ajustes → Apps → Subscriptions → Settings → **Reinstall**, cuando la fase
   cambie el catálogo de workflows (desde Twenty 2.42.6, Reinstall rehace también
   los dos workflows con bucle, #139, y un workflow nuevo basta con Install; ver
   `runbooks/railway.md`), o **Arrange pages** cuando solo cambie la
   colocación de campos en las fichas (P5). Arrange pages no toca los
   workflows; Install se queda desactivado cuando no falta ninguno. En producción, desde el 11/09, la
   bandeja de avisos y las plantillas están en «none» para no escribir a
   clientes: Reinstall conserva lo que muestran los selectores, así que no hay
   que tocarlos. Después, comprobar por GraphQL que ningún paso usa
   `chat-notify-*` y que el total de `chatMessages` no cambia.
3. Los pasos a mano de la sección anterior. En producción, antes de borrar
   «Member»: desde el 11/09 ese rol tiene el permiso de Workflows para que Sael
   lance los formularios de workflow. Hay que darle antes su rol: Owner si P3
   no se despliega a la vez, porque Agent no puede lanzar workflows.
4. Los arreglos de datos valen para lo nuevo: lo que ya existe no se rellena
   solo.

## Cómo se verificó

**P0 (2026-09-11, en local, con un miembro de prueba en «Subscriptions Agent»
y suplantación desde la sesión de admin):**

- Al pulsar «New subscription», la primera petición del front
  (`workflowVersion`) volvió `FORBIDDEN · PERMISSION_DENIED`: sin WORKFLOWS no
  se abre ni el formulario.
- La barra lateral del agente solo mostraba lo que su rol leía (sin avisos del
  chat, respuestas rápidas, plantillas, canales, dashboards ni workflows).
- La bandeja no le funcionaba: el rol no tenía objetos del chat («Entity
  performing the request does not have permission»).
- «Stop impersonating» devolvió la sesión de admin sin volver a entrar.

**P1 (2026-09-11, en local, el mismo miembro de prueba pasando por Agent y
Owner):**

- `apply`: 32 altas, 23 cambios, 0 borrados. Por API: Agent conserva el
  identificador y al miembro; Owner lleva sus diez flags; `commissionRate`
  queda oculto al Agent; el rol de función de Subscriptions sale del selector
  de roles.
- **Agent**: la bandeja carga; aparece el botón de IA; la barra lateral oculta
  sola Dashboards, Workflows, Commissions, Payouts y Teams; la carpeta sale en
  español.
- **Owner**: ve comisiones, payouts, equipos, dashboards y workflows; en
  Ajustes solo Perfil, Experiencia y Miembros; «Pay team commissions» sobre el
  equipo vacío de pruebas pasa el cerrojo (`ok: true`).
- **Admin**: lo mismo pasa el cerrojo.
- Por API key, pagar y sembrar responden que no.

**P3 (2026-09-11, en local; como admin y, por suplantación, con el mismo
miembro de prueba como Agent y como Owner; personas de prueba sin teléfono):**

- `apply`: 11 altas (cinco formularios y seis comandos), 2 cambios, 0 borrados;
  después, retoques de los formularios, sin borrados. Escrita como texto, la
  condición de los comandos se guardaba como un literal
  (`'numberOfSelectedRecords == 1'` en el plan); escrita como código, el build
  la traduce.
- **Reinstall**: salen los seis workflows de formularios, y los 15 que quedan
  son idénticos a los de antes, normalizados (sin ids ni fechas). El escenario
  4 del runbook («Register payment» por la ruta, con el mismo estado previo)
  dio los mismos pasos antes y después en «Payment received» y «Payment moves
  the funnel».
- **Admin**:
  - *New subscription* desde la Person: servicio → plan (el único se elige
    solo) → paquetes con la lista del cliente primero; sin método, el aviso sale
    junto al botón; al guardar, suscripción y pago, «Payment received» la activa
    y el aviso al cliente se queda en «The person has no phone number», sin
    mandar nada.
  - *Register payment*: el paquete del último pago ya elegido, la fecha de ayer
    en el selector nativo (se guarda a mediodía local), la suscripción se alarga
    un mes.
  - *Quote sent* con «any plan» (cada paquete lleva su plan delante): la tarjeta
    pasa a Quoted con monto, paquete, servicio y plataforma.
  - *Mark lost*: Lost con el motivo y la fecha de cierre.
  - *Follow-up task* desde ⌘K: la tarea es de quien la pulsa, vence mañana a
    mediodía y queda enlazada a la oportunidad y a su persona; el aviso de error
    se va al escribir.
  - *New customer*: desde la ficha de una conversación empieza con su persona;
    desde la bandeja, sin ella; la búsqueda encuentra por nombre y apellido
    juntos («QA Chat»).
- **Agent**: los mismos botones y los formularios en español; el catálogo se
  lee (sin `commissionRate`); *Follow-up task* le deja la tarea a él y
  *Register payment* registra el pago con su rol, sin comisión (no tiene
  Employee) y sin duplicar la tarea abierta del dueño.
- **Owner**: *Mark lost* con su rol; ve Dashboards y Workflows.
- **Por la interfaz**: los 15 workflows abiertos nodo a nodo (disparador y cada
  paso), sin ningún «Not Found», «Select a field» ni «Select a Company». Cinco
  se recorrieron con el panel del navegador oculto, pulsando los nodos por JS y
  leyendo el texto del panel, que llegaba lleno y encabezado por el nombre de
  cada paso.
- Visto de paso: con la suplantación, las etiquetas de la app (comandos, la
  carpeta de la barra lateral) salían en inglés con la interfaz en español,
  aunque el servidor las devuelve traducidas con `x-locale: es-ES`. Parece la
  caché de la sesión del admin en el front; sin suplantar no se probó.

**P4 (2026-09-11, en local; como admin y, por suplantación, con el mismo
miembro de prueba como Agent y como Owner):**

- `apply` de subscriptions-app:
  - 102 altas, 23 cambios y 1 borrado («Packages»);
  - después, 1 alta y 1 borrado: «My pipeline» con identificador nuevo;
  - por último, 3 altas: la columna del nombre.
- `apply` de chat-app: 52 altas, 17 cambios y 1 borrado («Avisos»).
- Los checksums de los front components cambian sin que cambie su código:
  - en subs, porque el bundle lleva el catálogo `es-ES`;
  - en chat, porque el sourcemap lleva el fichero de constantes entero. Un uid
    que solo está en las constantes nuevas aparece en los 12 sourcemaps y en
    ningún bundle.
- **Admin**: la barra lateral de la tabla de arriba, y cada vista con el
  recuento que da la API:

  | Vista | Recuento |
  |---|---|
  | My tasks | 2 |
  | Unassigned | 4 |
  | My pipeline | 8 |
  | My renewals | 0 |
  | Unowned | 8 |
  | Lost | 4 |
  | Blocked | 0 |
  | Trials | 3 |
  | Pending | 4 |
  | Mis avisos | 3 |
  | Avisos del equipo | 12 |
  | Mis conversaciones | 2 |
  | Sin asignar | 10 |
  | SLA vencido | 6 |
  | Borradores | 0 |

  El filtro «yo» sale como un chip «Assignee: Me» u «Owner: Me».
- **Agent**:
  - sin Dashboards ni Workflows, y Business solo con Employees;
  - «Mis tareas», con su tarea y el chip «Asignado: Yo»;
  - «Mi embudo», «Mis avisos» y «Mis conversaciones», vacíos, como por API.
- **Owner**: Business con sus cuatro ítems, Dashboards y Workflows. Después, el
  miembro volvió a Agent.
- Encontrado y arreglado: Twenty solo pinta las columnas que declara la vista,
  y Customers y Leads nunca declararon el nombre. Ahora va primero.
- Visto de paso: con la suplantación, las carpetas de la barra lateral siguen
  saliendo en inglés. Los ítems de vista no, porque usan el nombre de la vista,
  que sí llega traducido.

**P5 (2026-09-11, en local, como admin; la pestaña de comisiones, también
como Agent):**

- `apply` de subscriptions-app, sin borrados:
  - 2 altas (la pestaña «Commission» y el campo Trial) y 9 cambios;
  - después, 7 cambios más con la acción `arrange`.
- `apply` de chat-app, sin borrados: 1 alta (la bandeja como relación) y 9
  cambios.
- **Install no servía.** Su botón se desactiva cuando no falta ningún
  workflow: con todo instalado, solo Reinstall colocaba los campos, rehaciendo
  los workflows. De ahí el botón **Arrange pages** y la acción `arrange` de la
  ruta.
- **Arrange pages.** La primera vez dijo «Pages arranged: 15 change(s).»; la
  segunda, «The pages were already in place.». Los 15 cambios, por API:
  - 10 en Opportunity: el dueño entra en «Deal» y los nueve campos del embudo
    se corren un puesto;
  - 3 en Person: los campos de cliente, primeros en «General»;
  - 2 grupos ocultos, «Work» y «Social».
- **En el navegador, en tema oscuro:**
  - Person (QA Chat 1): «General» empieza por Customer status, Price tier y
    Customer since, sin «Work» ni «Social». La pestaña Subscriptions (desde el
    2026-09-24, «Customer», con la nota del siguiente paso arriba) va delante
    de las estándar. **Desde el 2026-09-17 (#143)** las conversaciones ya no
    tienen pestaña: son un widget de la Home, entre Oportunidades y Listas, y
    por tanto se ven desde cualquier pestaña. Medido: la pestaña pintaba el
    mismo chip con el mismo alto y solo cambiaba el ancho.
  - Opportunity: Owner en «Deal»; Conversaciones es la primera pestaña.
  - Subscription: Trial junto al estado.
  - Payment: la ficha sin la tabla; la pestaña Commission con su comisión.
  - Conversación: la bandeja en «CRM», y `inboxName` ya no sale. Ninguna
    conversación tiene el nombre sin la relación: 6 tienen relación y otras 6,
    de prueba, no tienen ninguna de las dos.
  - Agent (el miembro de prueba, por suplantación): la pestaña sale como
    «Comisión» y solo muestra el encabezado «Comisiones», sin filas. Twenty no
    pinta un aviso de acceso: la tabla sale vacía. Ocultar el widget por
    permiso (`conditionalAvailabilityExpression`) sería una mejora posible, sin
    probar.
- Visto de paso: los botones del panel de ajustes siguen saliendo sin estilo.
  Es el `Button` de twenty-ui dentro del sandbox, como en P3.

**P6 (2026-09-11, en local, como admin y, por suplantación, con el miembro de
prueba como Agent):**

- `validate:definitions` fallaba al importar un comando que lee una propiedad
  de las variables del SDK. Los dos validadores copian ahora la transformación
  del CLI. En el manifiesto compilado, las expresiones salen ya traducidas
  (`and`, `not`, `==`).
- `apply`, sin borrados: 6 comandos cambiados en subscriptions-app y 10 en
  chat-app. Ningún front component cambia.
- **Como admin:**
  - oportunidad en Lost: sin «Mark lost», con «Quote sent»;
  - oportunidad en New: con «Mark lost»;
  - conversación abierta con oportunidad: sin «Crear oportunidad»; sin
    oportunidad, con el botón;
  - en ⌘K de una conversación abierta: sin «Reabrir», y con pendiente,
    posponer, urgente y los tres del asistente;
  - «Register payment» en la suscripción y «New subscription» en la persona.
- **Como Agent**: los mismos botones en los mismos registros. Su permiso de
  escritura sobre esos objetos no esconde nada.
- En local no hay conversaciones resueltas, así que «Reabrir» solo se vio
  oculto.

**P7 (2026-09-11, en local, como admin y, por suplantación, con el miembro de
prueba como Agent y como Owner):**

- `apply`, sin borrados:
  - chat-app: 10 altas (el layout, su pestaña y 8 widgets);
  - subscriptions-app: 7 cambios (la ruta del instalador y los front
    components, por `es-ES`).
- **Install.** Con los workflows ya instalados, el botón volvió a estar activo
  porque faltaba el dashboard. Respondió «Done: 0 workflow(s) and 1
  dashboard(s) created.».
- **Admin y Owner.** El dashboard sale en la lista junto a los dos de
  Subscriptions, y cada cifra coincide con la API:
  - tarjetas: 12 abiertas, 10 sin asignar, 6 con el SLA vencido y 0 por vencer;
  - por agente: 10 sin asignar y 2 del admin;
  - por SLA: 6 vencidas y 6 sin estado;
  - por bandeja y por día: con datos.
- **Agent.** No tiene Dashboards en la barra lateral. La lista responde
  «Objeto no compartido», y la URL directa del dashboard abre vacía.
- No se pudo distinguir el filtro de estado (`status` CONTAINS `open`): las 12
  conversaciones del workspace local están abiertas, así que con filtro y sin
  él sale lo mismo. Usa el mismo operando que la vista «Abiertas», que sí
  filtra.
- Al terminar, el miembro de prueba volvió a Agent.
