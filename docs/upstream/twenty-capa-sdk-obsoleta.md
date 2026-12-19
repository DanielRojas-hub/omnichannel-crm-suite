# Twenty: la capa del cliente de una app queda vieja en el servidor o en el worker

## Nota (español)

Encontrado el 2026-09-23 al desplegar en local el PR4 de las mejoras del cliente (neto del
negocio). Tras un `apply` que añadió campos (`payment.commissionAmount`, `businessAmount`),
las funciones por evento (worker) los leían bien, y una ruta HTTP (servidor) fallaba con
`type \`Payment\` does not have a field \`commissionAmount\``: el error de genql al construir
una consulta con un campo que su mapa de tipos no conoce.

**Qué pasa, comprobado en el código de v2.41.0 y en los contenedores:**

- El driver `LOCAL` guarda el cliente generado de cada app en
  `/tmp/logic-function-executor-tmpdir/sdk/<workspace>-<app>/`, con un centinela
  `.twenty-layer-ready`. Lo decide `ensureSdkLayer`
  (`local-layer-manager.service.ts:74-133`).
- Se regenera solo si falta el centinela **o** si `application.isSdkLayerStale` es `true`.
- Ese flag es **uno por app, en la base de datos**, pero la capa es **una por contenedor**.
- Tras el `apply`, el primero que ejecuta una función —aquí el worker, a las 22:32—
  regenera su capa y llama a `markSdkLayerFresh`, que pone el flag a `false` para todos.
- El otro contenedor —el servidor, con su capa de las 21:40— ve el centinela y el flag en
  `false`, y **se queda con el cliente viejo para siempre**. Medido: el `index.mjs` del
  servidor tenía 0 apariciones del campo nuevo y el del worker, 7.

**Por qué el botón del PR2 funcionó con la misma capa vieja:** genql solo valida lo que se
**selecciona**, no los filtros ni los datos de una mutación. Filtrar o escribir un campo
nuevo pasa; pedirlo en la selección, no.

**Rodeo mientras no lo arreglen:** tras un `apply` que cambie el esquema, borrar la capa
de la app en **los dos** contenedores. Es una caché que se regenera sola en la siguiente
ejecución:

```bash
docker exec twenty-chatwoot-suite-twenty-server-1 rm -rf /tmp/logic-function-executor-tmpdir/sdk
docker exec twenty-chatwoot-suite-twenty-worker-1 rm -rf /tmp/logic-function-executor-tmpdir/sdk
```

`docker compose restart` no basta, porque conserva el sistema de ficheros del contenedor. En
Railway, un redespliegue crea contenedores nuevos, con `/tmp` vacío (**inferencia**: no
comprobado).

---

## Issue (English, ready to paste)

**Title:** LOCAL logic-function driver: the SDK client layer stays stale in one container after an app schema change

**Version:** v2.41.0, self-hosted, `twenty-server` and `twenty-worker` as separate containers, `LOGIC_FUNCTION_TYPE=LOCAL`.

**What happens**

After `twenty apply` adds fields to an app's object, logic functions running in the worker
see the new fields, while an HTTP-route logic function running in the server fails with:

```
type `Payment` does not have a field `commissionAmount`
```

(genql's own error: the generated client's type map does not know the field.)

**Why**

`LocalLayerManagerService.ensureSdkLayer` keeps the generated client per workspace and app
under `/tmp/logic-function-executor-tmpdir/sdk/<workspaceId>-<appId>`, guarded by the
`.twenty-layer-ready` sentinel. It rebuilds only when the sentinel is missing or
`application.isSdkLayerStale` is true.

That flag is stored once per application in the database, but the layer lives on each
container's filesystem. The first container that runs a function after the schema change
rebuilds its own layer and calls `SdkClientArchiveService.markSdkLayerFresh`, which sets
`isSdkLayerStale = false` globally. Every other container then finds its sentinel plus a
fresh flag, and keeps its old layer indefinitely.

Observed: the server's `twenty-client-sdk/dist/core/generated/index.mjs` for the app was
from before the apply (0 occurrences of the new field), the worker's from after (7).

**Why it is easy to miss:** genql validates selections only. Filtering by a new field or
writing it in a mutation works with the stale layer; selecting it fails.

**Suggested fix:** key the layer by a version (for example the client archive checksum or
a generation counter stored with the application) instead of a global boolean, so each
container can tell on its own that its copy is outdated; or keep the flag per container
(`hostname`).

**Workaround:** delete `/tmp/logic-function-executor-tmpdir/sdk` in every container after an
apply that changes the schema.
