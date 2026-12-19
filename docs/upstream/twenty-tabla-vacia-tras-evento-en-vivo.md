# Twenty: una tabla de relación de la ficha sale vacía después de un cambio en vivo

## Nota (español)

Encontrado el 2026-09-24. En la pestaña «Customer» de la ficha de Person, la tabla
«Subscriptions» salía **solo con el título**. Es un widget FIELD en modo TABLE sobre
`person.subscriptions`, con su vista TABLE_WIDGET. En otras cargas, la misma tabla salía
con las 7 filas de la persona de prueba.

**No era la configuración de la app.** El widget, la vista, el filtro y la relación están
bien guardados, y son iguales a los de la plataforma, que funcionan. Además, un cambio
hecho por la API de metadatos, sin la app, lo reproduce igual.

**Qué pasa, comprobado en el código de v2.41.0 y en local:**

- **El evento en vivo.** Cuando un widget cambia en el servidor (un `apply` de la app, o
  `updatePageLayoutWidget` por la API de metadatos), Twenty avisa por SSE a las pestañas
  abiertas.
  - `MetadataStoreSSEEffect` mete en el store el registro del evento **tal cual**:
    `addToDraft` sustituye el elemento entero.
  - El store se guarda en IndexedDB.
- **El registro, sin `__typename`.** Es la entidad plana del servidor (`properties.after`
  en `metadata-event-publisher.ts`), y su `configuration` no lo trae. Las respuestas
  GraphQL sí: medido en la del propio `updatePageLayoutWidget` y en `getPageLayouts`.
- **Los dos componentes miran cosas distintas.**
  - `FieldWidget` elige el modo tabla por `configurationType` y `viewId`
    (`assertFieldWidgetOrThrow`, `getFieldWidgetEffectiveDisplayMode`).
  - `FieldWidgetRelationTable` lee el `viewId` solo a través de `isFieldWidget()`, que
    exige `configuration.__typename === 'FieldConfiguration'`.
  - Sin `__typename`, `viewId` queda `undefined` y el componente devuelve `null`.
  - Medido en el árbol de React: `useViewById` recibe `""`, y no sale ninguna consulta de
    suscripciones.
- **La ficha se arma una vez por página.** `PageLayoutInitializationQueryEffect` la
  construye con lo que haya en el store en ese momento.

**Cuándo se ve, medido en local** con tres clases de cambio:

- un `apply` que borra un widget de la pestaña;
- un `apply` que solo cambia el orden;
- un `updatePageLayoutWidget` por la API.

| Situación | La tabla |
|---|---|
| Twenty abierto durante el cambio, con la ficha ya pintada | Bien: se armó antes del evento |
| Misma pestaña, ir a otra página y volver, sin recargar | **Vacía** |
| Primera recarga completa | **Vacía**. Pinta la copia guardada en IndexedDB, hasta con el título viejo; durante esa carga Twenty guarda la buena, pedida por GraphQL |
| Segunda recarga | Bien |
| Twenty cerrado durante el cambio; primera carga | Bien |

- **Hay que tener Twenty abierto durante el cambio.** Por eso no salía siempre, y por eso
  un segundo `apply` «lo arreglaba» o «lo rompía» según qué pestaña hubiera abierta.
- **Solo cae el widget que el cambio tocó.** Un cambio de posición cuenta. Los widgets
  que el `apply` no cambió conservan su copia con `__typename`: medido en las notas de la
  misma pestaña.
- **Puede caer cualquier tabla de relación.** Las dos apps tienen 19 widgets FIELD en modo
  TABLE, como Subscriptions en la persona, Payments en la suscripción o Conversations en
  la empresa. Según el código es el mismo camino en una ficha estándar que en una de la app
  (**inferencia**: medido solo en la de la persona).
- **Lo que siguió bien aunque cambió:** «Totals» (FIELDS), que no pasa por ese guardia.
- **Pueden fallar igual y no están medidos:** los gráficos y los widgets de componente,
  que miran `__typename` con `isWidgetConfigurationOfType`.

**Rodeo:**

- Aplicar los cambios de widgets de ficha **con nadie conectado a Twenty**. Si no se
  puede, pedir que recarguen **dos veces**.
- Está en `runbooks/railway.md` (Desplegar y Después) y en `runbooks/subscriptions.md`.
- No se parchea: el arreglo es una línea en `isFieldWidget`, pero el front se sirve
  precompilado (ver el README de esta carpeta).

**Una trampa de la prueba por la API:** un `updatePageLayoutWidget` sobre un widget de la
app no cambia el widget.

- Twenty guarda el cambio como **override** del workspace (columna `overrides`), y
  `plan` sigue diciendo «No changes».
- Se deshace escribiendo otra vez el valor de la app: el override se vacía solo
  (`dispatch-update-to-authored-override.util.ts`).
- `resetPageLayoutWidgetToDefault` solo acepta widgets FIELDS.

**Buscado en `twentyhq/twenty` el 2026-09-24:** no hay issue ni PR igual. Se buscó
`isFieldWidget`, `MetadataStoreSSEEffect`, «relation table widget empty», «widget empty
until refresh» y «__typename SSE». En `main`, `isFieldWidget.ts` y
`MetadataStoreSSEEffect.tsx` siguen como en v2.41.0.

---

## Issue (English, ready to paste)

**Title:** Relation table widget renders empty after a live metadata update (SSE records lack `configuration.__typename`)

**Version:** v2.41.0, self-hosted. The code involved is unchanged on `main`.

**What happens**

A record page has a FIELD widget in TABLE display mode: a one-to-many relation shown
through its TABLE_WIDGET view. Keep a tab open while that widget changes on the server, for
example:

```graphql
mutation {
  updatePageLayoutWidget(id: "<widget id>", input: { title: "Renamed" }) { id }
}
```

Deploying an app that changes the widget (its position, say) does the same.

Then, in the tab that was open:

1. Go to another page and back to a record of that object: the widget shows its title and
   nothing else. No request for the related records is made.
2. Reload the page: still empty.
3. Reload again: the table renders.

With no tab open during the update, the next load renders the table.

**Why**

- `MetadataStoreSSEEffect` stores `properties.after` from the metadata event as-is
  (`addToDraft` replaces the item). That record is the server's flat entity, and its
  `configuration` has no `__typename`. The GraphQL responses do have it: `getPageLayouts`,
  and the mutation's own response.
- `isFieldWidget()` (`page-layout/widgets/field/utils/isFieldWidget.ts`) requires
  `widget.configuration.__typename === 'FieldConfiguration'`.
- `FieldWidget` chooses TABLE from `configurationType` and `viewId`
  (`assertFieldWidgetOrThrow`, `getFieldWidgetEffectiveDisplayMode`) and renders
  `FieldWidgetRelationTable`. That component reads `viewId` only through `isFieldWidget`,
  gets `undefined` and returns `null`.
- The store is persisted to IndexedDB, and `PageLayoutInitializationQueryEffect` builds the
  layout once per location from it. So the incomplete record also wins the first full
  reload. That load stores the layouts fetched again through GraphQL, which is why the
  second reload works.

**Expected**

The widget renders the same whether its record came from GraphQL or from a live event.

**Possible fixes**

- In `isFieldWidget`, check `configuration.configurationType === WidgetConfigurationType.FIELD`,
  as `assertFieldWidgetOrThrow` already does.
- Or give live-event records the same shape as the GraphQL ones before they reach the store
  (add the `__typename`s, or refetch the entity). This would also cover the other guards
  that compare `configuration.__typename` (`isWidgetConfigurationOfType`: charts,
  front-component widgets). We only measured the relation table.

**Impact**

Everyone who has Twenty open when a relation-table widget changes, for example during an
app deploy, sees that table empty on every record they open. It stays empty until they
reload twice. Nothing points to the cause, and it looks like missing data.
