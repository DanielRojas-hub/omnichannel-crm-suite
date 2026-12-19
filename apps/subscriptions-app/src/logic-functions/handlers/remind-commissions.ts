import { findMemberIdByEmail } from './owner';
import { type Client } from './records';
import { createTaskOnce } from './tasks';

// Once a month: a task per team with commissions pending, for whoever pays —
// the owner, when the OWNER_EMAIL variable says who that is; else nobody, and
// the task waits in the queue.
//
// Dated the day it is left, so it shows in the owner's Home that day: an
// undated task only showed at the end, as «no date» (#229). And without the
// amounts: every Agent reads the tasks, and the team's money is the owner's
// (#216). The task also used to add up every currency as if it were the first
// one's; how much is pending, per currency, is on the owner's Home (#230).

type CommissionRow = { teamId: string | null; team: { name: string | null } | null };

export const remindCommissions = async (
  client: Client,
  { ownerEmail, now = new Date().toISOString() }: { ownerEmail: string; now?: string },
): Promise<{ ok: true; teams: number; created: number }> => {
  const result = await client.query({
    commissions: {
      __args: { filter: { status: { eq: 'PENDING' } }, first: 500 },
      edges: { node: { id: true, teamId: true, team: { id: true, name: true } } },
    },
  });
  const rows = ((result as { commissions?: { edges?: { node: CommissionRow }[] } }).commissions?.edges ?? []).map((edge) => edge.node);
  const byTeam = new Map<string, { name: string; count: number }>();

  for (const row of rows) {
    if (!row.teamId) continue;

    const entry = byTeam.get(row.teamId) ?? { name: row.team?.name ?? 'Equipo', count: 0 };

    entry.count += 1;
    byTeam.set(row.teamId, entry);
  }

  const ownerId = byTeam.size > 0 ? await findMemberIdByEmail(client, ownerEmail) : null;
  let created = 0;

  for (const [, team] of byTeam) {
    const task = await createTaskOnce(client, {
      title: `Pagar comisiones: ${team.name}`,
      body: `${team.count === 1 ? '1 comisión pendiente' : `${team.count} comisiones pendientes`}. Pulsa «Pagar» junto al equipo en tu Inicio, o abre el equipo y pulsa «Pagar al equipo».`,
      dueAt: now,
      assigneeId: ownerId,
      targets: {},
    });

    if (task.created) created += 1;
  }

  return { ok: true, teams: byTeam.size, created };
};
