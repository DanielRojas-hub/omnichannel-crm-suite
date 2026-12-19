# Evaluación: quitar el responsable del cliente

> 2026-09-26, issue #312. Se hizo leyendo el código de las dos apps y el de Chatwoot 4.18
> (`vendor/chatwoot`), y consultando el Twenty 2.42.6 y el Chatwoot locales. Cada
> afirmación dice si es **código** (leído), **medido** (visto en local) o **(inferencia)**.

## La pregunta

El equipo trabaja por turnos. Cada cliente tenía un **responsable**: el campo
`customerOwner` de la persona, un solo miembro. Cuando el cliente escribe o le toca un
seguimiento, ese miembro puede no estar de turno. El dueño quiere que **cualquier agente
de una plataforma pueda atender a cualquier cliente de esa plataforma**.

## Qué hacía el responsable

Se fijaba **una vez**, con lo primero que pasara (**código**, `handlers/funnel.ts`, `fillEmpty`):

- el primer miembro al que se asignaba una conversación del cliente («Lead from chat» y
  «Conversation owner becomes customer owner»);
- quien registraba un pago;
- el vendedor del último pago, al pasar a Por renovar;
- quien pulsaba **Tomarlo** en el panel Cliente o en el Inicio;
- «Dar de baja a un miembro», que pasaba sus clientes a otro.

Y decidía tres cosas:

| Dónde | Qué hacía el responsable | Desde #312 |
|---|---|---|
| Inicio | «Leads por seguir» y «Clientes por renovar»: solo los de quien mira. «Pruebas que terminan» y «Vencen hoy o mañana»: los suyos y los de nadie. Una tarjeta «Sin responsable» con **Tomarlo** | Todo por plataforma: la de quien mira y los clientes sin plataforma. «Tareas del equipo» y «Chats sin asignar» en lugar de «Sin responsable» |
| «Mi embudo» | El kanban de los clientes de quien mira, arriba en la barra | Arriba, el «Embudo de clientes» de todo el equipo; cada plataforma tiene el suyo («Embudo de clientes · CÓDIGO») |
| Tareas automáticas | Seguimiento, Perdido sin respuesta, Terminó la prueba, Recuperar y Ahora inactivo, asignadas al responsable. Sin responsable, sin asignar y fuera de todo Inicio | Sin asignar, para el equipo de la plataforma del cliente: salen en «Tareas del equipo» de cada agente de esa plataforma, y uno la toma con **Me la quedo** |

## Qué no hacía

- **Permisos.** No hay permisos por fila: el Agent ya veía y editaba a todos los clientes
  (**código**, `constants/role-matrix.ts`). Los permisos por fila de Twenty son Enterprise
  (`docs/layout-y-roles.md`).
- **Comisiones.** Van a quien registró el pago («Registered by»), en la bolsa del equipo
  de la plataforma, y se reparten a partes iguales entre sus empleados activos (**código**,
  `handlers/accrue-commission.ts`, `handlers/pay-plan.ts`). El responsable solo se copiaba
  **desde** el vendedor, nunca al revés. Quitarlo no toca el dinero.
- **El chat.** chat-app nunca lee el campo (**código**). Quien atiende un mensaje es el
  asignado de la conversación en Chatwoot, no el responsable del cliente.

## Decisiones del dueño (2026-09-26)

1. **Las tareas automáticas van al equipo**: sin asignar, en el Inicio de los agentes de la
   plataforma del cliente, con «Me la quedo».
2. **El chat se queda como está.** Lo que se vio está abajo, para cuando se quiera abordar.
3. **El campo se borra ya**, sin fase intermedia de ocultarlo. Se pierde quién llevaba a
   cada cliente. En local, el `apply` que lo borra lo lanzó el dueño.

## De qué plataformas es cada uno

Se reutiliza lo que ya existía para las comisiones: miembro → Employee (una fila por
equipo) → Team → `team.platform` (`loadMemberPlatforms`, `handlers/home.ts`).

- Sin fila de Employee, o con un equipo sin plataforma, se ven **todas**.
- Un cliente **sin plataforma** sale a todos, hasta que el chat (una etiqueta o la marca
  de la bandeja), una cotización o un pago le pone una.
- Una suscripción cuenta por su propia plataforma, y una tarea sobre una suscripción
  también. Una tarea sin suscripción cuenta por la plataforma de su persona. Así, la
  renovación en ENLINEA de alguien cuya plataforma es MV PLAY sale a quien vende ENLINEA.
  En local, esa persona existe: tiene suscripciones en las dos (**medido**).
- Una tarea sobre un cliente que está en la papelera no sale a nadie: Twenty devuelve
  vacío el enlace a una persona borrada (**medido** en la API local).

## El chat y los turnos (para más adelante)

Quitar el responsable resuelve el **seguimiento** (leads, renovaciones, pruebas, tareas).
El momento en que **el cliente escribe** depende del chat, y ahí hay dos cosas:

- **La asignación de una conversación abierta se queda.** Si el cliente vuelve a escribir en
  una conversación abierta, pendiente o pospuesta, el mensaje entra en ella y sigue asignada
  a quien la tenía (**código**, Chatwoot 4.18). Sus avisos de SLA van a esa persona, y el
  bloque «Chats que te esperan» solo sale en su Inicio. Los demás la ven en la pestaña «Todas» de la
  Bandeja.
- **Una conversación resuelta no vuelve a nadie.** Con `lock_to_single_conversation`
  desactivado (**medido** en las tres bandejas locales), un mensaje tras resolver abre una
  conversación **nueva, sin asignar** (`twilio/incoming_message_service.rb`, `set_conversation`),
  que sale en «Chats sin asignar» a todos. En producción no se miró.
- **La asignación automática de Chatwoot no reparte nada.** Está activa en las bandejas
  locales (**medido**), pero el reparto por turnos solo elige agentes **en línea** para Chatwoot
  (`agent_assignment_service.rb`, `online_status_tracker.rb`). Todos los agentes locales
  tienen `auto_offline` activo (**medido**), así que solo estarían en línea con el panel de
  Chatwoot abierto, y el equipo trabaja desde Twenty. **(inferencia)** Nadie recibe
  conversaciones solo.

Si hiciera falta, las opciones que se vieron:

1. **«Terminar turno»**: un comando que suelta las conversaciones abiertas de quien se va,
   para que el siguiente turno las vea en «Chats sin asignar». Se puede reutilizar lo de
   la baja de un miembro (`offboard.ts`, `PASS_CONVERSATIONS`).
2. **Turnos en Chatwoot**: «Empezar/terminar turno» pone la disponibilidad en línea o fuera
   de línea con `auto_offline` apagado (`chat-set-availability` ya existe). Así el reparto
   automático manda cada chat nuevo a alguien de turno.

## Riesgos y qué vigilar

- **Lo de todos puede acabar siendo de nadie.** Vigilar los leads que el barrido da por
  perdidos «sin respuesta» y cuántas «Tareas del equipo» se acumulan. El dueño ve las de
  todas las plataformas.
- **Dos agentes con el mismo cliente.** El asignado del chat y «Me la quedo» hacen de
  cerrojo: una tarea tomada ya no se puede tomar, y lo dice.
- **Las filas de Employee deciden qué ve cada uno.** Quien no tiene ninguna ve todas las
  plataformas; la tarjeta «Equipo y plataformas» del Inicio del dueño ya lo avisa.
- **Twenty 2.43** (#307): las tareas del equipo llevan siempre a la persona como destino,
  así que seguirán viéndose por herencia.

## Qué se cambió

En el PR de #312, todo en `apps/subscriptions-app`:

- el embudo ya no pone responsable, y sus tareas salen sin asignar;
- el Inicio pasa a ir por plataforma, con «Tareas del equipo» y «Chats sin asignar»;
- se quitan «Mi embudo», «Sin responsable», «Tomarlo» y la columna del responsable;
- sale del catálogo el workflow «Conversation owner becomes customer owner»;
- se borran el campo y su inverso.

Los pasos para producción están en `docs/runbooks/railway.md` («Tras #312»).
