// WHAT AN OPERATION SAYS WHEN IT FAILS (#194)
//
// The operations answer the browser with `{ ok: false, error }`, and the inbox
// showed `error` as it came: in Spanish whatever the viewer's language, some
// of it in voseo. Now `error` is English, the language of the code, for the
// logs; and what an agent may see carries a `code`, with its `params`, which
// the page says in the viewer's language (src/ui/operation-errors.ts). The
// pattern of Subscriptions' routes (#264).

import { WINDOW_CLOSED_CODE } from './channel';

export const OPERATION_ERROR_CODES = [
  /** A value the page sent that the operation cannot take: a bug, said to whoever can report it. */
  'INVALID_REQUEST',
  'EMPTY_MESSAGE',
  WINDOW_CLOSED_CODE,
  /** Chatwoot said no, and said why: `reason`, in its words. */
  'CHATWOOT_REJECTED',
  /** Chatwoot answered with an error and no reason: `status`. */
  'CHATWOOT_ERROR',
  'REOPENED_NOT_GIVEN_BACK',
  /** The member has no Chatwoot user of their own yet: acting as the shared one would act for somebody else. */
  'NO_OWN_CHATWOOT_USER',
  'CHAT_NOT_SET_UP',
  'MEMBER_NOT_IN_CHATWOOT',
  'TEAM_NOT_IN_CHATWOOT',
  /** `thing` no longer exists: TEMPLATE, INBOX, CONVERSATION. */
  'NOT_FOUND',
  'ADMIN_ONLY',
  /** A file that could not be sent or fetched: `file`. */
  'FILE_FAILED',
  'CHANNEL_NOT_SUPPORTED',
  /** A Twilio WhatsApp inbox created here would point the number's webhook at `origin`, not at the public `expected`. */
  'TWILIO_SENDER_ELSEWHERE',
  /** … at `origin`, which Twilio cannot reach. */
  'TWILIO_SENDER_UNREACHABLE',
  // Sending a WhatsApp template from the composer.
  'TEMPLATE_GONE',
  'TEMPLATE_NOT_APPROVED',
  /** The provider limits how it is sent: `limitation`, in its words. */
  'TEMPLATE_LIMITED',
  'TEMPLATE_CHANGED',
  /** `names`, the `{{…}}` still empty. */
  'TEMPLATE_VALUES_MISSING',
  'TEMPLATE_VALUE_LIQUID',
  'TEMPLATE_OTHER_INBOX',
] as const;

export type OperationErrorCode = (typeof OPERATION_ERROR_CODES)[number];

export type OperationFailure = { ok: false; code: OperationErrorCode; error: string; params?: Record<string, string> };

export const failure = (code: OperationErrorCode, error: string, params?: Record<string, string>): OperationFailure => ({
  ok: false,
  code,
  error,
  ...(params ? { params } : {}),
});
