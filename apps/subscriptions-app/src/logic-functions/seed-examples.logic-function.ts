import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_SEED_EXAMPLES } from 'src/constants/universal-identifiers';
import { resolveCaller } from 'src/logic-functions/handlers/caller';
import { memberOf } from 'src/logic-functions/handlers/input';
import { refuse, said } from 'src/logic-functions/handlers/messages';
import { seedExamples } from 'src/logic-functions/handlers/seed-examples';
import { settings } from 'src/logic-functions/handlers/settings';

// Loads the sample price lists (MV PLAY and ENLINEA). A button in the app's
// settings. Idempotent by platform code.
//
// Not a post-install hook on purpose: the hook does not run for an app
// synced by the CLI (docs/pendientes.md), and sample data is something an
// owner should ask for, not receive. It writes a catalog into a live
// workspace, so it asks for the same permission as installing the
// automations: the administrator's (handlers/caller.ts).
const handler = async (_payload: unknown, context: LogicFunctionExecutionContext) => {
  const caller = await resolveCaller(memberOf(context));

  if (!caller.canInstall) {
    return refuse('Only an administrator (the Applications permission) can load the sample price lists.', said('ADMIN_ONLY'));
  }

  return seedExamples(new CoreApiClient(), { currencyCode: settings().currencyCode });
};

export default defineLogicFunction({
  universalIdentifier: FN_SEED_EXAMPLES,
  name: 'seed-examples',
  description:
    'Loads the two sample platforms with their services, plans and packages. Does nothing for what already exists. Needs a person with the Applications permission.',
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: '/subscriptions/seed-examples',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
