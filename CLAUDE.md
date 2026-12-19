# Reglas para trabajar en este repo

## Ninguna notificación a nadie más que al dueño

**Nada de lo que se haga aquí puede hacer que le llegue una notificación a nadie
que no sea el dueño del repo.** Vale para cualquier cambio, prueba, sonda, script
o workflow; para WhatsApp, SMS, email o Telegram; y para local y producción. El
número del dueño está en sus instrucciones locales, no aquí.

- **Antes de algo que pueda escribir hacia fuera, mirá quién lo recibiría.** Eso
  incluye un workflow con paso de aviso, una plantilla, una respuesta desde la
  bandeja o una sonda que manda mensajes. Si no lo sabés con certeza, no lo
  lances y preguntá.
- **Los avisos de Twenty (`chatNotification`) son registros internos.** Crearlos,
  posponerlos o marcarlos como leídos no escribe a nadie.
- **En producción, los pasos de aviso a clientes están quitados a propósito.** No
  se vuelven a poner sin permiso explícito del dueño.

**Por qué.** Avisos de prueba llegaron a desconocidos: dos cuentas de WhatsApp
reales leyeron mensajes que no eran para ellas (ver la sección siguiente).

## Teléfonos en las pruebas

**No se crean números de teléfono en ninguna prueba.** Ni en las personas o los
contactos de prueba de una instancia —local o de producción—, ni en fixtures,
sondas de contrato o scripts.

- **El único número con el que se puede probar lo da el dueño del repo**, y **no
  se escribe en el repo**: está en sus instrucciones locales. Si un escenario
  necesita un teléfono y no lo tenés, preguntá; no inventes uno.
- Si el escenario no necesita teléfono, sin teléfono. Antes de cualquier prueba
  que pueda avisar a alguien, mirá el teléfono de cada destinatario.
- En las pruebas unitarias no hace falta un número de verdad para probar un
  formato: un marcador (`+NUMERO`) o unos pocos dígitos que no son un teléfono.

**Por qué.** Números inventados «de ficción» para personas de prueba resultaron
ser de gente real: los workflows les mandaron avisos por WhatsApp y Twilio los
marcó como entregados y leídos. Un número que parece inventado puede ser de
alguien.

Lo hace cumplir `apps/chat-app/tests/unit/sin-telefonos-en-pruebas.test.ts`, que
falla si una prueba, una sonda o un script lleva algo con forma de teléfono.
