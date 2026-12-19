# Prueba con empleados — guion

> Para el dueño. Se pasa dos veces con las mismas personas y las mismas tareas:
> **antes** de los cambios de navegación (tras el PR1) y **después** (PR15). Lo que
> importa es la diferencia, no la nota.

## Antes de empezar (seguridad)

- **En local (`tcs`), nunca con clientes reales.** Nada de lo que hagan tiene que
  escribir a nadie.
- **Avisos apagados:** en Settings → Apps → Subscriptions, la bandeja y las dos
  plantillas en «none».
- **Personas de prueba sin teléfono.** Se crean para la sesión y se borran después. Nunca
  se usa la ficha que lleva el número del dueño.
- **Cada empleado entra con su usuario y su rol** (Agent). No se le ayuda salvo que se
  quede bloqueado más de dos minutos; en ese caso se apunta como «bloqueado».

## Cómo se mide cada tarea

| Medida | Cómo |
|---|---|
| Tiempo | desde que se lee la tarea hasta que dice «ya» |
| Clics | se cuentan en voz alta o con la grabación de pantalla |
| Errores | cada vez que entra en un sitio que no era y tiene que volver |
| Bloqueos | tareas que no termina solo |
| Facilidad | al terminar: «del 1 (muy difícil) al 7 (muy fácil), ¿cómo fue?» |

Se le pide que **piense en voz alta**: qué busca, qué espera encontrar y qué le extraña.
Esas frases valen más que los números.

## Tareas del agente

Leerlas tal cual, sin nombrar pantallas ni botones.

1. **«Te escribió un cliente por el chat. Contéstale, ponle la etiqueta de que ya le
   cotizaste y déjala asignada a ti.»**
2. **«Ese cliente quiere probar el servicio: dale una prueba.»** Después: **«Ya pagó un
   mes con tarjeta: regístralo.»**
3. **«A este cliente [nombre] se le vence la suscripción: renuévala por tres meses.»**
4. **«¿Qué leads tienes que seguir hoy? Elige uno y déjalo como perdido porque no
   contestó.»**
5. **«¿Qué clientes tuyos vencen esta semana?»**
6. **«Un cliente te pide su usuario y contraseña, y cuándo le vence. Búscalo.»**

## Tareas del dueño

7. **«¿Cuánto vendieron este mes, cuánto es de comisiones y cuánto le queda al
   negocio?»**
8. **«Revisa las comisiones pendientes y anula las que vengan de un pago en
   efectivo.»**

## Hoja de registro (una por persona y por pasada)

| Tarea | Tiempo | Clics | Errores | ¿Bloqueado? | Facilidad (1–7) | Lo que dijo |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |
| 6 | | | | | | |
| 7 | | | | | | |
| 8 | | | | | | |

Al final, dos preguntas abiertas:
- ¿Qué fue lo más confuso?
- ¿Qué harías todos los días que hoy te cuesta?

## Qué se hace con los resultados

- Las respuestas van a `experiencia-del-empleado.md`, al lado de la línea base.
- **Una tarea que baja de nota o que sigue con bloqueos** se revisa antes de cerrar el
  plan.
- **Una confusión nueva** se abre como issue.
