import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_MANAGE_AUTOMATIONS } from 'src/constants/universal-identifiers';
import { arrangePages, automationStatus, installAutomations, reinstallAutomations } from 'src/logic-functions/handlers/automations/install';
import { backfillCommissionMethods, backfillMoney } from 'src/logic-functions/handlers/backfill';
import { refuse, said } from 'src/logic-functions/handlers/messages';
import { migrateFunnel } from 'src/logic-functions/handlers/migrate-funnel';
import { moveAccess } from 'src/logic-functions/handlers/access';
import { translateData } from 'src/logic-functions/handlers/translate-data';
import { resolveCaller } from 'src/logic-functions/handlers/caller';
import { asString, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// The "Install automations" and "Arrange pages" buttons, and the status list
// next to them.
//
// A route and nothing else, on purpose. The workflow mutations sit behind
// `UserAuthGuard`: the token carries a person only when a person triggered the
// run, so a cron or an install hook could never do this. And it is the
// administrator's decision: the Applications permission, the people who
// installed this app (handlers/caller.ts).
//
// `arrange` touches no workflow: it places the app's fields on the standard
// record pages, writes on each chat label what this app does with it, and
// creates a list and a funnel of customers per platform, named in Spanish
// (platform-views.ts, #240). It is the one for after an update that did
// not change the catalog, when Install is disabled because nothing is missing.
//
// `backfill-commission-methods` and `backfill-money` are maintenance: they fill
// what records born before a field existed lack — the method of a commission,
// what a payment left and kept, its platform and its customer. They change no status
// (handlers/backfill.ts). `migrate-funnel` carries the funnel over from the
// Opportunity cards to the customers, once, before Opportunity is deactivated
// (handlers/migrate-funnel.ts). `translate-data` renames in Spanish what the
// app wrote in English before #237: its open tasks and the packages it named
// (handlers/translate-data.ts). `move-access` moves the login, password and
// notes off every subscription into its own access record (#292), as the app:
// only the app may write the old fields (handlers/access.ts).
//
// `reinstall` with `keys` rebuilds only those catalog workflows and sweeps
// nothing else. The panel never sends it: it is for rebuilding one workflow
// by hand (`fetch` from the owner's own session) without touching the rest.
const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput<{
    action?: unknown;
    inboxId?: unknown;
    paymentTemplateId?: unknown;
    reminderTemplateId?: unknown;
    keys?: unknown;
  }>(payload);
  // A key the panel did not send keeps what is installed; an empty one clears it.
  const choice = (value: unknown): string | null | undefined => (value === undefined ? undefined : asString(value));
  const keys = Array.isArray(input.keys) ? input.keys.map(asString).filter((key): key is string => key !== null) : undefined;
  const options = {
    inboxId: choice(input.inboxId),
    paymentTemplateId: choice(input.paymentTemplateId),
    reminderTemplateId: choice(input.reminderTemplateId),
    keys,
  };

  const action = asString(input.action);

  const MAINTENANCE = ['backfill-commission-methods', 'backfill-money', 'migrate-funnel', 'translate-data', 'move-access'];

  if (action !== 'install' && action !== 'reinstall' && action !== 'arrange' && !MAINTENANCE.includes(action ?? '')) {
    return { ok: true, ...(await automationStatus(options)) };
  }

  const caller = await resolveCaller(memberOf(context));

  if (!caller.canInstall) {
    return refuse('Only an administrator (the Applications permission) can install the automations.', said('ADMIN_ONLY'));
  }

  try {
    if (action === 'arrange') return { ok: true, ...(await arrangePages()) };
    if (action === 'backfill-commission-methods') return await backfillCommissionMethods(new CoreApiClient());
    if (action === 'backfill-money') return await backfillMoney(new CoreApiClient(), settings().currencyCode);
    if (action === 'migrate-funnel') return await migrateFunnel(new CoreApiClient());
    if (action === 'translate-data') return await translateData(new CoreApiClient());
    if (action === 'move-access') return await moveAccess(new CoreApiClient({ runAs: 'application' }));

    return { ok: true, ...(action === 'reinstall' ? await reinstallAutomations(options) : await installAutomations(options)) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : String(caught) };
  }
};

export default defineLogicFunction({
  universalIdentifier: FN_MANAGE_AUTOMATIONS,
  name: 'manage-automations',
  description:
    'Lists the recommended workflows of the app and installs the missing ones in the workspace; `reinstall` deletes and recreates them (only `keys` when given), loops included since Twenty 2.42.6 (#139); `arrange` places the app fields on the standard record pages, notes on each chat label what the app does with it and creates the customer views per platform; `backfill-commission-methods` and `backfill-money` fill older records; `translate-data` renames in Spanish the open tasks and the packages the app named in English; `move-access` moves the login, password and notes of every subscription to its own access record and empties the old fields. Needs a person with the Applications permission.',
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: '/subscriptions/automations',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
