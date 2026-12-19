# Informes para los upstream

Borradores de lo que habría que reportar a Twenty y a Chatwoot, en el formato de
cada repo. **No se publican: lo decidió el dueño el 2026-09-26.** Se quedan como
la documentación de cada fallo de upstream y de cómo lo rodeamos aquí: qué
pasa, dónde está en su código y qué hacemos nosotros.

Cada fichero lleva una nota en español con el contexto y, debajo, el cuerpo del
issue en inglés.

| Fichero | Repo | Tipo | Estado |
|---|---|---|---|
| [twenty-contenido-de-ficheros.md](twenty-contenido-de-ficheros.md) | twentyhq/twenty | Bug | **No se publica: ya existe** [#23826](https://github.com/twentyhq/twenty/issues/23826). Hay un comentario preparado, que tampoco se publica |
| [twenty-contador-en-navegacion.md](twenty-contador-en-navegacion.md) | twentyhq/twenty | Feature | No se publica (decisión del dueño, 2026-09-26) |
| [chatwoot-content-type-opus.md](chatwoot-content-type-opus.md) | chatwoot/chatwoot | Bug + parche | No se publica (decisión del dueño, 2026-09-26). El parche sigue aplicado en `patches/` |
| [twenty-comandos-sin-permisos.md](twenty-comandos-sin-permisos.md) | twentyhq/twenty, por `security@twenty.com` | Permisos | No se envía (decisión del dueño, 2026-09-26). **Arreglado en v2.43.0**: las mutaciones de comandos piden LAYOUTS ([#26523](https://github.com/twentyhq/twenty/pull/26523)) y las de secciones pasan por la guarda de vistas ([#26490](https://github.com/twentyhq/twenty/pull/26490)). Ver `twenty-2.43-oportunidades.md` §3.4 |
| [chatwoot-health-whatsapp-twilio.md](chatwoot-health-whatsapp-twilio.md) | chatwoot/chatwoot | Bug | No se publica (decisión del dueño, 2026-09-26). Buscado el 2026-09-25, sin duplicado, y `develop` sigue con la misma puerta (último cambio, #15011). Su issue aquí, #173, se cerró como no planeado |
| [twenty-capa-sdk-obsoleta.md](twenty-capa-sdk-obsoleta.md) | twentyhq/twenty | Bug | No se publica (decisión del dueño, 2026-09-26). Rodeo en `runbooks/railway.md` y `runbooks/subscriptions.md` |
| [twenty-compuesto-null-ignorado.md](twenty-compuesto-null-ignorado.md) | twentyhq/twenty | Bug | No se publica (decisión del dueño, 2026-09-26). Buscado el 2026-09-23, sin duplicado. Rodeo en `handlers/money.ts` (`moneyWrite`) |
| [twenty-tabla-vacia-tras-evento-en-vivo.md](twenty-tabla-vacia-tras-evento-en-vivo.md) | twentyhq/twenty | Bug | No se publica (decisión del dueño, 2026-09-26). Buscado el 2026-09-24, sin duplicado. Rodeo en `runbooks/railway.md` y `runbooks/subscriptions.md` |
| [twenty-vista-privada-a-compartida.md](twenty-vista-privada-a-compartida.md) | twentyhq/twenty | Permisos | No se publica (decisión del dueño, 2026-09-26). Medido el 2026-09-26 con el Agent de prueba; escrito en `layout-y-roles.md` |
| — (SELECT «IS» por subcadena, #196) | twentyhq/twenty | Bug | **No se publica: ya existe** [#25827](https://github.com/twentyhq/twenty/issues/25827). Arreglado en v2.42.6 (PR #25828), a la que se subió en local el 2026-09-26. Guarda en `catalog.test.ts`: ningún filtro del catálogo compara una opción que sea parte de otra |
| [twenty-tooltips-base-ui-en-el-sandbox.md](twenty-tooltips-base-ui-en-el-sandbox.md) | twentyhq/twenty | Bug | No se publica (decisión del dueño, 2026-09-26). Salió al subir a 2.42.6 en local. Rodeo en las dos apps; lo vigila `sin-tooltips-de-base-ui.test.ts` |

El cuarto no habría ido como issue: la política de seguridad de Twenty pide que
lo que pueda ser una vulnerabilidad se mande en privado, por correo.

El quinto salió de subir a Chatwoot 4.18.0 y va **sin parche**: el arreglo toca
una rama de la API de Twilio que no hemos escrito ni probado, y mandar un parche
a medias vale menos que decir con precisión qué falta. Está reproducido dos
veces sobre `v4.18.0` —local y producción— y el `400` llega sin tocar Twilio,
así que cualquiera puede repetirlo sin credenciales.

El tercero lleva parche, y está **probado en vivo** contra un inbox real de
WhatsApp por Twilio: antes fallaba, después se entrega. Habría ido como PR, no
solo como issue.

Y ese mismo parche está **aplicado en nuestra instancia**, porque sin él la
función no existe: vive versionado en [patches/](../../patches/) y se aplica al
construir la imagen de Chatwoot. Se quita el día que Chatwoot lo arregle por su
cuenta en una versión nueva.

Si algún día se decide publicar alguno, primero hay que **buscar si ya existe**:
el del contenido de los ficheros llevaba semanas abierto en `twentyhq/twenty` y
no lo habíamos visto (#145). Un issue duplicado se cierra y el argumento se
pierde; un comentario en el que ya está, no. Y después, anotar aquí el enlace:
un borrador que ya se publicó y no lo dice acaba publicándose dos veces.

## Por qué los dos de Twenty no se parchean y el de Chatwoot sí

La pregunta vuelve sola, así que va contestada una vez.

**El del contenido de ficheros no se puede parchear en sitio.** El front no viene
como fuente: son 1007 chunks minificados, 59 MB precompilados en
`dist/front/assets`. El renderer es su propio chunk —`FrontComponentRenderer-*.js`—
y `serializeFileList` se localiza sin problema ahí dentro, pero el cambio no es
añadir un campo: leer el contenido exige `await file.arrayBuffer()`, así que hay
que volver async esa función, la de `serializeEvent` que la llama y quien llame a
esa. Una cascada por toda la tubería de eventos, sobre minificado.

La otra vía es recompilar `twenty-front` desde el submódulo, que está en la misma
versión que la imagen. Se puede. Pero Twenty lo compila con
`--max-old-space-size=8192` y pasaríamos a servir un bundle propio de 59 MB,
recompilado en cada subida de versión. Divergir en el artefacto más grande del
stack para sustituir un rodeo que funciona.

**El del badge no es un parche, es implementar la función.** No existe: pide tipo
en `twenty-shared`, resolución en el servidor y pintado en el front. Y sigue
bloqueado por una decisión nuestra —quién es el destinatario de un aviso—, así
que ni terminado se podría usar.

Comprobado además que no hay una tercera vía: el host expone trece funciones al
sandbox (`FrontComponentHostCommunicationApi`) y ninguna es un selector de
ficheros. El contenido se pierde antes de llegar a nada que controlemos.

**Lo que hacía barato el de Chatwoot**, y conviene mirarlo antes de parchear
cualquier otra cosa:

| | Chatwoot | Twenty |
|---|---|---|
| Qué se toca | 3 ficheros Ruby, texto plano en la imagen | Bundle minificado de 59 MB |
| Aplicarlo cuesta | `patch -p1`, segundos | Recompilar el monorepo, 8 GB de heap |
| El arreglo | **Ya existía**, solo mal alcanzado | Hay que escribirlo entero |
| Sin él | La función no funciona | Hay rodeo, y funciona |

Las cuatro filas tienen que salir a favor. Con una sola en contra, es un fork
disfrazado.
