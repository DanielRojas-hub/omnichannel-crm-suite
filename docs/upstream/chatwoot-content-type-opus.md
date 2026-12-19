# Chatwoot · La normalización de opus solo se aplica en una de las rutas

> **Nota para revisar (no forma parte del issue).**
>
> El más sólido de los tres, y el único que va con parche. No pide nada nuevo:
> Chatwoot **ya tiene** el arreglo escrito y comentado, solo que lo llama desde
> un único sitio. El parche lo mueve a donde vale para todos los canales.
>
> Lo que le da fuerza es que **le pasa a Chatwoot desde su propio panel**: grabá
> una nota de voz en su UI con un inbox de WhatsApp por Twilio y falla igual. No
> es un caso nuestro ni un uso raro de su API.
>
> Está probado en vivo sobre la instancia local, contra un WhatsApp real por
> Twilio: antes del parche `63019`, después entregado. Y con regresión en
> Telegram, que sigue bien.
>
> El parche está en [chatwoot-content-type-opus.patch](chatwoot-content-type-opus.patch)
> y se aplica limpio sobre v4.18.0 —comprobado en el build de nuestra imagen, que
> corre `patch --forward` sin `--force` y se caería si no—. Es el mismo fichero que
> [patches/](../../patches/), que es el que nuestra imagen aplica en build — así
> que lo que se manda es exactamente lo que corre.
>
> Repo: `chatwoot/chatwoot` · Va como PR con issue enlazado

---

**Title:** Voice notes fail to send on Twilio channels: `audio/opus` content type is only normalized on the WhatsApp Cloud path

## Describe the bug

Sending an audio attachment through a Twilio channel fails with
`63019 - Media failed to download`, even though the file is a perfectly valid
OGG/Opus recording and the media URL is publicly reachable and returns `200`.

The cause is the stored content type, not the file or the URL. When an OGG/Opus
file is attached, Marcel re-detects it from its magic bytes and ActiveStorage
stores it as `audio/opus`. Twilio does not accept `audio/opus`; it accepts
`audio/ogg`.

Chatwoot already knows about this and already has the fix —
`normalize_opus_content_type`, in `app/services/whatsapp/providers/whatsapp_cloud_service.rb`,
whose own comment describes exactly this Marcel behavior. But it is called from
exactly one place, line 146, inside `send_attachment_message` on the WhatsApp
Cloud path. Every other channel gets the un-normalized blob.

The method itself contains nothing WhatsApp-specific: it fixes a blob's content
type label and touches no bytes.

## To Reproduce

1. Configure a WhatsApp inbox using the **Twilio** provider.
2. Open a conversation and record a voice note with the dashboard's own audio
   recorder (Chrome, so the recording is remuxed to OGG/Opus before upload).
3. Send it.

The message goes to `failed` with
`external_error: "63019 - Media failed to download"`.

Checking the stored blob shows the cause:

```sql
SELECT filename, content_type FROM active_storage_blobs ORDER BY id DESC LIMIT 1;
-- nota-de-voz-....ogg | audio/opus
```

And the media URL Twilio is given serves that same type:

```
$ curl -sI "<attachment download_url>"
HTTP/2 200
content-type: audio/opus
```

To confirm the content type is the only variable, we re-sent the *same*
attachment with only the label changed:

```ruby
# audio/opus  -> status: failed, "63019 - Media failed to download"
# audio/ogg   -> status: delivered, no error
message.attachments.first.file.blob.update!(content_type: 'audio/ogg')
```

## Expected behavior

An OGG/Opus recording should send successfully on every channel that accepts
audio, not only on WhatsApp Cloud.

## Environment

- Self-hosted, Docker, `chatwoot/chatwoot:v4.17.1-ce`, re-verified on `v4.18.0-ce`
- Channels exercised: WhatsApp via Twilio, Telegram
- Recording produced by Chrome (WebM/Opus), remuxed to OGG/Opus before upload —
  the same path the dashboard's own `AudioRecorder.vue` uses

## Suggested fix

Move the normalization to `Attachment` and call it from
`Base::SendOnChannelService#perform`, which every one of the ten channel
services inherits — including the WhatsApp one, so Cloud behavior is preserved
by construction. Then drop the now-redundant private copy.

```ruby
# app/models/attachment.rb
def normalize_opus_content_type!
  return unless file.attached?

  blob = file.blob
  return unless blob.content_type == 'audio/opus'
  return if blob.update(content_type: 'audio/ogg')

  Rails.logger.error("Failed to normalize blob #{blob.id} content_type from audio/opus to audio/ogg")
end
```

```ruby
# app/services/base/send_on_channel_service.rb
def perform
  validate_target_channel
  return unless outgoing_message?
  return if invalid_message?

  normalize_attachment_content_types
  perform_reply
end

def normalize_attachment_content_types
  message.attachments.each(&:normalize_opus_content_type!)
end
```

Doing it at attach time in `Messages::MessageBuilder` instead would also work,
and would additionally fix the content type of *incoming* voice notes — an
inbound Telegram voice note is stored as `audio/opus` too. We went with the send
path because it keeps the change to the code that already depended on this, but
we have no strong preference.

## How this was tested

On a self-hosted v4.17.1 instance, against a real Twilio WhatsApp number:

| | Before | After |
|---|---|---|
| Blob content type | `audio/opus` | `audio/ogg` |
| Twilio result | `63019 - Media failed to download` | delivered |

Re-checked on **v4.18.0** in production, where the contrast is visible in one
query. An inbound voice note and an outbound one, side by side in
`active_storage_blobs`:

| Attachment | Direction | `content_type` |
|---|---|---|
| inbound, downloaded from Twilio | incoming | `audio/opus` |
| outbound, recorded in the dashboard | outgoing | `audio/ogg` |

The inbound one keeps `audio/opus` and nothing breaks, because it never goes
through `Base::SendOnChannelService`. The outbound one is the one that has to be
normalized, and with the patch applied it is: Twilio accepted it and the
recipient read it, with no `63019` and an empty `external_error`.

Telegram was re-tested after the patch and is unaffected: the attachment still
arrives as `file_type: audio` with `is_voice_message` set, and Telegram accepts
it.

We could not exercise WhatsApp **Cloud** directly — we have no Cloud inbox — but
the patch preserves it by construction: normalization now happens strictly
earlier in the same call, so `voice_message?`'s `content_type == 'audio/ogg'`
check sees the same value it saw before.

Automated tests are not included in this draft; happy to add specs for
`Attachment#normalize_opus_content_type!` and for the base service hook if the
approach looks right.
