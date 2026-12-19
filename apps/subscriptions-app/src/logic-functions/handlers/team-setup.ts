// Members who can sell but would earn nothing: a workspace member with no
// Employee record makes every sale of theirs fail to commission
// (accrue-commission.ts). The settings panel lists them for the admin; the
// owner also gets a task the first time one of them sells (owner.ts).
//
// A view cannot say this: "a member no Employee points to" is the one-to-many
// side of the relation, and view filters only reach the many-to-one column.

export type SetupMember = { id: string; name: string; email: string | null };

type MemberNode = {
  id: string;
  userEmail: string | null;
  name: { firstName: string | null; lastName: string | null } | null;
};

type EmployeeNode = { workspaceMemberId: string | null };

export const membersWithoutEmployee = (members: MemberNode[], employees: EmployeeNode[]): SetupMember[] => {
  const withEmployee = new Set(employees.map((row) => row.workspaceMemberId).filter((id): id is string => !!id));

  return members
    .filter((member) => !withEmployee.has(member.id))
    .map((member) => ({
      id: member.id,
      name: [member.name?.firstName, member.name?.lastName].filter(Boolean).join(' ') || member.userEmail || member.id,
      email: member.userEmail,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

type Gql = <T = unknown>(query: string, variables?: Record<string, unknown>, endpoint?: 'graphql' | 'metadata') => Promise<T>;

export const teamSetupStatus = async (gql: Gql): Promise<SetupMember[]> => {
  const data = await gql<{
    workspaceMembers: { edges: { node: MemberNode }[] };
    employees: { edges: { node: EmployeeNode }[] };
  }>(
    `query {
      workspaceMembers(first: 200) { edges { node { id userEmail name { firstName lastName } } } }
      employees(first: 500) { edges { node { workspaceMemberId } } }
    }`,
  );

  return membersWithoutEmployee(
    data.workspaceMembers.edges.map((edge) => edge.node),
    data.employees.edges.map((edge) => edge.node),
  );
};
