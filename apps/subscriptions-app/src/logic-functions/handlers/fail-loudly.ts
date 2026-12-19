// Only a throw paints a workflow step red. The engine marks a step failed when
// the function throws; a `{ ok: false }` it returns is a success with the error
// inside, and the run says "Completed". That is how a commission nobody got
// and a team payout that paid nobody looked like successes (#226) — the same
// as the notices to customers in Chat (#100).

/** The result, or the error it carries, thrown. */
export const orThrow = <T extends { ok: boolean; error?: string | null }>(result: T, fallback: string): T => {
  if (!result.ok) throw new Error(result.error || fallback);

  return result;
};
