# Evaluación de pendientes · 2026-09-08

Repaso de [pendientes.md](pendientes.md), que se escribió el 2026-09-05, contra
el estado real de hoy. Mismo método que aquella auditoría: **comprobar, no
recordar**. Lo que aquí se afirma se ejecutó contra la instancia viva; lo que no
se pudo comprobar se dice.

Lo que se ejecutó para esto: las 19 sondas de contrato, consultas al esquema de
metadatos de Twenty, a la base de Chatwoot, y una lectura de la API de Twilio.

---

## 1 · Lo que está sano

**Las 19 sondas de contrato, en verde.** Incluidas las cuatro que cubren el
trabajo de estos días: que el agregado se mueve cuando el dato cambia de verdad y
**no** se mueve cuando el webhook no cambia nada, que un `message_updated` sin
cambios dispara la lectura del estado y converge, y que un cambio en un campo
FILES no aparece en los `updatedFields`.

Esa penúltima sonda vale doble hoy: es exactamente el camino donde esta semana
aparecieron cuatro fallos de la misma familia. Que esté cubierta significa que el
quinto se vería.

**El espejo está corriente.** 3 conversaciones, 48 mensajes, estados `sent`,
`delivered` y `read` presentes — o sea que el ciclo de entrega no es teoría, hay
datos de los tres tipos en la base.

**El worker alcanza `SERVER_URL`.** La sonda lo comprueba, y hoy importó: el
worker estuvo diez horas caído sin que nadie se enterara.

---

## 2 · Lo que está roto ahora mismo, y no estaba en la lista

Esto es lo más valioso de la evaluación, porque no figuraba como pendiente en
ningún sitio.

### Twilio no recibe nada, y lleva días

El número sigue apuntando a un túnel que ya no existe — y ni siquiera al
anterior, sino a uno **dos generaciones atrás**:

```
numero  = +15550100000
sms_url = https://song-telling-much-lewis.trycloudflare.com/twilio/callback
```

El túnel de hoy es `collectables-prototype-tucson-infections`. Consecuencia
medida:

| Bandeja | Último entrante | Entrantes en total |
|---|---|---|
| Telegram | hoy, 14:33 | 2 |
| WhatsApp Twilio | **2026-09-05 16:03** | 1 |
| SMS Twilio | **nunca** | 0 |

**Lo que sí funciona por Twilio es salir**, y también los avisos de entrega —
Chatwoot pone el `StatusCallback` por mensaje con la URL del momento, así que
usan el túnel bueno. Comprobado hoy: el mensaje 73 llegó a `delivered`. Lo que no
funciona es **entrar**.

Y no es un fallo nuevo: es la consecuencia crónica de que el dominio cambie en
cada reinicio. Telegram se reguarda con un comando y se arregla; Twilio hay que
tocarlo en su consola, y por eso se ha ido quedando atrás en silencio.

**Esto reclasifica el bloqueo del dominio estable.** En `pendientes.md` figura
como «lo que impide enseñárselo a un cliente». Es más que eso: **está pudriendo
canales sin avisar**. Un canal que no recibe se ve exactamente igual que un canal
sin tráfico.

---

## 3 · Lo que sigue pendiente, por lo que desbloquea

Ordenado por dependencias reales, no por esfuerzo.

### Raíz 1 · Dominio estable — bloquea cinco cosas

Ya no es solo el demo. Cuelgan de aquí:

- Que Twilio reciba sin re-tocar la consola en cada reinicio (§2)
- Facebook e Instagram, cuyas URLs de callback se registran al crear la app
- `deploy.yml`, que no se puede escribir sin saber a dónde
- El aprovisionamiento con dos workspaces, que exige comodín de subdominios
- Un origen aislado para la app, que además daría cabeceras libres al push (ver
  [push-web.md §1](push-web.md))

Es una decisión de gasto, no de código. **Y es el bloqueo con más cosas colgando
del proyecto entero.**

### Raíz 2 · El destinatario de los avisos — bloqueaba tres (resuelta)

`chatConversation.assigneeName` seguía siendo **TEXT**, sin relación a
`WorkspaceMember`. De ahí colgaban:

- El badge de no leídos, incluso si Twenty acepta nuestro issue
- El push web, por cualquiera de sus dos caminos
- Que la vista de avisos sea de cada uno y no del equipo

**Cerrada**: existe `chatConversation.assigneeMember`, una relación real, que se
resuelve al espejar la asignación con una llamada a `/agents` (ver
`handlers/chatwoot/assignee.ts`), y `chatNotification.workspaceMember` ya se
rellena tanto al asignar como en el barrido de SLA. El badge y el push web
siguen bloqueados, pero cada uno solo por su propio motivo ya documentado —no
por este.

### Raíz 3 · La clave del proveedor de IA — bloquea cuatro agentes enteros

Verificado hoy: **no hay ningún proveedor configurado** en el workspace. Los
cuatro agentes de F10 están instalados y sus disparadores funcionan —resolver una
conversación encola cuatro trabajos—, pero todos salen sin escribir nada.

O sea que F10 entero está construido y sin ejercitar **ni una vez**. Y
`pendientes.md` avisa de algo que conviene tomarse en serio: los tres primeros
puntos de su lista de pruebas dependen del prompt tanto como del código, así que
la primera pasada probablemente pida ajustes. Eso no es un rato.

### Deuda contenida · `status` de TEXT a SELECT

Verificado hoy: sigue en **TEXT**. No bloquea nada de lo anterior y tiene camino
escrito en [migracion-estado.md](migracion-estado.md). Es la única deuda de la
lista que se puede cerrar sin depender de nadie.

---

## 4 · Lo que cambió desde el 2026-09-05

Lo que la auditoría del día 5 no podía saber.

**Cerrado desde entonces:** el estado de entrega (con ciclo completo medido sobre
WhatsApp real), el rendimiento del refresco (de 5 s a ~1.3 s), adjuntar ficheros
por el rodeo del campo FILES, y la nota de voz de punta a punta por Telegram y
WhatsApp.

**Nuevo, y hay que vigilarlo:**

| Qué | Estado |
|---|---|
| `patches/` ya no está vacío | Un parche a Chatwoot, aplicado en build, con su issue redactado. Se quita cuando lo acepten |
| Tres issues upstream escritos | **Sin publicar.** Un borrador que no se manda no arregla nada |
| El submódulo de Chatwoot es dependencia de compilación | `apps/chat-app` importa su recontenedorizador. Sin `--recurse-submodules`, el `apply` falla |
| Grabar desde el navegador | **Sin probar por el usuario.** Toda la cadena por debajo está verificada; la grabación en sí, no |

**Una lección que merece quedarse**, porque se repitió tres veces esta semana: los
tres fallos más caros —el worker caído, la señal de entrega enmascarada, Twilio
sin recibir— **no daban error**. Se veían como «no pasa nada», que es
indistinguible de «no había nada que pasar». El patrón es siempre el mismo: un
camino que se rompe sin ruido.

Eso sugiere un pendiente que no está en la lista: **algo que compruebe
periódicamente que cada canal sigue recibiendo**, y que grite cuando lleve
demasiado sin hacerlo. Con los datos de §2 habría avisado hace tres días.

---

## 5 · Recomendación

Si hubiera que elegir una sola cosa: **la raíz 2**, el destinatario de los
avisos. Es trabajo nuestro, no depende de nadie, y desbloquea las tres cosas que
hoy figuran como huecos de F11.

Si hubiera que elegir dos, la segunda es **decidir sobre el dominio estable** —
no construirlo, decidirlo. Mientras no se decida, los canales se seguirán
pudriendo en silencio y cada demo costará una tanda de reconfiguración manual.

Y una que cuesta poco y evita repetir la semana: **el chivato de canales sin
recibir**. Es una consulta sobre el espejo y un aviso; se apoya en el
`chat-reconcile` que ya corre cada quince minutos.

Lo que **no** recomiendo tocar todavía: los agentes de IA. No porque no importen,
sino porque hasta que haya clave son inejecutables, y ajustar prompts a ciegas es
tiempo tirado.
