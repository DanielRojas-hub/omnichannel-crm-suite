# Parches sobre los upstream

Vacío es el estado deseable. Cada fichero aquí es una desviación de la imagen
oficial, y por tanto algo que hay que quitar en cuanto el upstream lo arregle.

Se aplican **en build**, con un `Dockerfile` versionado, y no a mano dentro de un
contenedor: un parche que solo vive en un contenedor vivo desaparece al
recrearlo, sin avisar, y lo que se rompe se rompe en silencio.

Regla: **todo parche de aquí tiene su issue redactado en `docs/upstream/`.** Si
no lo tiene, es un fork disfrazado. Redactado, no publicado: desde el
2026-09-26 no se publica nada aguas arriba (decisión del dueño).

| Parche | Upstream | Por qué | Se quita cuando |
|---|---|---|---|
| `0001-chatwoot-normalizar-opus-en-todos-los-canales.patch` | chatwoot/chatwoot v4.18.0 | Sin él, una nota de voz por WhatsApp/Twilio falla con `63019 Media failed to download`: ActiveStorage reetiqueta el Ogg como `audio/opus` y Chatwoot solo normaliza en la ruta de WhatsApp Cloud. Ver [docs/upstream/chatwoot-content-type-opus.md](../docs/upstream/chatwoot-content-type-opus.md) | Chatwoot lo arregle por su cuenta en una versión nueva |

## Al subir de versión un upstream

`patch` falla ruidosamente si el contexto ya no coincide, así que el build se
cae en vez de seguir con un parche a medias. Cuando pase:

1. Mirar si el upstream ya lo arregló. Si sí, **borrar el parche** y su fila.
2. Si no, rehacerlo sobre la versión nueva y actualizar también el `.patch` de
   `docs/upstream/`, que es el que lo documenta.
