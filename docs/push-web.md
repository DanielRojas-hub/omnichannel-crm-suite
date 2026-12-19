# Notificaciones push web desde Twenty

Investigación, no implementación. La pregunta era si se puede replicar desde
nuestra bandeja lo que hace el panel de Chatwoot: que el navegador avise aunque
la pestaña esté cerrada.

**Se puede.** Las tres piezas que hacían falta están verificadas contra el código
y una de ellas contra la instancia viva. Pero el camino barato tiene una
consecuencia que decide si vale la pena, y está en §4.

Nada de esto está implementado. Lo que sigue es para poder decidir sin volver a
investigarlo.

---

## 1 · Dónde vive el service worker

Un push necesita un service worker registrado, y eso parecía el muro: **el
sandbox no puede registrar ninguno** —origen opaco, `allow-scripts` sin
`allow-same-origin`— y el front de Twenty no es nuestro para meterle uno.

La salida es que **una ruta de logic function puede servir ficheros arbitrarios**.
`twenty-sdk/logic-function` exporta una clase `Response` con cuerpo y cabeceras
propias, y el servidor las aplica —con lista blanca:

```ts
// route-trigger-response.util.ts
const ALLOWED_RESPONSE_HEADERS = new Set([
  'content-type', 'content-language', 'content-disposition',
  'cache-control', 'retry-after',
]);
```

`content-type` está dentro, que es lo único imprescindible: una ruta puede
devolver `text/html` para la página de registro y `application/javascript` para
el `sw.js`.

Dos consecuencias de la lista blanca, y ninguna bloquea:

- **`Service-Worker-Allowed` no pasa**, así que el alcance del worker queda
  limitado a su propia ruta (`/s/<lo-que-sea>/`). Da igual: para **recibir** push
  un service worker no necesita controlar ninguna página. Solo necesita estar
  registrado y suscrito, y `notificationclick` puede abrir cualquier URL con
  `clients.openWindow`.
- En un **dominio público** de la aplicación sí pasan todas las cabeceras
  (`isIsolatedOrigin` en `route-trigger.service.ts`), porque además es otro
  origen. Más limpio, pero exige un dominio de verdad — o sea, está detrás del
  mismo bloqueo que Railway.

## 2 · La clave VAPID de Chatwoot es alcanzable

Para suscribirse al servicio de push del navegador hace falta la clave pública
del emisor. La de Chatwoot no es secreta: la inyecta en el HTML del panel
(`vueapp.html.erb`) y se lee por código:

```ruby
VapidService.public_key   # => "BA6TKargDiQEhx9VgZZFER87ZZNFzs1U…" (88 chars)
```

**Una trampa que el plan no recogía.** `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`
por entorno están marcadas **deprecadas** en el propio código, y solo se
consultan **al generar el par por primera vez**:

```ruby
# lib/vapid_service.rb
config = GlobalConfig.get('VAPID_KEYS')
return config['VAPID_KEYS'] if config['VAPID_KEYS'].present?   # ← sale por aquí
# solo si no existía:
public_key = ENV.fetch('VAPID_PUBLIC_KEY') { keys.public_key }
```

En cuanto la clave está en `InstallationConfig` —y lo está desde el primer
arranque—, ponerlas en el compose **no hace nada**. Fijarlas exige borrar antes
la fila, que invalida toda suscripción existente.

## 3 · Chatwoot acepta el endpoint que le mandes

Esta es la que sostiene todo, así que se comprobó contra la instancia en vez de
leerla. `POST /api/v1/notification_subscriptions` con el token de un agente, un
endpoint inventado y claves falsas:

```json
{ "id": 1, "user_id": 1, "subscription_type": "browser_push",
  "subscription_attributes": { "endpoint": "https://ejemplo-inventado.test/prueba-fase-4",
                               "p256dh": "clave-falsa", "auth": "auth-falso" },
  "identifier": "https://ejemplo-inventado.test/prueba-fase-4" }
```

Aceptado. `subscription_attributes` es jsonb libre (`permit(subscription_attributes: {})`)
y la única validación del modelo es que `identifier` exista —que el builder saca
del propio `endpoint`—. No comprueba que el endpoint sea de un servicio de push
real ni que las claves sirvan. (La fila de prueba se borró.)

## 4 · El camino completo, y lo que cuesta

Con las tres piezas, el circuito es:

```
página servida por una ruta de logic function
  → registra sw.js (mismo origen que Twenty, alcance /s/…)
  → pide permiso y se suscribe con la clave VAPID de Chatwoot
  → POST /api/v1/notification_subscriptions con ese endpoint
  → a partir de ahí Chatwoot le empuja
  → sw.js recibe { title, tag, url } y en notificationclick
    reescribe el destino a nuestra bandeja
```

El payload trae lo justo para reescribir el destino:

```ruby
{ title: notification.push_message_title,
  tag:   "#{notification_type}_#{conversation.display_id}_#{notification.id}",
  url:   app_account_conversation_url(...) }   # ← URL del panel de Chatwoot
```

El `display_id` de la conversación viene dentro del `tag`, así que traducirlo a
nuestra ficha es directo.

**Y aquí está la pega que decide.** Con este camino, las notificaciones son de
Chatwoot, no nuestras:

- **Empuja por sus ocho tipos**, no por nuestros `chatNotification`. Todo el
  trabajo de F11 —qué merece avisar y qué no— se queda fuera del push.
- **Quién recibe qué lo deciden las preferencias de cada agente en Chatwoot**
  (`user_subscribed_to_notification?` consulta `notification_settings`), y esas
  solo se tocan desde su panel. O sea que el usuario configuraría sus avisos en
  un sitio y los recibiría apuntando a otro.
- **El texto es suyo.** `push_message_title` lo compone Chatwoot.

Dos cosas menores que conviene saber:

- `identifier` es único global y **el último que registra un endpoint se lo
  queda** (`move_subscription_to_user`). Con un endpoint por navegador y persona
  no colisiona.
- Las suscripciones muertas se limpian solas: ante `ExpiredSubscription`,
  `InvalidSubscription` o `Unauthorized`, Chatwoot borra la fila.

## 5 · La alternativa: tubería propia

Clave VAPID nuestra, un objeto de suscripciones en Twenty, y un emisor disparado
por `chatNotification.created`. La misma página y el mismo `sw.js` del §1 sirven;
lo que cambia es contra quién se suscribe y quién empuja.

Cuesta más —hay que escribir el emisor y guardar las suscripciones— y a cambio
empuja por **nuestros** avisos, con nuestras reglas y nuestro texto, que es lo
coherente con F11. Y no depende de que Chatwoot siga aceptando endpoints ajenos.

## 6 · Recomendación

**Si algún día se hace, la tubería propia.** El camino de §4 es más barato de
escribir y deja un producto incoherente: el agente configuraría en Chatwoot unos
avisos que le llevan a Twenty, con textos de Chatwoot, ignorando el modelo de
avisos que ya construimos.

Y hay un orden. El push comparte bloqueo con el badge de la navegación: hoy
`chatConversation` guarda el asignado como texto, no como relación a
`WorkspaceMember`, así que **no sabemos de quién es un aviso**. Sin eso, un push
solo puede ser del equipo entero. Ver *Huecos que dejó F11* en
[pendientes.md](pendientes.md).

O sea: primero el destinatario, después el push. Al revés no tiene sentido.
