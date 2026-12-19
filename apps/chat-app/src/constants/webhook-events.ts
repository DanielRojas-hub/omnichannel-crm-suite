// Los eventos de Chatwoot a los que la app se suscribe.
//
// POR QUÉ ESTO ES UNA SOLA LISTA Y NO DOS
// Se escriben en dos sitios que **tienen que coincidir**: el aprovisionamiento
// los manda a Chatwoot al crear el webhook (`provision-workspace`), y el
// receptor decide con ellos qué atiende y qué ignora (`chatwoot-webhook`).
//
// Estaban duplicados, y las dos mitades fallan en silencio y en direcciones
// opuestas: un evento suscrito y no atendido se registra como «evento ignorado»
// —ruido, pero visible—; uno atendido y **no suscrito** simplemente no llega
// nunca, y el espejo se queda sin ese dato sin que nada lo diga. Es la peor de
// las dos, y es la que ocurre si alguien añade un `case` al receptor y no se
// acuerda del otro fichero.
export const WEBHOOK_EVENTS = [
  'conversation_created',
  'conversation_updated',
  'conversation_status_changed',
  'message_created',
  'message_updated',
  'contact_created',
  'contact_updated',
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const isWebhookEvent = (event: string | undefined): event is WebhookEvent =>
  WEBHOOK_EVENTS.includes(event as WebhookEvent);
