import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PERSON_STAGE } from 'src/constants/universal-identifiers';
import { asStage, needsStageDate } from 'src/logic-functions/handlers/stages';
import { closeMootStageTasks } from 'src/logic-functions/handlers/tasks';

// Every change of stage, by hand or by the funnel:
//   · closes the tasks the app left about the stage the customer left — the
//     automatic "Follow up" once the lead moves, "Win back" once they pay
//     (handlers/tasks.ts, #229);
//   · and a change made by hand — a card dragged on the kanban, the field
//     edited on the record — gets its date, so "in this stage since" and the
//     sweep of stale leads count from the change (handlers/stages.ts). The
//     funnel writes the date with the stage, and then there is nothing to date.
//
// THE DATE, AS WHOEVER MOVED IT; THE TASKS, AS THE APP
// The date is not audit-logged, and written by the same member it changes
// nobody in "Updated by": the timeline keeps one entry, theirs. As the app, it
// would add a second one, "Updated by → Subscriptions", to every move. Anyone
// who can change the stage can write the date: nothing hides it from a role.
// The tasks are closed by the app, which left them: they may be assigned to
// someone other than whoever moved the customer.
export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PERSON_STAGE,
  name: 'sync-person-stage',
  description:
    "On every change of customer status, closes the app's tasks about the stage the person left, and dates a change made by hand (the kanban, the record), so the funnel knows how long a person has been in a stage.",
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'person.updated', updatedFields: ['customerStatus'] },
  handler: async (payload: DatabaseEventPayload) => {
    const properties = (payload.properties ?? {}) as { updatedFields?: string[]; after?: { customerStatus?: unknown } };
    const dated = needsStageDate(properties.updatedFields);

    if (dated) {
      await new CoreApiClient().mutation({
        updatePerson: { __args: { id: payload.recordId, data: { stageChangedAt: new Date().toISOString() } }, id: true },
      });
    }

    const closedTasks = await closeMootStageTasks(new CoreApiClient({ runAs: 'application' }), {
      personId: payload.recordId,
      stage: asStage(properties.after?.customerStatus),
    });

    return { ok: true, personId: payload.recordId, dated, closedTasks };
  },
});
