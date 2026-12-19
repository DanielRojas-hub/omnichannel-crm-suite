import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PACKAGE_NAME } from 'src/constants/universal-identifiers';
import { type PackageFields, packageNameUpdate } from 'src/logic-functions/handlers/sync-names';

// A package is named by the convention while its name is the app's: «1 mes ·
// 15 USD · Descuento» (handlers/sync-names.ts, #237). `pricePackage.*`, as the
// other listeners: `upserted` never wakes a logic function. The rename wakes it
// once more, and then there is nothing to change.
export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PACKAGE_NAME,
  name: 'sync-package-name',
  description:
    'Names a price package by the convention (duration · price · bonus · list) while its name is empty or the one the app gave it; a name somebody chose stays.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'pricePackage.*' },
  handler: async (payload: DatabaseEventPayload) => {
    const properties = (payload.properties ?? {}) as { before?: PackageFields | null; after?: PackageFields | null };

    // A deletion brings no `after`: nothing to name.
    if (!properties.after) return { ok: true, skipped: 'no package after the event' };

    const name = packageNameUpdate(properties.before ?? null, properties.after);

    if (!name) return { ok: true, skipped: 'the name stays' };

    await new CoreApiClient({ runAs: 'application' }).mutation({
      updatePricePackage: { __args: { id: payload.recordId, data: { name } }, id: true },
    });

    return { ok: true, name };
  },
});
