# Twenty · El manifiesto de navegación no admite contador

> **Nota para revisar (no forma parte del issue).**
>
> El más flojo de los tres, y conviene saberlo antes de publicarlo: pide **API
> nueva**, no arregla nada roto. Un issue así se acepta por lo bien que encaje
> con lo que el proyecto ya quiere hacer, no por la fuerza del argumento.
>
> Lo que juega a favor es que las dos piezas ya existen y solo falta el cable:
> el componente de navegación ya sabe pintar un contador, y el servidor ya sabe
> calcularlo. La propuesta es unirlos, no construir nada.
>
> Va con la plantilla `add-new-feature---behavior.md`.
>
> Nota nuestra: esto sigue bloqueado por una decisión de producto que es
> nuestra, no de Twenty —quién es el destinatario de un aviso cuando la
> conversación no está asignada—. Aunque Twenty lo acepte, no podemos usarlo
> hasta resolver eso.
>
> Repo: `twentyhq/twenty` · Tipo: feature

---

**Title:** Let an application's navigation item show a count badge

## Scope & Context

Applications can add items to the navigation menu through
`NavigationMenuItemManifest`. An app whose whole point is an inbox — unread
conversations, pending items, anything with a queue — has no way to surface
"there are 3 waiting" on its menu entry. The user has to open the app to find
out whether it needs attention, which defeats the purpose of the menu entry.

## Current behavior

`NavigationMenuItemManifest` has no field for a count or badge:

```ts
// packages/twenty-shared/src/application/navigationMenuItemManifestType.ts
export type NavigationMenuItemManifest = SyncableEntityOptions & {
  type: NavigationMenuItemType;
  name?: string;
  icon?: string;
  color?: string;
  position: number;
  viewUniversalIdentifier?: string;
  link?: string;
  folderUniversalIdentifier?: string;
  targetObjectUniversalIdentifier?: string;
  pageLayoutUniversalIdentifier?: string;
};
```

## Expected behavior

An application can declare a badge in its manifest, resolved against a
connection aggregate, and the navigation item renders it.

## Technical inputs

Both halves already exist; what is missing is the connection between them.

**The front end already knows how to render it.** `NavigationDrawerItem`
accepts `secondaryLabel` and `rightOptions` and renders both:

```tsx
// packages/twenty-front/src/modules/ui/navigation/navigation-drawer/components/NavigationDrawerItem.tsx
secondaryLabel?: string;   // line 46, rendered at line 397
rightOptions?: ReactNode;  // line 56, rendered at line 433
```

**The server already knows how to compute it.** Connection aggregates are the
same mechanism that backs `AGGREGATE_CHART` widgets. Our own app polls
`totalCount` and `sumUnreadCount` on a connection today, as a cheap change
cursor — one small query, no extra endpoint.

A shape roughly like this would be enough:

```ts
badge?: {
  targetObjectUniversalIdentifier: string;
  aggregate: 'COUNT' | 'SUM';
  fieldUniversalIdentifier?: string;  // required for SUM
  filter?: RecordGqlOperationFilter;
};
```

Resolved on the client the same way the rest of the navigation data is, and
rendered through `secondaryLabel` (or `rightOptions` for a pill).

Three design questions worth deciding rather than leaving implicit — we do not
have a strong opinion on any of them:

- **Refresh.** Polling on an interval is the obvious first cut. Whether it
  should ride an existing subscription instead is a bigger call.
- **Zero.** Hide the badge at zero, or render it? Hiding is usually right for an
  unread count and wrong for a total.
- **Cost.** One aggregate query per app with a badge, on whatever cadence is
  chosen. Worth capping the number of badged items.
