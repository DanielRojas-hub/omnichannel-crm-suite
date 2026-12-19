# omnichannel-crm-suite

> **English Overview:** Multi-tenant omnichannel CRM and subscriptions suite integrating **[Twenty](https://github.com/twentyhq/twenty)** and **[Chatwoot](https://github.com/chatwoot/chatwoot)** via their public APIs (no forks). Features an embedded inbox inside Twenty powered by signed webhooks and periodic reconciliation, automatic per-workspace multi-tenant provisioning via the Platform API, subscriptions/billing/commissions workflows, contract tests against live stacks, and Infrastructure as Code for Railway (`.railway/railway.ts`). Own code is licensed under **MIT**; see [`NOTICE`](NOTICE) for third-party licensing details.

Un CRM con bandeja omnicanal propia: **[Twenty](https://github.com/twentyhq/twenty)** pone la interfaz, los datos comerciales y los workspaces; **[Chatwoot](https://github.com/chatwoot/chatwoot)** pone los canales, las colas y la entrega de mensajes.

El chat vive **dentro** de Twenty, con su sistema de diseño, no en una pestaña aparte. Y ninguno de los dos proyectos se forkea: ambos entran como submódulos pineados a un release, y todo lo nuestro vive alrededor y habla por sus APIs públicas.

> **Estado: construido y funcionando en local.** La bandeja, el espejo, las operaciones y la reconciliación están en pie y verificados contra una instancia real —incluidos mensajes que van y vuelven por Telegram y WhatsApp—. Lo que falta y por qué está en [`docs/pendientes.md`](docs/pendientes.md).
>
> **Segunda app: Subscriptions (2026-09-10).** Plataformas de entretenimiento, listas de precios por niveles y paquetes de prueba, la Person como cliente y su embudo de ventas y de renovaciones, suscripciones que se alargan con cada pago, tareas que dejan los workflows, comisiones por equipo y su pago. Los flujos son workflows de Twenty creados desde un botón (y reinstalables). El agente trabaja desde su Inicio, con formularios y desde la bandeja del chat; el dueño, desde el suyo. Verificada de punta a punta en local; cómo instalarla y probarla en [`docs/runbooks/subscriptions.md`](docs/runbooks/subscriptions.md).

> **Despliegue en Railway, con dominios fijos.** La infraestructura entera vive en [`.railway/railway.ts`](.railway/railway.ts). El orden de arranque, en [`docs/runbooks/railway.md`](docs/runbooks/railway.md), con cómo pararlo y volver a arrancarlo sin que le llegue nada a nadie. Allí corren Twenty 2.41 y Chatwoot 4.18.0, y los workflows de Subscriptions, sin avisos a clientes. **Las apps se subieron por última vez el 2026-09-17 (Subscriptions) y el 2026-09-22 (Chat): lo fusionado después está solo en local.** El túnel que cambiaba de nombre en cada reinicio queda solo para local.

---

## Cómo funciona

```
canales ──▶ Chatwoot ──webhook firmado──▶ logic function ──▶ objetos espejo ──▶ bandeja
   ▲                                       (dentro de Twenty)                     │
   └──────────── respuesta del agente, firmada con su propio token ◀──────────────┘
```

- **Chatwoot** manda en la conversación y en el estado del canal.
- **Twenty** manda en la persona, la empresa y la oportunidad.
- **No hay servicio intermedio.** El puente son *logic functions* que corren dentro de Twenty: reciben el webhook, escriben el espejo y llaman a Chatwoot. Las credenciales viven en el key-value del workspace y el navegador nunca habla directo con Chatwoot. El porqué, en [`ESQUEMA.md §12`](ESQUEMA.md).

Cada **workspace de Twenty** obtiene su propia **cuenta de Chatwoot**, aprovisionada por la Platform API al instalar la app. Una sola instancia que mantener, aislamiento real por cliente.

Y cada **agente** actúa con su propio usuario de Chatwoot, creado la primera vez que hace algo. Sin eso, todo el historial quedaría firmado por un único usuario de servicio.

## Qué hay construido

Rutas relativas a `apps/chat-app/`.

| | Dónde |
|---|---|
| Bandeja del agente: lista, hilo, composer (con respuesta citando y un selector de respuestas rápidas y plantillas junto a «Enviar»; sin atajos de teclado desde el 2026-09-26) | `src/ui/`, `src/front-components/inbox.front-component.tsx` |
| La ficha nativa de la conversación en el panel lateral de la bandeja, con dos pestañas para atender. «Conversación»: los campos —estado, prioridad, agente, etiquetas y «Pospuesto hasta» editables en su sitio y llevados a Chatwoot—. «Cliente»: sus datos ordenados, sus suscripciones y sus pagos (de Subscriptions) y sus conversaciones, con un aviso si no hay cliente. El asistente y las acciones como comandos: en el pie del panel, «Nuevo servicio» (de Subscriptions) junto al corazón y el resto en «⋯» y ⌘K | `src/page-layouts/conversation-record.page-layout.ts`, `src/page-layouts/conversation-record-fields.page-layout-widget.ts`, `src/page-layouts/conversation-customer-*.page-layout-widget.ts`, `src/views/conversation-record-fields.view.ts`, `src/logic-functions/chat-push-conversation-edit.logic-function.ts`, `src/command-menu-items/` |
| Espejo de Chatwoot en objetos de Twenty, por webhook firmado | `src/logic-functions/handlers/chatwoot-webhook/` |
| Operaciones (responder, asignar, etiquetar, resolver; macros, para la IA y los workflows) con token por agente | `src/logic-functions/handlers/chatwoot/` |
| Reconciliación periódica: repone lo que el webhook perdió | `src/logic-functions/handlers/chatwoot/backfill.ts` |
| SLA propio, resumen y sugerencia de etiquetas con la IA de Twenty | `src/logic-functions/chat-sla-sweep.logic-function.ts` y vecinas |
| Alta de canales desde Twenty, sin entrar en Chatwoot | `src/front-components/settings.front-component.tsx` |
| Plantillas de WhatsApp espejadas y acciones de aviso para workflows («Send WhatsApp template», «Send chat message») | `src/logic-functions/handlers/chatwoot/templates.ts`, `outbound.ts` |
| Respuestas rápidas creadas desde Twenty y elegidas en el selector del composer | `src/objects/chat-canned-response.object.ts`, `handlers/chatwoot/canned.ts` |
| Ficheros al cliente: se sueltan en la pestaña «Adjuntos» de la conversación (o se graban como nota de voz) y salen por el canal, cada uno con su estado de entrega y un aviso si no llega | `src/logic-functions/chat-send-attachments.logic-function.ts`, `handlers/chatwoot/attachments.ts`, `src/fields/attachment-delivery-*.field.ts` |

Rutas relativas a `apps/subscriptions-app/`.

| | Dónde |
|---|---|
| Plataformas, servicios, planes y paquetes (dos listas de precios, duración con unidad, pruebas a $0); suscripciones, pagos, empleados, equipos, comisiones y payouts | `src/objects/` |
| La Person como cliente: su etapa del embudo (`customerStatus`), su plataforma y sus totales, en campos propios sobre el objeto estándar. No tiene responsable: el cliente es del equipo de su plataforma (#312). Los campos de Opportunity son el embudo de antes: se conservan hasta que el admin desactiva el objeto | `src/fields/person-*.field.ts`, `src/fields/opportunity-*.field.ts` |
| El Inicio de cada uno: el del agente dice qué hacer hoy y busca clientes; el del dueño enseña los números del mes, paga al equipo, pone en marcha a miembros y plataformas y vigila las automatizaciones | `src/front-components/home.front-component.tsx`, `handlers/home.ts` |
| Los formularios: alta de cliente y de suscripción, cotizar, registrar un pago, seguimiento y perdido; y, para el dueño, pagar al equipo y dar de baja a un miembro, cuyos clientes pasan a otro | `src/front-components/forms/` |
| Fichas por secciones, tablas de relaciones, vistas Customers/Leads, kanban del embudo (Customer funnel), pestaña en Person, dos dashboards en la sección Dashboards y carpeta de navegación | `src/views/`, `src/page-layouts/`, `src/navigation-menu-items/` |
| Aplicar un pago, comisionar, pagar a un equipo, vencer y recordar; mover el embudo y dejar tareas | `src/logic-functions/handlers/`, `handlers/funnel.ts`, `handlers/tasks.ts` |
| Instalador (y reinstalador) de los workflows, los dashboards y los layouts, más semillas de ejemplo, desde los ajustes de la app. Son 15 con Chat y una bandeja o una plantilla, 11 con Chat sin ellas y 7 sin Chat | `src/logic-functions/handlers/automations/`, `src/front-components/settings.front-component.tsx` |
| Catálogo `es-ES`, extraído con el del SDK | `locales/`, `yarn translations:extract` |

## Documentación

| Documento | Qué contiene |
|---|---|
| [`ESQUEMA.md`](ESQUEMA.md) | Esquema de contexto: estructura, servicios en runtime, mapeo de datos, matriz de canales, decisiones tomadas y por qué no hay servicio intermedio |
| [`docs/plan.html`](docs/plan.html) | El plan maestro: arquitectura, multi-tenancy, despliegue, roadmap y riesgos |
| [`docs/pendientes.md`](docs/pendientes.md) | Qué falta, qué lo bloquea y qué desbloquea — el registro vivo |
| [`docs/auditoria-modulo-chat-2026-09-08.md`](docs/auditoria-modulo-chat-2026-09-08.md) | Autoevaluación crítica del módulo Chat: depuración, huecos frente a Chatwoot y distribución de la información |
| [`docs/adr/`](docs/adr/) | Decisiones de arquitectura. ADR-0001 mide qué se puede y qué no dentro del sandbox de front components |
| [`docs/runbooks/`](docs/runbooks/) | Levantar el entorno local, dar de alta canales, instalar y probar la app Subscriptions, actualizar y hacer rollback |
| [`docs/resumen-f5-f11.md`](docs/resumen-f5-f11.md) | Qué resolvió cada fase, en prosa |
| [`docs/layout-y-roles.md`](docs/layout-y-roles.md) | Los tres roles (Agent, Owner, Admin), lo que cierra el servidor, la barra lateral, las fichas, ⌘K y los pasos a mano de cada workspace |
| [`docs/experiencia-del-empleado.md`](docs/experiencia-del-empleado.md) | Qué ve y qué hace hoy cada rol, medido, y en qué se pierde el empleado: la línea base de las mejoras del cliente |
| [`docs/upstream/`](docs/upstream/) | Borradores de issues para Twenty y Chatwoot, con su estado: cuáles están publicados, cuáles no y por qué |
| [`docs/prueba-de-usabilidad.md`](docs/prueba-de-usabilidad.md) | El guion para probar con empleados reales, antes y después |

## Estructura

```
vendor/twenty/        submódulo, pineado a un tag de release · SIN MODIFICAR
vendor/chatwoot/      submódulo, pineado a un tag de release · SIN MODIFICAR (CE)
apps/chat-app/        el módulo Chat, como Twenty App (twenty-sdk)
  src/objects/        los objetos espejo: conversación, mensaje, bandeja, contacto…
  src/indexes/        índices únicos sobre las claves de Chatwoot: el cerrojo del espejo
  src/ui/             la bandeja: lista, hilo, composer, panel, formato y tokens
  src/front-components/  lo que Twenty monta: bandeja, ajustes y comandos ⌘K
  src/logic-functions/   webhook, operaciones, reconciliación, IA y aprovisionamiento
  tests/unit/         pruebas de la lógica pura, con `node --test`
apps/subscriptions-app/  la app Subscriptions, misma estructura; en inglés, con `locales/es-ES.json`
  src/logic-functions/handlers/automations/  el catálogo de workflows y su instalador
infra/                docker-compose, imagen parcheada de Chatwoot y scripts
patches/              parches versionados sobre los upstream, aplicados en build
tests/contract/       sondas contra el stack levantado: lo que damos por cierto del upstream
scripts/              utilidades del repo (vigilancia de releases upstream)
```

Los submódulos se siguen **por tags de release, nunca por rama**. Un workflow semanal detecta releases nuevos y abre un PR moviendo el pin; el pin solo avanza cuando pasan los tests de contrato contra la versión nueva.

## Desarrollo

```bash
cd infra && ./scripts/gen-secrets.sh && docker compose up -d --wait
cd apps/chat-app && yarn install && yarn twenty remote:add --url http://127.0.0.1:3000 --as tcs
yarn twenty -r tcs apply
cd ../subscriptions-app && yarn install && yarn twenty -r tcs apply
```

**Siempre con `-r`.** Sin él, el CLI usa el remote por defecto, y ese puede ser producción (`yarn twenty remote:list` dice cuál es). `tcs` es el nombre que usa el runbook para el local.

El detalle —incluido cómo exponer el stack para que los canales puedan entregar— está en [`docs/runbooks/local.md`](docs/runbooks/local.md).

```bash
yarn lint            # oxlint, corta con cualquier aviso
yarn typecheck       # necesita la app desplegada: el cliente tipado lo genera el servidor
yarn test            # lógica pura, sin red ni stack
```

CI levanta el stack entero, despliega la app en él y prueba contra eso. Es lo que da sentido a la vigilancia de releases: un upstream que rompe una de nuestras suposiciones sale en rojo antes de tocar producción.

**Desde el 2026-09-23 los workflows de GitHub Actions no corren**, ni CI ni la vigilancia semanal. Mientras tanto, antes de fusionar se verifica en local lo mismo que haría CI: `yarn lint`, `yarn test`, `yarn validate:definitions` y `yarn typecheck` en cada app, el typecheck dos veces (con el cliente generado, `yarn twenty -r tcs dev:generate-client`, y con el genérico), y las sondas de contrato (`node tests/contract/run.mjs`) contra el stack local.

## Licencias

Ver [`NOTICE`](NOTICE) para el detalle completo.

- **Nuestro código** (`apps/`, `infra/`, `tests/`, `scripts/`, `docs/`) — MIT, ver [`LICENSE`](LICENSE).
- **Twenty** — AGPL-3.0 con la *Twenty Application Exception*, que cubre explícitamente lo construido sobre su SDK de aplicaciones.
- **Chatwoot** — MIT para la Community Edition. El directorio `enterprise/` del upstream tiene licencia comercial y **no se usa**: la instancia corre con `DISABLE_ENTERPRISE=true`.

## Alcance

**Canales previstos:** WhatsApp (Twilio y Meta Cloud API), Instagram, Facebook, email compartido, Telegram, TikTok, LINE, SMS, widget web. Cuáles están probados de verdad y contra qué, en [`docs/runbooks/canales.md`](docs/runbooks/canales.md).

**Fuera del alcance:** canal de voz (código enterprise de Chatwoot, decisión de producto cerrada) y X/Twitter (depende del acceso de pago a la Account Activity API).
