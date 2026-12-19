import { VIEW_CUSTOMERS, VIEW_CUSTOMER_FUNNEL } from 'src/constants/universal-identifiers';

import { labelNote } from './automations/label-notes';
import { platformViewId, renamedPlatformViews } from './automations/platform-views';
import { LABEL_EVENTS } from './funnel';
import { type PaymentMethod } from './methods';
import { type PlatformRef, looseKey, matchPlatform } from './platform-from-chat';
import { type Client, platformRuleOf } from './records';
import { type EmployeeRow, type MemberRow, memberName } from './setup';
import { membersWithoutEmployee } from './team-setup';

// GETTING THE BUSINESS GOING, FOR THE OWNER (#240)
//
// Putting a new member or a new platform to work hung on steps only the admin
// saw, or that nothing announced: "Team setup" (who sells and earns nothing,
// having no Employee), the views of a new platform ("Arrange pages"), the
// commission a platform applies when its fields are empty (the app's
// defaults, variables only the admin reads). The owner's Home says it now,
// with a button for each step that is theirs (setup.logic-function.ts).
//
// What stays out: the role and the language of a member are Twenty's, and
// reading someone else's role takes ROLES, which the app does not have. The
// chat labels are Chatwoot's: missing ones are named, with the title Chatwoot
// accepts and what each does, and the admin creates them from their Home
// through the Chat app (#282).

export type SetupPlatform = PlatformRef & {
  /** The rate that applies: the platform's own, or the app's default. */
  rate: number;
  rateIsDefault: boolean;
  methods: PaymentMethod[];
  methodsAreDefault: boolean;
  /** Its list and funnel of customers do not exist yet. */
  viewsMissing: boolean;
  /** No chat label names it; null when the labels could not be read (no Chat). */
  labelMissing: boolean | null;
};

export type SetupStatus = {
  /** Members with no Employee: their sales earn no commission. */
  membersWithoutEmployee: { id: string; name: string }[];
  /** Active employees with no team: their sales go to no pool. */
  employeesWithoutTeam: { id: string; name: string }[];
  /** Employees whose name is not their member's: typed by hand, and drifted. */
  namesOutOfSync: { id: string; name: string; memberName: string }[];
  platforms: SetupPlatform[];
  /** Platform views that still carry the English name the app gave them («Customers · ENLINEA»). */
  viewsInEnglish: number;
  /** The funnel labels Chatwoot does not have, by their Spanish name; null when the labels could not be read. */
  funnelLabelsMissing: string[] | null;
  /**
   * The labels to create, funnel and platforms, each with a title Chatwoot
   * accepts and the note of what it does here; null when the labels could not
   * be read (no Chat).
   */
  labelsToCreate: LabelToCreate[] | null;
};

export type LabelToCreate = { title: string; description: string | null };

export type PlatformRow = PlatformRef & { commissionRate?: number | null; commissionMethods?: string[] | null };

/**
 * The label that gives a platform's customers the platform: its code (or name)
 * as a key — letters and digits, lowercase —, which is what Chatwoot accepts as
 * a title. «MV PLAY» used to be offered as «mv play», which Chatwoot refuses.
 * None when the key is too short, would name another platform too, or is a
 * funnel word.
 */
export const platformLabelTitle = (platform: PlatformRef, platforms: PlatformRef[]): string | null => {
  const title = looseKey(platform.code ?? platform.name);

  if (title.length < 2 || LABEL_EVENTS[title]) return null;

  return matchPlatform(title, platforms)?.id === platform.id ? title : null;
};

/** The funnel labels, by what they do, and the name the owner is told to create. */
const FUNNEL_LABELS: { kind: 'quote' | 'trial' | 'lost'; name: string }[] = [
  { kind: 'quote', name: 'cotizado' },
  { kind: 'trial', name: 'prueba' },
  { kind: 'lost', name: 'perdido' },
];

export const setupStatus = ({
  members,
  employees,
  platforms,
  views,
  labelTitles,
  defaults,
}: {
  members: MemberRow[];
  employees: EmployeeRow[];
  platforms: PlatformRow[];
  /** The workspace's views; null when they could not be read, and then nothing is said about them. */
  views: { id: string; name: string }[] | null;
  /** The titles of the active chat labels; null without Chat. */
  labelTitles: string[] | null;
  defaults: { rate: number; methods: readonly PaymentMethod[] };
}): SetupStatus => {
  const byId = new Map(members.map((member) => [member.id, member]));
  const viewIds = views ? new Set(views.map((view) => view.id)) : null;
  const labelled = new Set(
    (labelTitles ?? []).map((title) => matchPlatform(title, platforms)?.id).filter((id): id is string => !!id),
  );
  const kinds = new Set((labelTitles ?? []).map((title) => LABEL_EVENTS[title.trim().toLowerCase()]).filter(Boolean));
  const funnelMissing = FUNNEL_LABELS.filter(({ kind }) => !kinds.has(kind)).map(({ name }) => name);
  const platformTitles = platforms
    .filter((platform) => !labelled.has(platform.id))
    .map((platform) => platformLabelTitle(platform, platforms))
    .filter((title): title is string => title !== null);

  return {
    membersWithoutEmployee: membersWithoutEmployee(members, employees).map(({ id, name }) => ({ id, name })),
    employeesWithoutTeam: employees
      .filter((employee) => employee.isActive !== false && !employee.teamId)
      .map((employee) => ({ id: employee.id, name: employee.name ?? '' })),
    namesOutOfSync: employees.flatMap((employee) => {
      const name = employee.workspaceMemberId ? memberName(byId.get(employee.workspaceMemberId)) : null;

      return name && name !== (employee.name ?? '').trim() ? [{ id: employee.id, name: employee.name ?? '', memberName: name }] : [];
    }),
    platforms: platforms.map((platform) => {
      const rule = platformRuleOf(platform);

      return {
        id: platform.id,
        code: platform.code,
        name: platform.name,
        rate: rule.rate ?? defaults.rate,
        rateIsDefault: rule.rate === null,
        methods: rule.methods ?? [...defaults.methods],
        methodsAreDefault: rule.methods === null,
        viewsMissing:
          viewIds !== null &&
          (!viewIds.has(platformViewId(VIEW_CUSTOMERS, platform.id)) || !viewIds.has(platformViewId(VIEW_CUSTOMER_FUNNEL, platform.id))),
        labelMissing: labelTitles === null ? null : !labelled.has(platform.id),
      };
    }),
    viewsInEnglish: views ? renamedPlatformViews(views, platforms).length : 0,
    funnelLabelsMissing: labelTitles === null ? null : funnelMissing,
    labelsToCreate:
      labelTitles === null
        ? null
        : [...funnelMissing, ...platformTitles].map((title) => ({ title, description: labelNote(title, platforms) })),
  };
};

type Gql = (query: string, variables?: Record<string, unknown>, endpoint?: 'graphql' | 'metadata') => Promise<unknown>;

const nodesOf = <T>(result: unknown, key: string): T[] =>
  ((result as Record<string, { edges?: { node: T }[] } | undefined>)[key]?.edges ?? []).map((edge) => edge.node);

/**
 * The records as the app (it reads members and employees whatever the
 * caller's role), the views and the labels with the caller's token: the
 * views are what the owner will create, and the labels are Chat's. What
 * cannot be read says nothing, and costs nothing else.
 */
export const loadSetupStatus = async (
  { app, gql }: { app: Client; gql: Gql },
  defaults: { rate: number; methods: readonly PaymentMethod[] },
): Promise<SetupStatus> => {
  const [members, employees, platforms, views, labelTitles]: [MemberRow[], EmployeeRow[], PlatformRow[], { id: string; name: string }[] | null, string[] | null] =
    await Promise.all([
    app
      .query({ workspaceMembers: { __args: { first: 200 }, edges: { node: { id: true, userEmail: true, name: { firstName: true, lastName: true } } } } })
      .then((result: unknown) => nodesOf<MemberRow>(result, 'workspaceMembers')),
    app
      .query({
        employees: {
          __args: { first: 500 },
          edges: { node: { id: true, name: true, workspaceMemberId: true, teamId: true, isActive: true } },
        },
      })
      .then((result: unknown) => nodesOf<EmployeeRow>(result, 'employees')),
    app
      .query({
        platforms: {
          __args: { filter: { isActive: { eq: true } }, first: 100, orderBy: [{ name: 'AscNullsLast' }] },
          edges: { node: { id: true, code: true, name: true, commissionRate: true, commissionMethods: true } },
        },
      })
      .then((result: unknown) => nodesOf<PlatformRow>(result, 'platforms')),
    gql('query { getViews { id name } }', {}, 'metadata')
      .then((data) => (data as { getViews: { id: string; name: string }[] }).getViews)
      .catch(() => null),
    gql('query { chatLabels(filter: { isActive: { eq: true } }, first: 200) { edges { node { title } } } }')
      .then((data) =>
        (data as { chatLabels: { edges: { node: { title: string | null } }[] } }).chatLabels.edges
          .map((edge) => edge.node.title ?? '')
          .filter(Boolean),
      )
      .catch(() => null),
  ]);

  return setupStatus({ members, employees, platforms, views, labelTitles, defaults });
};
