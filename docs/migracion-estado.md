# `chatConversation.status`: de TEXT a SELECT

**Hecho el 2026-09-16 (#72).** `status` es un SELECT con `OPEN`, `PENDING`,
`SNOOZED` y `RESOLVED`, se filtra con `IS`, se puede agrupar en un kanban y se
edita en la ficha: `chat-push-conversation-edit` lleva el cambio a Chatwoot y
lo revierte si Chatwoot no lo acepta.

Este documento explica cómo se hizo, porque **el cambio no es editar el `type`
en el objeto**, y porque el despliegue en Railway tiene una particularidad.

## Por qué no se podía cambiar en sitio

Twenty solo aplica un subconjunto de propiedades cuando sincroniza un campo que
ya existe. La lista está en
`vendor/twenty/packages/twenty-server/src/engine/metadata-modules/flat-field-metadata/constants/flat-field-metadata-editable-properties.constant.ts`:

```
custom:   defaultValue, description, icon, isActive, isLabelSyncedWithName,
          isUnique, label, name, options, settings
```

**`type` no está.** Y no falla ruidosamente: si alguien edita `type` y aplica,
**el `apply` sale en verde y el campo se queda como estaba**.

## Cómo se hizo: borrar el de texto y crear el SELECT, en un solo apply

El campo de texto (`2a2ddc45-…`) salió del manifiesto y el SELECT
(`CONV_STATUS_SELECT_FIELD`) entró con otro identificador y el mismo nombre,
`status`. **Cabe en un solo apply** porque Twenty valida y ejecuta primero los
borrados, después las altas y al final los cambios
(`workspace-entity-migration-builder.service.ts`,
`compute-ordered-migration-actions.util.ts`): cuando se valida el SELECT, el
nombre ya está libre. Comprobado con `plan` y aplicado en `tcs`.

**Se perdió el estado que guardaba el campo viejo, a propósito:** no había datos
que conservar, ni en local ni en Railway (decisión del dueño, 2026-09-16). El
espejo lo vuelve a escribir desde Chatwoot: el webhook en el siguiente evento y
`chat-reconcile` en su pasada de cada quince minutos, o al instante con
`POST /s/chat/reconcile`. Las conversaciones que ya no existen en Chatwoot
(`isLive = false`) se quedan sin estado.

### El camino largo, por si algún día hay que conservar datos

Renombrar el campo viejo (`name` sí es editable, y Twenty hace `renameColumn`,
así que los datos se quedan) y crear el SELECT en **otro** apply. En el mismo no
se puede: las altas se validan antes que los cambios, y el SELECT choca con el
nombre que todavía tiene el viejo:

```
NOT_AVAILABLE: Name "status" is not available as it is already used by another field
```

Medido con `plan` sobre `tcs`. Ese camino se probó hasta el primer apply y se
dejó al saber que no hacía falta conservar nada.

## Lo que hay que saber al tocarlo

- **Los valores de un SELECT van en MAYÚSCULAS.** Twenty lo exige
  (`isSnakeCaseString` en `validate-enum-flat-field-metadata.util.ts`) y Chatwoot
  habla en minúsculas. Se traduce en la frontera con
  `src/shared/conversation-status.ts` (`mirrorStatusOf`, `chatwootStatusOf`), no
  a mano. Las operaciones aceptan las dos formas.
- **Los campos y filtros de vista del estado tienen identificadores nuevos**
  (`STATUS_VIEW_ITEM_IDS`). Los viejos se borraron en cascada con el campo
  (`onDelete: CASCADE` en `viewField` y `viewFilter`), así que no se podían
  reapuntar: el borrado del campo se ejecuta antes que los cambios de vista. Los
  gráficos del tablero sí se reapuntaron, porque el campo va dentro de su
  `configuration`.
- **Las vistas que alguien hubiera creado a mano con un filtro de estado** se
  quedaron sin ese filtro, por la misma cascada.

## Desplegarlo en Railway

Un solo `yarn twenty apply`, **con borrado**: el plan muestra el campo de texto
`status` como *destroyed*, y hay que confirmarlo (o pasar `-f`). Con
`--no-delete` el campo viejo se quedaría, el SELECT chocaría con su nombre y el
apply fallaría en la validación sin tocar nada (es lo que dice el código; no se
midió con esa bandera). Después, `POST /s/chat/reconcile` para no esperar al
cron. Está en `docs/runbooks/railway.md` §9.

**Hecho el 2026-09-16.**

1. **Apply.** A las 22:29 UTC, con `-f`. Borró el campo de texto, sus cuatro columnas
   de vista y el filtro «contiene open». En la base, `status` quedó como
   `_chatConversation_status_enum`, vacío.
2. **Relleno.** No se llamó al reconcile: se esperó al cron de las 22:45, que dejó tres
   conversaciones en `OPEN` y una en `RESOLVED`, igual que Chatwoot.
3. **Lo que costó esperar.** El barrido de SLA de las 22:40 pasó antes que el cron y
   evaluó la resuelta cuando aún no tenía estado: la dejó con el semáforo en «SLA
   vencido» y con su aviso (#132). Por eso el runbook recomienda llamar al reconcile
   antes de encender el worker. Desde el arreglo de #132, el barrido siguiente apaga ese
   semáforo, pero el aviso queda.
