import type { EmployeeRecord } from './records';

// Who sold, among a member's employee rows — one per team they sell for.
//
// Each platform is one of the business's companies, with its own teams and so
// its own commission pool. A member who sells for two platforms is in a team
// of each, with a row per team, and a sale goes to the pool of the
// subscription's platform:
//   1. the row whose team sells for that platform;
//   2. else the row of a team that sells for all of them (no platform);
//   3. else their only row, whatever its platform — they sold it.
// Active rows first: a row switched off is a team they left, and counts only
// when there is no other.

const isActive = (row: { isActive: boolean | null }): boolean => row.isActive !== false;

export const pickSaleEmployee = (rows: EmployeeRecord[], platformId: string | null): EmployeeRecord | null => {
  const candidates = rows.some(isActive) ? rows.filter(isActive) : rows;

  return (
    (platformId ? candidates.find((row) => row.team?.platformId === platformId) : undefined) ??
    candidates.find((row) => !!row.team && !row.team.platformId) ??
    (candidates.length === 1 ? candidates[0] : null)
  );
};

/**
 * "Registered by" on an agent's own action, where teams cannot be read: their
 * only active row. With a row per platform the choice waits for the
 * commission, which knows the platform and writes it on the payment.
 */
export const soleActiveEmployee = (rows: { id: string; isActive: boolean | null }[]): string | null => {
  const active = rows.filter(isActive);

  return active.length === 1 ? active[0].id : null;
};
