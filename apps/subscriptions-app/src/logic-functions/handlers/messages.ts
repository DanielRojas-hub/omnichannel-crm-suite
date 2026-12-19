// WHAT A ROUTE SAYS TO A PERSON
//
// The routes answer in English (`error`, `skipped`, `warning`), and that is what
// a workflow run shows. The app's own pages show the same answers to people who
// work in Spanish, so every message a person may read also travels as a code
// with its values: `errorMessage`, `skippedMessage`, `warningMessages`. The page
// says it in the viewer's language (src/ui/route-messages.ts). A page that does
// not know a code shows the English text: a message is never lost.
//
// The values are data, not words: a name as it is stored, an id-free kind of
// record, a stage or a price list as its option value. Wording them is the
// page's job.

export type MessageCode =
  | 'REQUIRED'
  | 'AMOUNT_UNREADABLE'
  | 'NOT_FOUND'
  | 'SERVICE_OTHER_PLATFORM'
  | 'SERVICE_WITHOUT_PLATFORM'
  | 'PACKAGE_OTHER_PLAN'
  | 'PLAN_OTHER_SERVICE'
  | 'PACKAGE_OTHER_SERVICE'
  | 'SUBSCRIPTION_NOT_CREATED'
  | 'PAYMENT_NOT_CREATED'
  | 'ONLY_LEAD_CAN_BE_LOST'
  | 'PENDING_REUSED'
  | 'ACTIVE_EXISTS'
  | 'TIER_MISMATCH'
  | 'ADMIN_ONLY'
  | 'CUSTOMER_BLOCKED'
  | 'SUBSCRIPTION_CANCELLED';

/** The kind of record a NOT_FOUND is about. */
export type Thing = 'SERVICE' | 'PACKAGE' | 'PLAN' | 'PERSON' | 'SUBSCRIPTION' | 'PLATFORM';

export type RouteMessage = { code: MessageCode; params?: Record<string, string> };

export const said = (code: MessageCode, params?: Record<string, string>): RouteMessage => (params ? { code, params } : { code });

/** A route's refusal: the English for workflows and logs, and the code for the pages. */
export type Refusal = { ok: false; error: string; errorMessage: RouteMessage };

export const refuse = (error: string, message: RouteMessage): Refusal => ({ ok: false, error, errorMessage: message });

/** What every route answers when the form did not send what it needs: only a broken or hand-made request gets it. */
export const required = (error: string): Refusal => refuse(error, said('REQUIRED'));
