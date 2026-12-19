# Twenty · Cualquier miembro puede cambiar el menú de comandos de todos

> **Nota para revisar (no forma parte del informe).**
>
> Salió al diseñar los permisos por rol ([`docs/layout-y-roles.md`](../layout-y-roles.md)).
> Las cuatro mutaciones de `commandMenuItem` llevan `NoPermissionGuard`, que
> siempre deja pasar: basta con estar autenticado en el workspace para crear,
> cambiar, desactivar o restablecer cualquier comando de ⌘K para todos los
> miembros, incluidos los estándar y los que instalan las apps. Los datos no
> quedan expuestos, porque un comando corre con los permisos de quien lo pulsa.
> Lo que no se protege es la integridad del menú compartido, que es justo lo
> que las demás piezas del layout sí guardan: fichas y widgets con `LAYOUTS`,
> vistas compartidas con su propia comprobación.
>
> **Canal.** La política de Twenty (`.github/SECURITY.md`) pide que lo que
> pueda ser una vulnerabilidad vaya a `security@twenty.com`, en privado, y «si
> hay dudas, siempre por ese proceso». Por eso va como correo y no como issue
> público.
>
> **Sin probar en vivo.** Todo sale de leer el código de v2.39.1: no
> ejecutamos la mutación con un miembro sin permisos. Si hace falta la prueba,
> se hace sobre un comando de prueba y se deshace con `resetCommandMenuItem`.
>
> **Lo mismo con las secciones de las fichas.** Al preparar la fase de fichas
> salió que las mutaciones de `viewFieldGroup` (crear, actualizar, borrar,
> destruir y `upsertFieldsWidget`) también llevan `NoPermissionGuard`, mientras
> que las de `viewField` sí comprueban permisos. Va en el mismo informe.
>
> A nosotros no nos cambia nada: las condiciones de ⌘K son cosméticas y los
> cerrojos de verdad están en las rutas de las apps. Y el instalador de
> Subscriptions usa justo `updateViewFieldGroup` para ocultar grupos de la
> ficha de Person: si Twenty lo cierra con `LAYOUTS`, lo seguirá pudiendo
> hacer porque lo pulsa un admin.
>
> Destino: `security@twenty.com` · Tipo: permisos

---

**Subject:** Command menu items can be created, changed and deactivated by any workspace member (NoPermissionGuard)

## Summary

Every mutation of `CommandMenuItemResolver` is guarded by `NoPermissionGuard`, so any authenticated member of a workspace, whatever their role, can create, update, deactivate ("delete") or reset any command menu item for the whole workspace — including the standard ones and those installed by applications. The other shared layout metadata is guarded by a permission: page layouts and widgets by `SettingsPermissionGuard(PermissionFlagType.LAYOUTS)`, views by a check in the resolver.

## Where (v2.39.1)

- `packages/twenty-server/src/engine/metadata-modules/command-menu-item/command-menu-item.resolver.ts`: `createCommandMenuItem`, `updateCommandMenuItem`, `resetCommandMenuItem` and `deleteCommandMenuItem` all carry `@UseGuards(NoPermissionGuard)`; the class itself only has `WorkspaceAuthGuard`.
- `packages/twenty-server/src/engine/guards/no-permission.guard.ts`: `canActivate` always returns `true`.
- `command-menu-item.service.ts`: `update` stores the change as an override of the owning application's item, `delete` deactivates an item owned by another application (`isActive: false`), and `reset` clears overrides and reactivates it. The whole lifecycle is reachable without a permission check.
- For comparison, `page-layout.resolver.ts` (`createPageLayout`, `updatePageLayout`, `destroyPageLayout`) and `page-layout-widget.resolver.ts` (`createPageLayoutWidget`, `updatePageLayoutWidget`) use `SettingsPermissionGuard(PermissionFlagType.LAYOUTS)`, and `view-field.resolver.ts` guards its mutations with `ViewChildEntityPermissionGuard` / `CreateViewChildEntityPermissionGuard`.
- The same gap exists for record-page field sections: in `view-field-group/resolvers/view-field-group.resolver.ts`, `createViewFieldGroup`, `createManyViewFieldGroups`, `updateViewFieldGroup` (which can set `isVisible`), `deleteViewFieldGroup`, `destroyViewFieldGroup` and `upsertFieldsWidget` all use `NoPermissionGuard`. Any member can rename, hide, reorder or remove the field sections of any record page for everyone.

## Impact

- A member with no settings or layout permission can hide, rename, re-pin or re-scope any command (standard or app-provided) for every member, and create new commands pointing at any existing front component or workflow version, with any availability expression.
- Data access is not widened: a command still runs with the permissions of the member who clicks it.
- Restoring (`resetCommandMenuItem`) is equally unguarded, so a member can also undo an admin's customisation.

## Reproduction (derived from the code; not run)

1. Sign in as a workspace member whose role has no settings permissions.
2. On `/metadata`, call `deleteCommandMenuItem(id: "<id of a standard command menu item>")`.
3. Expected from the code: the call succeeds and the command disappears from the command menu for every member; `resetCommandMenuItem` brings it back.

## Suggested fix

Guard the four mutations like the rest of the layout metadata, for example with `SettingsPermissionGuard(PermissionFlagType.LAYOUTS)`, and keep the queries (`commandMenuItems`, `commandMenuItem`) open to every member. The same applies to the `viewFieldGroup` mutations.
