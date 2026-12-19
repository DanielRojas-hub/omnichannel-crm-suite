# Twenty · El puente del sandbox descarta el contenido de los ficheros

> **Nota para revisar (no forma parte del issue).**
>
> Este es el que más nos afecta: es la razón de que no haya un clip en el
> composer de la bandeja y de que hubiera que rodearlo con un campo FILES y un
> disparador de reenvío. Si Twenty lo acepta, ese rodeo entero sobra.
>
> El argumento fuerte, y hay que mantenerlo en primer plano: **no se pide una
> capacidad nueva**. El transporte ya mueve binario del host al worker —lo
> comprobamos de punta a punta grabando una nota de voz—, así que lo que se pide
> es usar lo que ya está para el caso que hoy se queda fuera.
>
> Va con la plantilla `report-bug.md` de Twenty. Es un bug y no una petición de
> función: la API existe (`uploadFile` acepta un `Blob`) y desde un componente es
> inalcanzable, así que la promesa está rota, no ausente.
>
> Repo: `twentyhq/twenty` · Etiqueta: `type: bug`
>
> **No publicar este issue: ya existe** (visto el 2026-09-17, #145).
> [twentyhq/twenty#23826](https://github.com/twentyhq/twenty/issues/23826), abierto
> el 2026-08-05, describe la misma mitad —el picker abre y el `File` no llega— y
> sigue sin PR; el 2026-09-09 alguien se ofreció a cogerlo. Lo que este borrador
> tiene y ese issue no: el `dataTransfer` (arrastrar y soltar, que hoy no entrega
> ni los nombres), la prueba de que el transporte **ya** mueve binario por el mismo
> puente, y las dos formas de arreglarlo. Eso va como comentario, abajo.

---

**Title:** File inputs in front components lose their content, making `uploadFile` unusable

## Bug Description

A front component cannot upload a file the user picks, because the host→worker
event bridge drops the file's bytes.

`serializeFileList` keeps only four metadata fields and discards everything
else:

```ts
// packages/twenty-front-component-renderer/src/host/events/utils/serializeFileList.ts
serialized.push({
  name: fileRecord.name,
  size: fileRecord.size,
  type: fileRecord.type,
  lastModified: fileRecord.lastModified,
});
```

So inside the worker, `event.target.files[0]` is a plain object with a name and
a size — not a `File`, and not a `Blob`. Since `uploadFile` requires a `Blob`,
there is no way to complete the flow. The component can show a file picker, read
back what the user chose, and then do nothing with it.

There is a second half to this. `serializeEvent` only ever looks at
`target.files`:

```ts
// packages/twenty-front-component-renderer/src/host/events/utils/serializeEvent.ts:178
const files = serializeFileList(targetRecord.files);
```

`dataTransfer` appears nowhere in the package. Drag-and-drop `onDrop` handlers
are forwarded, but the event arrives with no file information at all — not even
the names.

## Expected behavior

A front component should be able to take a file the user selected — by picker or
by drop — and pass it to `uploadFile`.

## Technical inputs

**The transport already carries binary.** This is the part that makes the change
small: the media path pushes recorded audio from the host to the worker as real
`Blob` objects, over the same `@quilted/threads` bridge:

```ts
// packages/twenty-front-component-renderer/src/host/media/utils/createFrontComponentMediaSessionHost.ts:306
mediaRecorder.addEventListener('dataavailable', (event) => {
  pushEvents([{ type: 'recorder-data', recorderId, data: event.data }]);
});
```

The worker receives that as a `Blob` and can hand it straight to `uploadFile`.
We rely on this today: our app records a voice note in a front component and
uploads it successfully. A `File` is a `Blob`, so the same channel that already
works for recorded audio would work for a picked file. Structured clone handles
both.

Two suggestions, either of which would unblock the picker case:

1. Include the file contents alongside the existing metadata, behind a size cap
   (a conservative default plus a host-side limit seems reasonable — the point
   is to avoid an unbounded copy, not to keep the payload small).
2. If sending bytes with the event is unwelcome, expose a host-side handle
   instead: keep the picked `File` on the host, hand the worker an opaque id,
   and let `uploadFile` accept that id. This avoids copying entirely.

Separately, and independent of which of those is chosen: serializing
`dataTransfer.files` in `serializeEvent` would fix drag-and-drop, which today
delivers nothing.

**Why the workaround is unsatisfying.** The way around this is to push file
selection out of the component and into Twenty's native record UI: add a `FILES`
field to the object, have the agent drop the file there, and have a logic
function pick it up and forward it. That works, but it turns a one-click action
inside the component into a detour through a side panel, and it needs an extra
field and a database-event trigger per use case.


---

## Comentario preparado para #23826 — sin publicar

Pendiente del visto bueno del dueño del repo. Va en inglés, como el issue.

```markdown
Same wall here, from a different angle — and two details that might make this cheaper to fix than it looks.

**The transport already carries binary.** The media path pushes recorded audio from the host to the worker as real `Blob` objects, over the same `@quilted/threads` bridge:

```ts
// packages/twenty-front-component-renderer/src/host/media/utils/createFrontComponentMediaSessionHost.ts:306
mediaRecorder.addEventListener('dataavailable', (event) => {
  pushEvents([{ type: 'recorder-data', recorderId, data: event.data }]);
});
```

We rely on that today: a front component of ours records a voice note and uploads it with `uploadFile`, end to end. A `File` is a `Blob`, and structured clone handles both, so the picker case is not asking for a new capability — it is asking for the channel that already works to carry the file the user picked.

**The drop path is missing too.** `serializeEvent` only ever reads `target.files`:

```ts
// packages/twenty-front-component-renderer/src/host/events/utils/serializeEvent.ts:178
const files = serializeFileList(targetRecord.files);
```

`dataTransfer` appears nowhere in the package, so `onDrop` handlers arrive with no file information at all — not even names. Whatever shape the fix takes for the picker, `dataTransfer.files` would need the same treatment.

**Two shapes that would unblock it**, either one:

1. Include the bytes next to the existing metadata in `serializeFileList`, behind a size cap (the point is avoiding an unbounded copy, not keeping the payload small).
2. Keep the picked `File` on the host and hand the worker an opaque id, with `uploadFile` accepting that id. No copy at all.
```

> **Sin ofrecimientos.** El borrador terminaba ofreciendo probar un parche contra
> una instancia autoalojada. El dueño del repo no quiere comprometerse a eso
> (2026-09-17), así que la frase se quitó: el comentario aporta los datos y ahí
> se acaba.
