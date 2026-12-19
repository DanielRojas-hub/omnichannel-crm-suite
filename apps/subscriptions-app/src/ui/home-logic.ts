// The Home page's own rules, kept out of the component so node can test them.

/** Today and this month in the viewer's own clock, sent to the server, which runs in UTC. */
export const localWindow = (now: Date): { dayStart: string; dayEnd: string; monthStart: string } => {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  return { dayStart: dayStart.toISOString(), dayEnd: new Date(dayEnd.getTime() - 1).toISOString(), monthStart: monthStart.toISOString() };
};

export type Span = { amount: number; unit: 'min' | 'h' | 'd'; past: boolean };

/** How far a moment is from now, in the largest unit that fits: 45 min, 5 h, 3 d. Null without a date. */
export const spanFrom = (iso: string | null | undefined, now: Date): Span | null => {
  if (!iso) return null;

  const at = Date.parse(iso);

  if (Number.isNaN(at)) return null;

  const minutes = Math.round(Math.abs(now.getTime() - at) / 60_000);
  const past = at <= now.getTime();

  if (minutes < 60) return { amount: Math.max(minutes, 1), unit: 'min', past };
  if (minutes < 60 * 24) return { amount: Math.round(minutes / 60), unit: 'h', past };

  return { amount: Math.round(minutes / (60 * 24)), unit: 'd', past };
};

/** A count as the block's badge shows it: the rows shown out of how many there are. */
export const moreThanShown = (shown: number, count: number): number => Math.max(count - shown, 0);

/**
 * «I'll take it» on one of the team's tasks (#312): the write matches the task
 * only while nobody has it, so a colleague who took it a moment earlier keeps
 * it. The mutation answers with the rows it changed.
 */
export const claimArgs = (taskId: string, memberId: string) => ({
  filter: { and: [{ id: { eq: taskId } }, { assigneeId: { is: 'NULL' as const } }] },
  data: { assigneeId: memberId },
});

/** What the write answered: a row, the task is theirs now; none, somebody took it first. */
export const claimOutcome = (updated: unknown): 'taken' | 'already' => (Array.isArray(updated) && updated.length > 0 ? 'taken' : 'already');

/** How long after opening a form Home still refreshes when the pointer comes back to it. */
export const RETURN_WINDOW_MS = 15 * 60_000;

/** The least time between two of those refreshes, so moving the mouse around does not reload in a loop. */
export const RETURN_GAP_MS = 5_000;

/**
 * Whether Home reloads when the pointer comes back to it. The forms open in
 * Twenty's side panel and nothing tells Home when one is saved: after paying a
 * team, the panel kept showing it under «Commissions to pay» until someone
 * pressed Refresh. So, for a while after Home opened a form, coming back to it
 * is the signal.
 */
export const refreshOnReturn = (formOpenedAt: number | null, lastRefreshAt: number, now: number): boolean =>
  formOpenedAt !== null && now - formOpenedAt <= RETURN_WINDOW_MS && now - lastRefreshAt >= RETURN_GAP_MS;
