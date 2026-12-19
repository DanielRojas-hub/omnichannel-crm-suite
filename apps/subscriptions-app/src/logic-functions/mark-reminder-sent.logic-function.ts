import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { FN_MARK_REMINDER_SENT, SUBSCRIPTION_OBJECT } from 'src/constants/universal-identifiers';
import { asId, readInput } from 'src/logic-functions/handlers/input';
import { markReminderSent } from 'src/logic-functions/handlers/reminders';

// Closes the reminder loop. A workflow's built-in "Update record" step could do
// the same, but it has no way to say "now"; this does, and it keeps the loop
// to two visible steps: notify, then mark.
const handler = async (payload: unknown) => {
  const input = readInput<{ subscription?: unknown; subscriptionId?: unknown }>(payload);
  const subscriptionId = asId(input.subscription) ?? asId(input.subscriptionId);

  if (!subscriptionId) return { ok: false, error: 'subscription is required' };

  return markReminderSent(new CoreApiClient(), { subscriptionId });
};

// No HTTP route (#218): with isAuthRequired, any session could stamp the reminder
// date on any subscription by id, and that customer would never be reminded. The
// workflow runs it as an action.
export default defineLogicFunction({
  universalIdentifier: FN_MARK_REMINDER_SENT,
  name: 'mark-reminder-sent',
  description: 'Records that the expiry reminder for a subscription went out, so it is not repeated for the same expiry.',
  timeoutSeconds: 30,
  workflowActionTriggerSettings: {
    label: 'Mark reminder as sent',
    icon: 'IconBellCheck',
    inputSchema: [
      {
        type: 'object',
        properties: {
          subscription: { type: 'record', objectUniversalIdentifier: SUBSCRIPTION_OBJECT, label: 'Subscription' },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          reminderSentAt: { type: 'string', label: 'Reminder sent at' },
        },
      },
    ],
  },
  handler,
});
