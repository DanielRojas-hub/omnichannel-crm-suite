# La experiencia del empleado — estudio y línea base

> 2026-09-23. Primer paso del plan de mejoras del cliente (PR1): qué ve y qué hace hoy
> cada rol, medido en el Twenty local (`tcs`, v2.41.0) antes de tocar la navegación.
> Cada afirmación va marcada: **medido** (visto en el navegador o por la API),
> **código** (leído en el repo o en `vendor/`) o **inferencia**.

El cliente final dice que la app es complicada para sus empleados. Este documento
responde a dos preguntas antes de cambiar nada: **qué tiene delante un empleado** y **en
qué se pierde**. Los números de aquí son el «antes» contra el que se medirá el «después»
([prueba-de-usabilidad.md](prueba-de-usabilidad.md)).

## Quién usa la app

| Rol | Quién | Qué hace |
|---|---|---|
| **Agent** | el empleado | atiende chats, da de alta clientes, cobra y renueva |
| **Owner** | el dueño del negocio | mira los números, paga comisiones y revisa |
| **Admin** | quien instala | ajustes, apps y canales |

Twenty no tiene pantallas por rol: hay un solo layout, y cada rol lo ve recortado por lo
que puede leer (`layout-y-roles.md`; **código**:
`isNavigationMenuItemReadable.ts:27-55`).

## Inventario: lo que ve un Agent

### La barra lateral — 22 entradas en 4 carpetas (**medido**, suplantando a un Agent)

| Dónde | Entradas |
|---|---|
| Arriba | Bandeja · Mis avisos · Mis tareas · Mi embudo |
| Clientes ▸ | Clientes · Prospectos · Suscripciones · Pagos |
| Negocio ▸ | Empleados |
| Catálogo ▸ | Lista de precios · Plataformas · Servicios · Planes |
| Chat ▸ | Abiertas · Respuestas rápidas · Plantillas de WhatsApp · Canales · Borradores por aprobar (ya no: salió de la barra el 2026-09-26, #276) |
| Estándar de Twenty | Personas · Oportunidades · Tareas · Notas |

- **Cuatro pares llevan a lo mismo:**
  - Clientes y Personas;
  - Mis tareas y Tareas;
  - Mi embudo y Oportunidades;
  - Bandeja y Abiertas.
- **Pulsar una carpeta abre su primera vista.** Por ejemplo, «Negocio» lleva a
  Empleados (**medido**).
- **El Owner ve además:** Comisiones, Payouts y Equipos dentro de Negocio, más
  Tableros y Flujos de trabajo (**código**, `role-matrix.ts`).

### Comandos (⌘K)

- **26 propios** (**código**): 20 de Chat y 6 de Subscriptions. **8 van fijados** en
  la cabecera de la ficha:
  - Chat: Resolver, Asignármela, Crear oportunidad y Abrir la conversación;
  - Subscriptions: Nueva suscripción, Registrar pago, Cotización enviada y Marcar
    perdida.
  - Desde el 2026-09-26, Chat no fija ninguno en la ficha de la conversación:
    Asignármela, Abrir en la Bandeja y Resolver siguen en «⋯» y ⌘K. Y los cinco de
    posponer se fueron: se pospone con la fecha de «Pospuesto hasta» (**código**).
  - Desde el 2026-09-27, en la ficha de la conversación solo va fijado «Nuevo servicio»,
    de Subscriptions: en el pie del panel, junto al corazón. Cotizar y Seguimiento
    están en «⋯» y ⌘K (**código**).
- **El menú ⌘K de Twenty añade decenas de «Go to …» técnicos** (**medido**). Entre ellos:
  - «Go to Blocklists»;
  - «Go to Calendar Channel Event Associations»;
  - «Go to Message Channel Message Associations».
  - Salen en inglés aunque la interfaz esté en español, y no se pueden quitar desde una
    app.

### Formularios del agente (6, en el panel lateral)

| Formulario | Dónde |
|---|---|
| Cliente nuevo | ⌘K |
| Nueva suscripción | Persona |
| Registrar pago | Suscripción |
| Cotización enviada | Oportunidad |
| Marcar perdida | Oportunidad |
| Tarea de seguimiento | Oportunidad |

Es decir: la mitad vive en una Oportunidad, una en la Persona, una en la Suscripción y
una solo en ⌘K.

### Fichas

- **La del cliente (Persona)** (**medido**):
  - *Campos*: estado de cliente, nivel de precio, cliente desde, correos, teléfonos;
  - un bloque **Oportunidades**;
  - pestañas Suscripciones, Cronología, Tareas y «+4 Más».
  - Los valores de las listas salen en inglés: *Active*, *Expired*, *Standard*.
- **La de la conversación**, abierta a la derecha de la Bandeja: tres grupos (Atención,
  CRM y Conversación) con 15 campos.
  - Desde el 2026-09-26, sin equipo ni contacto de canal (#314).
  - Desde el 2026-09-27, dos pestañas para atender (**código**):
    - **«Conversación»** (antes «Ficha»), con esos campos;
    - **«Cliente»**: sus datos en una lista ordenada (nombre, etapa, teléfono, correo,
      plataforma, nivel de precio, cliente desde, lo cotizado, la suscripción que importa y
      el siguiente paso) y, debajo, sus suscripciones, pagos y conversaciones. Sin persona
      enlazada, un aviso dice cómo enlazarla.
    - Detrás, Tareas, Notas, Cronología y Adjuntos (hasta el 2026-09-26, «Adjuntar»; desde
      entonces, lo que se suelta ahí se envía al cliente).
    - Sustituyen a la tarjeta del cliente de arriba de la Ficha, del 2026-09-26, y a las
      pestañas sueltas Suscripciones, Pagos y Conversaciones.
  - Desde el mismo día, además, sin «Número», y «Pospuesto hasta» se edita: poner una
    fecha pospone la conversación y vaciarla la reabre. Una fecha pasada, o una
    conversación resuelta, vuelven atrás (**código**).

## Los trabajos, y el camino de hoy

**Clics** sin contar lo que se teclea. **Pantallas** = página o panel distinto. Medido como
Agent suplantado, salvo donde se indica.

| # | Trabajo | Camino hoy | Pantallas | Clics | Lo que estorba |
|---|---|---|---|---|---|
| 0 | Empezar el día | Entra directo a la **Bandeja** | 1 | 0 | Nada dice qué toca hoy: tareas, leads o renovaciones están en otros sitios (**medido**) |
| 1 | Atender un chat | Bandeja → conversación → responder; etiquetar (fila «⋯» → Etiquetas, o el campo de la ficha); asignar (ficha); resolver | 1 + ficha | ~6 | Dos sitios para etiquetar, y uno es **texto libre**: una errata crea una etiqueta nueva en Chatwoot (**código**, `ArrayFieldInput.tsx`) |
| 2 | Dar de alta (lead → prueba → pago) | Conversación → Persona → «Nueva suscripción» → servicio, plan, paquete, monto, método → guardar; después, en la suscripción, «Registrar pago» | 4 | ~10 por paso | «Cliente nuevo» solo está en ⌘K, y ⌘K no se abre dentro de la Bandeja (`pendientes.md`) |
| 3 | Renovar | Buscar → elegir entre homónimos → ficha → Suscripciones → la suscripción → «Registrar pago» → guardar | 4 | ~8 | Dos «Daniel Rojas» sin nada que los distinga en la búsqueda; siete suscripciones con casi el mismo nombre (**medido**) |
| 4 | Seguir los leads del día | «Mi embudo» (Oportunidades) y «Mis tareas», por separado | 2–3 | ~5 | El lead existe **dos veces**: la Persona en «Prospectos» y su tarjeta en «Mi embudo». Etapas y filtros en inglés: *New*, *Quoted*, *On trial*, *Won*, «Embudo: Acquisition» (**medido**) |
| 5 | Recuperar a quien vence | «Mis tareas» (Win back) + «Expiring in 7 days» (selector de vistas de Suscripciones) + «My renewals» (sin entrada en la barra) | 3 | ~6 | Tres sitios para una sola cosa (**código**) |
| 6 | Consultar acceso y vencimiento | Buscar → la persona → ficha → la suscripción → sección *Access* | 3 | ~4 | Al buscar un nombre salen primero sus **oportunidades**, suscripciones, pagos, mensajes y tareas: más de 30 resultados para una persona (**medido**) |

Los del dueño (medidos como Admin, que ve lo mismo):

| Trabajo | Camino hoy | Clics | Lo que falta |
|---|---|---|---|
| Los números del mes | Tableros → «Sales & commissions» | 2 | No se ve **lo que se lleva el negocio**, ni nada por plataforma |
| Pagar a un equipo | Negocio → Equipos → el equipo → «Pay team commissions» → formulario | ~6 | — |
| Revisar comisiones pendientes | Negocio → Comisiones → selector de vistas «Pending» | 3 | No se puede filtrar por método de pago |

## Después (2026-09-24, PR15)

Medido en local tras fusionar del PR2 al PR14, en tema oscuro: suplantando al Agent
(barra, Inicio, búsqueda) y como Admin (panel Cliente, Bandeja, selector de etiquetas,
el mes). Donde no se midió, dice **del diseño**. La prueba con empleados de verdad
(`prueba-de-usabilidad.md`) sigue siendo del dueño: estos números son la otra mitad.

### La barra lateral del Agent (**medido**)

| | Antes | Después |
|---|---|---|
| A primera vista (carpetas cerradas) | 4 arriba + 4 carpetas + 4 estándar = 12 | 4 arriba (Inicio, Bandeja, Mis tareas y el embudo: «Mi embudo» hasta el 2026-09-26, el del equipo desde #312) + 4 carpetas + 3 estándar = **11**; 8 cuando el dueño quite las estándar |
| Contando todo | 22 | 24: entraron Inicio, el embudo del equipo y Disponibles (las etiquetas). 23 desde #312: se fue «Mi embudo» y el embudo del equipo subió arriba (**del diseño**) |
| Pares que llevan a lo mismo | 4 | 3: Clientes/Personas y Mis tareas/Tareas son estándar de Twenty y los quita el dueño (runbook de Railway, paso 8); Bandeja/Abiertas se queda, la tabla sirve para filtrar y exportar. Mi embudo/Oportunidades se fue con Opportunity |

El total no baja: mejora el orden. Arriba queda lo del día, y lo demás, cerrado en su carpeta.

### Los trabajos

| # | Trabajo | Camino ahora | Pantallas | Clics | Antes |
|---|---|---|---|---|---|
| 0 | Empezar el día | Entra a **Inicio**: chats que le esperan, tareas de hoy y vencidas, las del equipo que no tiene nadie, y los leads, pruebas que terminan y renovaciones de sus plataformas (**medido**; por plataforma desde #312) | 1 | 0 | 1 / 0, sin «qué hago hoy» |
| 1 | Atender un chat | Bandeja → conversación → responder; etiquetar con el selector («⋯» o «Etiquetas»), solo del catálogo; resolver. Desde el 2026-09-26, las respuestas rápidas y las plantillas salen del botón que hay junto a «Enviar», sin atajos (**código**) | 1 + panel | ~6 | ~6, con un campo de texto libre que creaba etiquetas |
| 2 | Dar de alta | Bandeja → **Cliente** / **Nuevo cliente** en la cabecera del hilo → formulario → guardar; o **Nuevo cliente** en Inicio (**medido**: los dos abren el alta). Desde el 2026-09-26 la cabecera ya no lo lleva: ⌘K «New customer» en la ficha de la conversación, o Inicio (**código**) | 2 | ~7 | 4 / ~10 por paso, «Cliente nuevo» solo en ⌘K |
| 3 | Renovar | Inicio → «Clientes por renovar» → **Pago**, o «Buscar un cliente» (con su email o teléfono al lado) → **Pago**: el formulario abre en la suscripción que vence antes (**medido**) | 2 | ~3 | 4 / ~8, con homónimos sin distinguir |
| 4 | Seguir los leads | Inicio → «Leads por seguir», los de sus plataformas, con **Cotizar**, **Seguimiento** y **Perdido** en cada fila; o el Embudo de clientes, uno solo y en español | 1 + panel | 1–2 por lead | 2–3 / ~5, con el lead duplicado |
| 5 | Recuperar a quien vence | Inicio: «Clientes por renovar» y «Pruebas que terminan en un día» en la misma página; la tarea «Recuperar: …», en «Tareas del equipo» hasta que alguien la toma con **Me la quedo** (#312) y después en «Tus tareas», marcada «hoy» el día que vence y «vencida» después (#290; antes salía al final, «sin fecha») | 1 | 1 | 3 / ~6 |
| 6 | Consultar acceso y vencimiento | Inicio → buscar → la persona → **Cliente** dice cuándo vence (**medido**); desde el 2026-09-27, la pestaña «Cliente» de la conversación, o la pestaña «Customer» de la persona (**código**). El usuario y la contraseña, en la tabla «Acceso» de la ficha de la suscripción (desde #292, fuera de los campos de la suscripción) | 2–3 | ~3 | 3 / ~4, con treinta resultados por persona |

Los del dueño:

| Trabajo | Camino ahora | Clics | Antes |
|---|---|---|---|
| Los números del mes | Inicio → **Este mes**: lo que entró, las comisiones y lo que queda al negocio, por plataforma con los chips (**medido**: cuadra con la base) | 0 | 2, sin lo que queda al negocio |
| Pagar a un equipo | Inicio → «Comisiones por pagar» → **Pagar** junto al equipo: el formulario enseña lo pendiente por moneda y cómo se reparte, y paga con un segundo clic; cada plataforma es su bolsa (#227) | 3 | ~6 |
| Revisar comisiones pendientes | Negocio → Comisiones → «Pending · method without commission» (PR2), por método | 3 | 3, sin filtro por método |

### Lo que queda

- **La prueba con empleados reales** (`prueba-de-usabilidad.md`), antes de desplegar. Es
  la que dice si esto se entiende, y solo la puede pasar el dueño.
- **Desplegar en Railway.** Lo que corre allí es de antes del plan de mejoras: el orden
  y los pasos a mano, en `runbooks/railway.md` («Desplegar», pasos 1 a 9).
- **La tabla de suscripciones de la pestaña «Customer» de la persona sale vacía** (ya en
  `main` antes del PR11; medido): queda como tarea aparte.

## Confusiones confirmadas

Cada una va al PR del plan que la resuelve; se siguen en #198.

| # | Confusión | Evidencia | Se resuelve en |
|---|---|---|---|
| C1 | Dos embudos para lo mismo: el lead es una Persona y además una tarjeta | medido | PR6–PR7: un solo embudo sobre el cliente |
| C2 | Etapas y estados en inglés en una interfaz en español | medido; Twenty no traduce opciones de SELECT | PR6: etapas bilingües; Inicio y panel, traducidos |
| C3 | 22 entradas en la barra, con cuatro pares duplicados | medido | PR13: barra lateral |
| C4 | Se entra a la Bandeja sin un «qué hago hoy» | medido | PR10: página Inicio |
| C5 | La búsqueda entierra a la persona entre oportunidades, pagos y mensajes, y no distingue homónimos | medido | PR7 (fuera Opportunity), PR10 («Buscar un cliente» con teléfono, plataforma y etapa) |
| C6 | Etiquetas escritas a mano, y la tabla de las existentes no se ve en ningún sitio | código y medido | PR3: tabla; PR14: selector |
| C7 | Los formularios viven en cuatro objetos distintos, y «Cliente nuevo» solo en ⌘K | código | PR10–PR12: Inicio, panel del cliente y botón en la Bandeja |
| C8 | Las renovaciones están en tres sitios | código | PR7 (etapa «Por renovar») y PR10 (bloque en Inicio) |
| C9 | El ⌘K de Twenty muestra decenas de «Go to …» técnicos | medido | No se puede quitar desde una app: Inicio da la alternativa |

**Lo que parecía una confusión y no lo es.** Suplantando a un Agent en español, la barra
mostraba «Inbox», «Customers», «Business» y «Catalog» en inglés. **Sin suplantar**, con un
usuario en español, salen «Bandeja», «Clientes», «Negocio» y «Catálogo» (**medido**): es un
efecto de la suplantación, no algo que vea un empleado. `layout-y-roles.md` lo había
dejado sin comprobar.

**Detalle de ancho.** A 800 px, los dos botones de la cabecera de la ficha de Persona se
montan uno encima de otro («Enviar correo electrónico» y «Nueva suscripción»). A 1440 px no
pasa (**medido**).

## Lo que Twenty no deja cambiar (y cómo se rodea)

| Límite (2.41) | Rodeo en el plan |
|---|---|
| Ni barra ni widgets por rol | Una página propia, **Inicio**, que se adapta a lo que el usuario puede leer. Un bloque de ficha sí puede depender del rol: con `conditionalDisplay` sobre un campo que ese rol no lee, no se le pinta (PR5, **medido**) |
| Las opciones de un SELECT no se traducen | Etapas bilingües, y etiquetas propias con `t()` en Inicio y en el panel |
| La página de entrada es el primer ítem de la barra | Inicio va el primero |
| Las carpetas empiezan siempre cerradas | Lo diario va fuera de carpetas |
| Un componente propio como widget de ficha pintaba «No Data» (2.39) | El panel del cliente se abre en el panel lateral (`openSidePanelPage`) |

## Pruebas técnicas

Se hacen justo antes del PR que las necesita, y el resultado se apunta aquí.

| Id | Pregunta | Estado |
|---|---|---|
| — | ¿Un paso de workflow ejecuta la versión actual de su función? | **Sí**, por id (`logic-function.workflow-action.ts:56-86`, código). Por eso el cambio de embudo no pide Reinstall (PR0) |
| — | ¿Reinstall en 2.41 respeta los workflows con bucle? | **Sí**, desde PR0: medido en local, conservan su id |
| — | ¿Existe `runAs: 'application'` en el cliente 2.41? | **Sí**, código (`twenty-client-sdk` 2.41.0) |
| S0 | Qué hay en producción: workflows, pasos y formularios viejos | pendiente; solo lectura y con visto bueno |
| S1 | `plan` con la relación Persona→miembro, las opciones nuevas, el índice nuevo y el comando movido | **Pasa, salvo el índice** (medido): la relación Persona→miembro, sus inversas y las 4 opciones nuevas se crean sin borrar nada, y las 4 viejas conservan su id (PR6). Un comando cambia de objeto en su sitio: `availabilityObjectMetadataUniversalIdentifier` se compara y se actualiza, con el mismo id (PR7). El `plan` enseña cada relación una sola vez (un lado del par). Queda el índice (PR8) |
| S2 | `runAs: 'application'` en una función por evento que dispara un Agent | **Pasa** (PR2, medido): un Agent cambió el método de un pago a Card y `commission-follow-method` creó la comisión, que él no puede leer |
| S3 / S3b | Qué ve un Agent con campos de dinero ocultos, y si `employeeFor` falla para un Agent con ficha de empleado | **S3, en parte** (PR5, medido con los totales de la persona): la tabla All People le quita las columnas; el bloque con `conditionalDisplay` no se le pinta; las filas de la ficha las oculta Arrange pages; sin auditoría no salen en el timeline. **S3b, medido el 2026-09-24** (PR8): con la sesión de un Agent, `employees { team }` devuelve FORBIDDEN y la consulta entera queda vacía; sin `team`, funciona. Como el cliente de la app lanza con cualquier error (twenty-client-sdk), un Agent con fila de empleado no podía registrar pagos ni dar de alta clientes (**del código**). Arreglado en el PR8: su camino ya no lee Team, y `records-selection.test.ts` lo vigila |
| S5 | Nota condicionada por la etapa en la ficha | **Sí** (PR11, 2026-09-24): notas STANDALONE_RICH_TEXT con `conditionalDisplay` sobre `selectedRecords.0.customerStatus`; al mover a la persona a Por renovar sale su nota, y al volver a Activo se va |
| S6 | Grupo de campos «Dinero» creado por el instalador | **No hizo falta** (PR5): los totales van en un bloque propio, una vista FIELDS_WIDGET de la app arriba de la pestaña Subscriptions, que además se oculta al Agent |
| S7 | Una app abre el componente de la otra en el panel lateral | **Sí** (2026-09-24). En la misma app (PR10): Inicio abre el formulario de pago con `openSidePanelPage` y el id de su suscripción, y el formulario la lee con `useRecordId`. Entre apps (PR12): la Bandeja de Chat abre el panel «Cliente» de Subscriptions con la persona de la conversación, y su «New customer» con la conversación. El id del componente se busca por su id universal (`frontComponents`) |
| S8 | Componente propio como widget de ficha en 2.41 | **No** (PR11, 2026-09-24): sigue pintando «No Data». El servidor guarda la configuración sin `__typename` aunque el manifiesto lo mande. El panel Cliente se abre con un botón |
| S9 | Qué se rompe al desactivar Opportunity | **Nada** (medido en local el 2026-09-24, tras la migración). Desaparece de la barra y de las pantallas, la API la sigue sirviendo y el `plan` de las dos apps dice «No changes» (se guarda como `overrides`). Queda a mano quitar el widget «Opportunities» de la ficha de People (Layout → Customize): no desactivar el campo, que deja el widget vacío y borra los view fields de la relación |
| S10 | Un componente crea ítems en la barra propia del usuario | **No se hizo** (PR13): `createNavigationMenuItem` acepta `userWorkspaceId`, pero anclar las vistas por plataforma a cada empleado volvería a llenar la barra que el PR13 vació. Están en el selector de vistas de Customers |
| S11 | «Welcome» disparado por `customerSince` | **Sin medir** (PR7): el catálogo ya lo dispara así, pero en local no hay bandeja ni plantilla de avisos y el workflow no se crea (sin pasos). Solo afecta a instalaciones nuevas con avisos |
| S13 | El ítem en −2 se vuelve la entrada de todos | **Sí** (PR10, 2026-09-24): la raíz abre Inicio para el Admin y para un Agent suplantado |
| S14 | Sumas `sum…AmountMicros` desde el cliente tipado | **No hizo falta** (PR5): la función suma los pagos confirmados del cliente, hasta 200, y solo escribe si algo cambió |

## Datos de prueba en local (2026-09-23)

- **Solo quedan dos personas** (**medido** por la API):
  - `dda0483a`: sin teléfono, ACTIVE. Es la de las pruebas.
  - `3263e5db`: lleva el **número real del dueño**; no se usa en ninguna prueba.
- Las «QA Chat 1–4» ya no existen, aunque sus oportunidades sí.
- Los escenarios nuevos crean personas **sin teléfono** (`CLAUDE.md`).
