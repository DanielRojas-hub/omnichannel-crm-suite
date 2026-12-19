import { type Client } from './records';

// The owner's steps of the «Team and platforms» card (#240), and the rule
// behind one of them: an employee with a member is called what the member is
// called. The name used to be typed by hand, and drifted — two identical
// «Agente AUD», an «Agente QA» that was someone else.

export type MemberRow = { id: string; userEmail: string | null; name: { firstName: string | null; lastName: string | null } | null };
export type EmployeeRow = { id: string; name: string | null; workspaceMemberId: string | null; teamId: string | null; isActive: boolean | null };

/** A member's full name, or null when they have none: an email is not a name to copy. */
export const memberName = (member: MemberRow | undefined): string | null =>
  [member?.name?.firstName, member?.name?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ') || null;

const MEMBER = { id: true, userEmail: true, name: { firstName: true, lastName: true } } as const;
const EMPLOYEE = { id: true, name: true, workspaceMemberId: true, teamId: true, isActive: true } as const;

const nodesOf = <T>(result: unknown, key: string): T[] =>
  ((result as Record<string, { edges?: { node: T }[] } | undefined>)[key]?.edges ?? []).map((edge) => edge.node);

export type CreateEmployeeResult =
  | { ok: true; employeeId: string; created: boolean }
  | { ok: false; code: 'NOT_FOUND'; error: string };

/**
 * The Employee of a member who sells and earns nothing: named as the member,
 * active, and without a team — the owner picks it on the record, which opens
 * next. If the member has one already, that one.
 */
export const createEmployeeForMember = async (client: Client, { memberId }: { memberId: string }): Promise<CreateEmployeeResult> => {
  const [member] = nodesOf<MemberRow>(
    await client.query({ workspaceMembers: { __args: { filter: { id: { eq: memberId } }, first: 1 }, edges: { node: MEMBER } } }),
    'workspaceMembers',
  );

  if (!member) return { ok: false, code: 'NOT_FOUND', error: `Member ${memberId} not found` };

  const [existing] = nodesOf<EmployeeRow>(
    await client.query({ employees: { __args: { filter: { workspaceMemberId: { eq: memberId } }, first: 1 }, edges: { node: EMPLOYEE } } }),
    'employees',
  );

  if (existing) return { ok: true, employeeId: existing.id, created: false };

  const created = await client.mutation({
    createEmployee: {
      __args: { data: { name: memberName(member) ?? member.userEmail ?? '', workspaceMemberId: memberId, isActive: true } },
      id: true,
    },
  });
  const employeeId = (created as { createEmployee?: { id?: string } }).createEmployee?.id;

  if (!employeeId) throw new Error('The employee could not be created');

  return { ok: true, employeeId, created: true };
};

/**
 * Each employee with a member takes the member's name; one whose member has no
 * name keeps its own. All of them, or the one given (the event on an employee).
 * Returns how many changed.
 */
export const syncEmployeeNames = async (client: Client, { employeeId }: { employeeId?: string } = {}): Promise<number> => {
  const employees = nodesOf<EmployeeRow>(
    await client.query({
      employees: {
        __args: {
          filter: employeeId ? { id: { eq: employeeId } } : { workspaceMemberId: { is: 'NOT_NULL' } },
          first: 500,
        },
        edges: { node: EMPLOYEE },
      },
    }),
    'employees',
  ).filter((employee) => employee.workspaceMemberId);

  if (employees.length === 0) return 0;

  const members = new Map(
    nodesOf<MemberRow>(
      await client.query({
        workspaceMembers: {
          __args: { filter: { id: { in: [...new Set(employees.map((employee) => employee.workspaceMemberId as string))] } }, first: 200 },
          edges: { node: MEMBER },
        },
      }),
      'workspaceMembers',
    ).map((member) => [member.id, member]),
  );
  let renamed = 0;

  for (const employee of employees) {
    const name = memberName(members.get(employee.workspaceMemberId as string));

    if (!name || name === (employee.name ?? '').trim()) continue;

    await client.mutation({ updateEmployee: { __args: { id: employee.id, data: { name } }, id: true } });
    renamed += 1;
  }

  return renamed;
};
