import { type Client } from './records';
import { createTaskOnce } from './tasks';

// Who "the owner" is, for the tasks that are theirs: the workspace member whose
// login email is the OWNER_EMAIL variable. Twenty has no owner of a workspace,
// and a function cannot ask who holds the Owner role (reading roles needs the
// ROLES permission on the caller, docs/pendientes.md), so the app asks for the
// email. Empty, or nobody with that email: the task stays unassigned, as it
// always was.

type MemberRow = {
  id: string;
  userEmail: string | null;
  name: { firstName: string | null; lastName: string | null } | null;
};

const MEMBER = { id: true, userEmail: true, name: { firstName: true, lastName: true } } as const;

const firstMember = (result: unknown): MemberRow | null =>
  ((result as { workspaceMembers?: { edges?: { node: MemberRow }[] } }).workspaceMembers?.edges ?? [])[0]?.node ?? null;

export const findMemberIdByEmail = async (client: Client, email: string): Promise<string | null> => {
  const clean = email.trim().toLowerCase();

  if (!clean) return null;

  const result = await client.query({
    workspaceMembers: { __args: { filter: { userEmail: { eq: clean } }, first: 1 }, edges: { node: MEMBER } },
  });

  return firstMember(result)?.id ?? null;
};

const loadMember = async (client: Client, id: string): Promise<MemberRow | null> =>
  firstMember(
    await client.query({
      workspaceMembers: { __args: { filter: { id: { eq: id } }, first: 1 }, edges: { node: MEMBER } },
    }),
  );

const memberLabel = (member: MemberRow | null): string =>
  [member?.name?.firstName, member?.name?.lastName].filter(Boolean).join(' ') || member?.userEmail || 'un miembro';

/**
 * A member registered a sale and has no Employee record, so the sale earned
 * no commission. The owner gets a task to create one — once, while it is open —
 * dated that day, so it shows in their Home among today's (#229).
 */
export const askOwnerToCreateEmployee = async (
  client: Client,
  { memberId, ownerEmail, now = new Date().toISOString() }: { memberId: string; ownerEmail: string; now?: string },
): Promise<{ created: boolean; taskId: string; who: string }> => {
  const member = await loadMember(client, memberId);
  const ownerId = await findMemberIdByEmail(client, ownerEmail);
  const who = memberLabel(member);
  const task = await createTaskOnce(client, {
    title: `Crear empleado para ${who}`,
    body: `${who} registró una venta que no generó comisión: no tiene fila de empleado. Créala desde tu Inicio («Equipo y plataformas» → «Crear empleado») y elige su equipo, para que cuenten sus próximas ventas. Después ponla como «Registrado por» en sus ventas de Pagos › Ventas sin comisión, y esas también cuentan.`,
    dueAt: now,
    assigneeId: ownerId,
    targets: {},
  });

  return { created: task.created, taskId: task.taskId, who };
};
