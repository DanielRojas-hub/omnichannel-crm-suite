# Twenty · Una vista privada se puede pasar a compartida sin el permiso de vistas

> **Nota (no forma parte del issue). No se publica: lo decidió el dueño el 2026-09-26.**
> Queda como documentación del agujero y de lo que hacemos mientras tanto.
>
> Salió al cerrar #234, **medido** el 2026-09-26 en local (Twenty v2.41.0), con el
> Agent de prueba suplantado desde el Admin Panel. Ese rol no tiene VIEWS (sus flags
> eran `AI`, `UPLOAD_FILE`, `DOWNLOAD_FILE` y `PROFILE_INFORMATION`):
>
> 1. `createView` con `visibility: WORKSPACE` → rechazado: «You do not have permission
>    to create workspace-level views».
> 2. `createView` con `visibility: UNLISTED` → creada.
> 3. `updateView(id, { visibility: WORKSPACE })` sobre esa vista → **aceptado**. El
>    admin la vio después en la lista, como compartida.
> 4. Renombrarla a continuación → rechazado: «You do not have permission to modify
>    this view».
>
> La vista de la prueba se mandó a la papelera con `deleteView` desde el admin.
>
> **Lo que hacemos mientras tanto:** nada en código, porque desde una app no se
> arregla. Está escrito en `docs/layout-y-roles.md`. Una vista publicada así la quita
> el admin, que tiene Manage Views.

---

**Title:** A user without the VIEWS permission can turn their own unlisted view into a workspace view through `updateView`

## Describe the bug

Creating a workspace-level view requires the `VIEWS` permission flag: `createView` is guarded by `CreateViewPermissionGuard`, which calls `ViewAccessService.canUserCreateView`. A user without the flag may only create `UNLISTED` views, and the API refuses the rest with "You do not have permission to create workspace-level views".

`updateView` doesn't apply the same rule to the new value. It is guarded by `ViewPermissionGuard`, and `checkViewAccess` looks only at the view **as it is**. A user without `VIEWS` may manipulate their own unlisted views (`view-access.service.ts`, the branch commented "Users without VIEWS permission can only manipulate their own unlisted views"). And `visibility` is an editable property (`flat-view-editable-properties.constant.ts`).

So the owner of an unlisted view can send `visibility: WORKSPACE` and the update goes through. From then on the view is shared with the whole workspace, and its creator can no longer edit it, because it's not unlisted anymore.

## To reproduce (v2.41.0)

1. With a role that has no `VIEWS` permission, call `createView` with `visibility: WORKSPACE`. It is rejected, as expected.
2. Call `createView` with `visibility: UNLISTED`. It is created.
3. Call `updateView(id, { visibility: WORKSPACE })`. **It succeeds.**
4. As any other member, list the object's views: the view shows up as a workspace view.

## Expected behavior

Changing `visibility` to `WORKSPACE` should require the same permission as creating a workspace view. The simplest place is the update path of `ViewAccessService`: when the input sets `visibility: WORKSPACE`, apply the same check `canUserCreateView` does for creation.

## Impact

Low, but it is a permission bypass. A member who is not allowed to publish views can publish one to everybody, for example a view named like an official one. They cannot change existing shared views.
