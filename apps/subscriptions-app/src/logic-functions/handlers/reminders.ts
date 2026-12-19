import { type Client } from './records';

// The first step of the reminder loop, before the reminder itself (#341):
// remember that this expiry was reminded, so the next run skips the
// subscription (see `needsReminder`). Marking first means a run cut off midway
// loses a reminder instead of sending it twice.
export const markReminderSent = async (
  client: Client,
  { subscriptionId, now = new Date().toISOString() }: { subscriptionId: string; now?: string },
): Promise<{ ok: true; subscriptionId: string; reminderSentAt: string }> => {
  await client.mutation({
    updateSubscription: { __args: { id: subscriptionId, data: { reminderSentAt: now } }, id: true },
  });

  return { ok: true, subscriptionId, reminderSentAt: now };
};
