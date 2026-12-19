import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_EMPLOYEE_NAME } from 'src/constants/universal-identifiers';
import { syncEmployeeNames } from 'src/logic-functions/handlers/setup';

// An employee with a member is called what the member is called (#240): born,
// linked to a member, or renamed by hand, it takes the member's name again.
// The name used to be typed by hand, and drifted.
//
// `employee.*`, as the other listeners of the app: `upserted` never wakes a
// logic function (sync-payment-net-from-commission.logic-function.ts). A
// deletion finds no employee and does nothing; the rename it makes wakes this
// once more, and then there is nothing to change.
export default defineLogicFunction({
  universalIdentifier: FN_SYNC_EMPLOYEE_NAME,
  name: 'sync-employee-name',
  description: "Gives an employee linked to a workspace member the member's name, whenever the employee is created or changed.",
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'employee.*' },
  handler: async (payload: DatabaseEventPayload) => ({
    ok: true,
    renamed: await syncEmployeeNames(new CoreApiClient({ runAs: 'application' }), { employeeId: payload.recordId }),
  }),
});
