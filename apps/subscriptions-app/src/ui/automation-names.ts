import { msg, type useTranslate } from 'twenty-sdk/front-component';

// The app's workflows by their catalog key, in the viewer's language (#237,
// #242). A workflow is called «Subscriptions · Payment received» and its
// purpose comes from the server in English: they are data. The key is what a
// page translates. automation-names.test.ts keeps these words equal to the
// catalog's (handlers/automations/catalog.ts): a purpose that changes there
// and not here fails the test.
//
// Through `msg`, as in route-messages.ts: the extractor reads a `t('…')` only
// inside a front component, so the settings panel names them too
// (`AUTOMATION_WORDS_FOR_THE_CATALOG`).

type Descriptor = ReturnType<typeof msg>;
type Translate = ReturnType<typeof useTranslate>['t'];

export const AUTOMATION_NAMES: Record<string, Descriptor> = {
  'payment-received': msg('Payment received'),
  'expiring-soon': msg('Subscription expiring soon'),
  expired: msg('Subscription expired'),
  'trial-started': msg('Trial started'),
  'trial-ended': msg('Trial ended'),
  'trial-ending': msg('Trial ending'),
  welcome: msg('Welcome new customer'),
  'lead-from-chat': msg('Lead from chat'),
  'lead-from-chat-created': msg('Lead from chat (new conversation)'),
  'labels-move-stage': msg('Chat labels move the funnel'),
  'payment-applied': msg('Payment moves the funnel'),
  'stale-leads': msg('Stale leads'),
  churn: msg('Churn'),
  'pay-commissions-reminder': msg('Commissions to pay'),
};

/** What each one does, and what it adds when it can talk to the customer. */
export const AUTOMATION_PURPOSES: Record<string, { does: Descriptor; tells?: Descriptor }> = {
  'payment-received': {
    does: msg('A confirmed payment extends the subscription and earns the team its commission.'),
    tells: msg('It also tells the customer.'),
  },
  'expiring-soon': {
    does: msg('Every morning, the customers whose subscription expires in the next few days are put up for renewal.'),
    tells: msg('It also reminds them.'),
  },
  expired: {
    does: msg(
      'When a paid subscription lapses (the sweep runs every five minutes), its customer stays up for renewal and the team of their platform gets a task to win them back.',
    ),
    tells: msg('It also tells the customer how to come back.'),
  },
  'trial-started': { does: msg('A free trial was activated: tell the customer how long it lasts and how to buy.') },
  'trial-ended': { does: msg('When a free trial runs out, offer the customer a package.') },
  'trial-ending': { does: msg('Every five minutes, warn the customers whose free trial ends within the next minutes, once.') },
  welcome: { does: msg('The first paid payment turns a lead into a customer, and the customer gets a welcome message.') },
  'lead-from-chat': {
    does: msg('A conversation from someone who is not a customer yet makes them a lead, with the platform the chat names.'),
  },
  'lead-from-chat-created': { does: msg('The same, for conversations that arrive already linked to a person.') },
  'labels-move-stage': {
    does: msg('The agent tags the conversation in Chatwoot (cotizado, prueba, perdido) and the customer moves in the funnel without opening the CRM.'),
  },
  'payment-applied': { does: msg('An applied payment makes its customer Active, or puts a lead on trial when it was free.') },
  'stale-leads': { does: msg('Every morning: a follow-up task for the leads nobody moved, and lost after twice the wait.') },
  churn: { does: msg('Every morning: customers with nothing live past the grace period become inactive.') },
  'pay-commissions-reminder': { does: msg('The first of every month: a task per team with commissions pending.') },
};

/** Every word of this file: the settings panel repeats them, and the test keeps both equal. */
export const AUTOMATION_WORDS: Descriptor[] = [
  ...Object.values(AUTOMATION_NAMES),
  ...Object.values(AUTOMATION_PURPOSES).flatMap(({ does, tells }) => (tells ? [does, tells] : [does])),
];

const own = <T>(table: Record<string, T>, key: string | null | undefined): T | undefined =>
  key && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

/** Its name, translated; the server's for a workflow the catalog no longer has. */
export const automationName = (t: Translate, key: string | null | undefined, fallback: string): string => {
  const name = own(AUTOMATION_NAMES, key);

  return name ? t(name) : fallback;
};

/** What it does, translated, with the notice only when it has one; the server's words for one the catalog no longer has. */
export const automationPurpose = (t: Translate, key: string | null | undefined, talks: boolean, fallback: string): string => {
  const purpose = own(AUTOMATION_PURPOSES, key);

  if (!purpose) return fallback;

  return purpose.tells && talks ? `${t(purpose.does)} ${t(purpose.tells)}` : t(purpose.does);
};
