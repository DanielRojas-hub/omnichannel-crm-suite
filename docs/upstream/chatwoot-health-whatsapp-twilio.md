# Chatwoot · El diagnóstico de bandeja deja fuera a WhatsApp por Twilio

> **Nota para revisar (no forma parte del issue).**
>
> Sale de la subida a 4.18.0. No pide una función nueva: pide **coherencia**.
> Chatwoot 4.18.0 empezó a configurar el webhook del remitente de WhatsApp al
> crear la bandeja —quitó el `if @twilio_channel.sms?`— y al mismo tiempo dejó
> fuera a esa misma bandeja del endpoint que dice si el webhook sigue bien y del
> que lo vuelve a registrar. Configura y después se niega a mirar.
>
> Reproducido dos veces sobre `v4.18.0`: en local y en producción, las dos con
> una bandeja de Twilio con `medium: whatsapp` creada por la ruta normal. El
> `400` llega **sin tocar Twilio**, porque la puerta rechaza antes de que el
> servicio entre, así que cualquiera puede reproducirlo sin credenciales reales.
>
> La mitad honesta del informe es la segunda: abrir la puerta no basta. Lo decimos
> nosotros antes de que nos lo digan, que es lo que convierte esto en un informe
> útil en vez de una queja.
>
> Repo: `chatwoot/chatwoot` · Va como issue, sin parche: el arreglo toca una rama
> de la API de Twilio que no hemos escrito ni probado.

---

**Title:** Inbox health and webhook re-registration are unavailable for Twilio WhatsApp channels, although the setup service already supports them

## Describe the bug

In 4.18.0, Chatwoot started configuring the webhook of a Twilio **WhatsApp** sender when the inbox is created:

- `app/controllers/api/v1/accounts/channels/twilio_channels_controller.rb:25` now calls `setup_webhooks` unconditionally (it was `setup_webhooks if @twilio_channel.sms?`).
- `app/services/twilio/webhook_setup_service.rb` gained `update_whatsapp_sender`, which points the sender's `callback_url` through the Messaging v2 channels-senders API.

But the two endpoints that let you *inspect* or *repair* that webhook are still gated to SMS only, in `app/controllers/api/v1/accounts/concerns/inbox_health_management.rb`:

```ruby
def twilio_sms_channel?
  @inbox.channel.is_a?(Channel::TwilioSms) && @inbox.channel.sms?
end
```

So for a Twilio inbox with `medium: whatsapp`:

- `GET /api/v1/accounts/:account_id/inboxes/:id/health` → `400 Health data only available for WhatsApp Cloud API and Twilio SMS channels`
- `POST /api/v1/accounts/:account_id/inboxes/:id/register_webhook` → same

Chatwoot writes that webhook on create and then refuses to say whether it is still correct, or to write it again. If someone changes it in the Twilio console — or if a Messaging Service overrides it, which `Twilio::HealthService` already knows how to detect — the only way to fix it from the product is to recreate the inbox.

## To Reproduce

1. Create a Twilio channel with `medium: whatsapp` (Settings → Inboxes → Add inbox → Twilio, or `POST /api/v1/accounts/:id/channels/twilio_channel`).
2. `GET /api/v1/accounts/:account_id/inboxes/:inbox_id/health`.
3. The response is `400` with the message above.

The request never reaches Twilio: `validate_health_supported_channel` rejects it before `Twilio::HealthService` runs, so this reproduces without valid Twilio credentials.

## Expected behavior

`health` and `register_webhook` should also accept `Channel::TwilioSms` inboxes whose medium is `whatsapp`, since the service that configures them already handles that case.

## Why opening the gate is not enough

`Twilio::HealthService#number` resolves the sender through `incoming_phone_numbers`, which is the SMS path, and raises for a WhatsApp sender:

```ruby
@number = channel.client.incoming_phone_numbers.list(phone_number: channel.phone_number).first
raise "Phone number #{channel.phone_number} was not found in the connected Twilio account" if @number.nil?
```

A WhatsApp sender lives under `messaging.v2.channels_senders`. Making `health` work for these inboxes needs a branch in `sender_details` (and in the webhook comparison) mirroring the one `Twilio::WebhookSetupService#update_whatsapp_sender` already has.

## Environment

- Self-hosted, Docker, `chatwoot/chatwoot:v4.18.0-ce`
- Inbox: `Channel::TwilioSms`, `medium: whatsapp`
