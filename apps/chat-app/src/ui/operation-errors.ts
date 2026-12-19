import { t } from 'twenty-sdk/front-component';

import type { OperationErrorCode } from 'src/shared/operation-errors';

// LO QUE DICE UNA OPERACIÓN QUE FALLÓ, EN EL IDIOMA DE QUIEN MIRA (#194)
//
// Las operaciones devuelven su `error` en inglés —para los registros— y, en lo
// que un agente puede ver, un código con sus valores (src/shared/
// operation-errors.ts). Aquí se dice: la bandeja y los ajustes enseñaban el
// `error` tal cual, en español para cualquiera y a veces con voseo.
//
// Función y no tabla: un `t()` de módulo se evalúa al importarlo, antes de que
// el catálogo esté cargado (#236).

type Failed = { error?: string; code?: string; params?: Record<string, string> };

const thingOf = (thing: string | undefined): string =>
  thing === 'TEMPLATE' ? t('The template') : thing === 'INBOX' ? t('The inbox') : t('The conversation');

/** El motivo, dicho para quien mira; sin código, el texto que vino, y si no vino nada, `fallback`. */
export const sayOperationError = (result: Failed, fallback: string): string => {
  const params = result.params ?? {};

  switch (result.code as OperationErrorCode | undefined) {
    case 'INVALID_REQUEST':
      return t('The app sent something the chat does not take ({detail}). Tell the admin.', { detail: result.error ?? '' });
    case 'EMPTY_MESSAGE':
      return t('The message is empty.');
    case 'WINDOW_CLOSED':
      return t('The reply window is closed: the customer has to write first. On WhatsApp, send them an approved template with the button next to Send.');
    case 'CHATWOOT_REJECTED':
      return t('Chatwoot refused it: {reason}', { reason: params.reason ?? '' });
    case 'CHATWOOT_ERROR':
      return t('Chatwoot answered with an error ({status}). Try again in a moment.', { status: params.status ?? '' });
    case 'REOPENED_NOT_GIVEN_BACK':
      return t('It was reopened, but it could not go back to whoever had it: assign it by hand.');
    case 'NO_OWN_CHATWOOT_USER':
      return t('Your Chatwoot user is not linked yet: an admin links it in the chat settings.');
    case 'CHAT_NOT_SET_UP':
      return t('The chat is not set up in this workspace yet: an admin finishes it in the chat settings.');
    case 'MEMBER_NOT_IN_CHATWOOT':
      return t('That member has no agent in Chatwoot, or more than one.');
    case 'TEAM_NOT_IN_CHATWOOT':
      return t('That team is not in Chatwoot.');
    case 'NOT_FOUND':
      return t('{thing} no longer exists.', { thing: thingOf(params.thing) });
    case 'ADMIN_ONLY':
      return t('Only an administrator (with the Applications permission) can do this.');
    case 'FILE_FAILED':
      return t('The file {file} could not be sent.', { file: params.file ?? '' });
    case 'CHANNEL_NOT_SUPPORTED':
      return t('This channel cannot be set up from here.');
    case 'TWILIO_SENDER_ELSEWHERE':
      return t(
        'This Chatwoot would point the WhatsApp number at {origin}, and the public one is {expected}: the number would stop delivering where it does today. Create the inbox from the public instance.',
        { origin: params.origin ?? '', expected: params.expected ?? '' },
      );
    case 'TWILIO_SENDER_UNREACHABLE':
      return t(
        'This Chatwoot would point the WhatsApp number at {origin}, which Twilio cannot reach: the number would stop delivering. Create the inbox from the public instance.',
        { origin: params.origin ?? '' },
      );
    case 'TEMPLATE_GONE':
      return t('The template is no longer in the catalog: pick it again.');
    case 'TEMPLATE_NOT_APPROVED':
      return t('The template is no longer approved: the provider withdrew it.');
    case 'TEMPLATE_LIMITED':
      return t('It cannot be sent from Twenty: {limitation}.', { limitation: params.limitation ?? '' });
    case 'TEMPLATE_CHANGED':
      return t('The template changed since you picked it: pick it again.');
    case 'TEMPLATE_VALUES_MISSING':
      return params.names ? t('Values missing: {names}.', { names: params.names }) : t('The template values are missing.');
    case 'TEMPLATE_VALUE_LIQUID':
      // Las llaves van como valor: en el mensaje, `{{` se leería como una variable del catálogo.
      return t('A value has {liquid}: Chatwoot would read it as a variable and it would arrive empty.', { liquid: '«{{» / «{%»' });
    case 'TEMPLATE_OTHER_INBOX':
      return t('The template is of another inbox: pick one of this conversation’s inbox.');
    default:
      return result.error || fallback;
  }
};
