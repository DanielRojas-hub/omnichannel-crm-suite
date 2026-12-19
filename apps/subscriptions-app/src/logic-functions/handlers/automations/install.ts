import {
  type CatalogContext,
  type FormField,
  type StepSpec,
  type TemplateChoice,
  type TriggerFilter,
  type TriggerSpec,
  type WorkflowSpec,
  buildCatalog,
  functionNamesOf,
  stableId,
  stepFilterInput,
  talks,
} from './catalog';
import { settings } from '../settings';
import { type SetupMember, teamSetupStatus } from '../team-setup';
import { type DashboardStatus, dashboardStatus, installDashboards } from './dashboards';
import { graphql } from './graphql';
import { noteLabels } from './label-notes';
import { arrangeLayouts, loadObjectRows } from './layouts';
import { ensurePlatformViews } from './platform-views';
import { utcOffsetMinutes } from './schedule';
import type { PlatformRef } from '../platform-from-chat';

// The installer: status of the recommended workflows, and their creation.
//
// HOW A WORKFLOW IS BORN HERE
//   createWorkflow           → the record; a post-hook adds a DRAFT version
//   updateWorkflowVersionTrigger
//   createWorkflowVersionStep, one per step, chained by `parentStepId`
//                            (inside a loop, also by `nextStepId`: `loopConnection`)
//   updateWorkflowVersionStep, to fill each step's inputs
//   activateWorkflowVersion
// Measured sequence (docs/pendientes.md, 2026-09-06). Every call needs a person
// behind the token, which is why this runs from a button and not from a cron.
//
// IDEMPOTENT BY NAME
// A workflow that already exists is reported, never recreated: the owner may
// have edited it, and that edit is the point of having it as a workflow.
// `reinstallAutomations` is the explicit exception: it deletes each catalog
// workflow by name and builds it again, for when the catalog itself changed.
// Deleting through `deleteWorkflow` runs Twenty's own post-hook, which drops
// the versions, runs and automated triggers of the workflow (measured on
// `workflow-delete-one.post-query.hook.ts`): nothing keeps firing afterwards.
//
// WHAT A REINSTALL MAY LEAVE ALONE (#139)
// Twenty 2.41 could not build a loop: `createEmptyNodeForIteratorStep` stored
// the node that closes the loop before the iterator existed, and the check of
// `writeWorkflowVersionAndMirror` rejected it as "references a non-existent
// step". A Reinstall left "Subscription expiring soon" and "Trial ending"
// rebuilt without their loop: a DRAFT that never runs, or an ACTIVE one that
// only reads. Twenty 2.42.6 carries the fix (a64ade722,
// `buildEmptyNodeForIteratorStep`), so loops are rebuilt again. The switch
// stays: if a later Twenty breaks loops again, turning it off makes the
// installer keep the installed ones, whose steps keep running the app's
// current functions (a step runs its function by id, and `apply` updates the
// function in place: `logic-function.workflow-action.ts`).

/** On since Twenty 2.42.6, which builds loops again (#139). Off keeps them as installed. */
export const CAN_REBUILD_LOOPS = true;

export const LOOP_NOTE = 'Kept as installed: this Twenty cannot rebuild a workflow with a loop (#139).';

export type AutomationStatus = {
  key: string;
  name: string;
  purpose: string;
  /** It writes to the customer: the page adds that to the purpose it translates (#237, src/ui/automation-names.ts). */
  talks?: boolean;
  status: 'active' | 'draft' | 'inactive' | 'missing' | 'created' | 'failed' | 'removed' | 'kept';
  workflowId: string | null;
  error?: string;
  /** Why the installer left this one as it was. */
  note?: string;
};

export const hasLoop = (spec: WorkflowSpec): boolean => spec.steps.some((step) => step.kind === 'iterator');

/**
 * What a (re)install may build and what it must leave alone. `keys` narrows
 * the run to those workflows, and then nothing outside them is swept: it is
 * the way to rebuild one workflow without touching the others.
 */
export const planRebuild = (
  specs: WorkflowSpec[],
  { keys, canRebuildLoops = CAN_REBUILD_LOOPS }: { keys?: string[]; canRebuildLoops?: boolean } = {},
): { build: WorkflowSpec[]; keep: WorkflowSpec[]; sweep: boolean } => {
  const wanted = keys && keys.length > 0 ? specs.filter((spec) => keys.includes(spec.key)) : specs;
  const blocked = (spec: WorkflowSpec) => !canRebuildLoops && hasLoop(spec);

  return {
    build: wanted.filter((spec) => !blocked(spec)),
    keep: wanted.filter(blocked),
    sweep: !keys || keys.length === 0,
  };
};

/**
 * The notification choices. A key that is absent (`undefined`) keeps what the
 * installed workflows use today; `null` clears it. The panel always sends the
 * three keys, preselected from `choices`, so a Reinstall does not silently
 * drop the messages because nobody touched the selects.
 */
export type InstallOptions = {
  inboxId?: string | null;
  paymentTemplateId?: string | null;
  reminderTemplateId?: string | null;
  messages?: CatalogContext['messages'];
  /** Reinstall only these catalog keys, and sweep nothing else. */
  keys?: string[];
};

export type InstalledChoices = {
  inboxId: string | null;
  paymentTemplateId: string | null;
  reminderTemplateId: string | null;
};

const PREFIX = 'Subscriptions · ';

type WorkflowRow = { id: string; name: string; statuses: string[] | null };

type StoredStep = { settings?: { input?: { logicFunctionInput?: Record<string, unknown> } } };

type WorkflowWithSteps = WorkflowRow & { versions: { edges: { node: { status: string | null; steps: StoredStep[] | null } }[] } };

const NONE: InstalledChoices = { inboxId: null, paymentTemplateId: null, reminderTemplateId: null };

/**
 * What the installed workflows send with: the inbox of any text step, the
 * template of "Payment received" and the one of "Subscription expiring soon".
 * Read from the active version (or the latest) of each workflow.
 */
export const choicesFromWorkflows = (rows: WorkflowWithSteps[]): InstalledChoices => {
  const choices: InstalledChoices = { ...NONE };

  for (const row of rows) {
    const versions = row.versions.edges.map((edge) => edge.node);
    const version = versions.find((entry) => entry.status === 'ACTIVE') ?? versions[versions.length - 1];

    for (const step of version?.steps ?? []) {
      const input = step.settings?.input?.logicFunctionInput ?? {};

      if (typeof input.inbox === 'string' && input.inbox) choices.inboxId = input.inbox;
      if (typeof input.template !== 'string' || !input.template) continue;
      if (row.name === `${PREFIX}Payment received`) choices.paymentTemplateId = input.template;
      if (row.name === `${PREFIX}Subscription expiring soon`) choices.reminderTemplateId = input.template;
    }
  }

  return choices;
};

const readInstalledChoices = async (): Promise<InstalledChoices> => {
  const data = await graphql<{ workflows: { edges: { node: WorkflowWithSteps }[] } }>(
    `query($prefix: String!) {
      workflows(filter: { name: { startsWith: $prefix } }, first: 100) {
        edges { node { id name statuses versions(first: 20) { edges { node { status steps } } } } }
      }
    }`,
    { prefix: PREFIX },
  );

  return choicesFromWorkflows(data.workflows.edges.map((edge) => edge.node));
};

/** The options to install with: what was sent, or what is installed for the keys that were not. */
export const resolveChoices = (options: InstallOptions, installed: InstalledChoices): InstalledChoices => ({
  inboxId: options.inboxId === undefined ? installed.inboxId : options.inboxId,
  paymentTemplateId: options.paymentTemplateId === undefined ? installed.paymentTemplateId : options.paymentTemplateId,
  reminderTemplateId: options.reminderTemplateId === undefined ? installed.reminderTemplateId : options.reminderTemplateId,
});

const WORKFLOW_BY_NAME = `query($name: String!) {
  workflows(filter: { name: { eq: $name } }, first: 1) { edges { node { id name statuses } } }
}`;

const findWorkflow = async (name: string): Promise<WorkflowRow | null> => {
  const data = await graphql<{ workflows: { edges: { node: WorkflowRow }[] } }>(WORKFLOW_BY_NAME, { name });

  return data.workflows.edges[0]?.node ?? null;
};

const statusOf = (row: WorkflowRow | null): AutomationStatus['status'] => {
  if (!row) return 'missing';

  const statuses = row.statuses ?? [];

  if (statuses.includes('ACTIVE')) return 'active';
  if (statuses.includes('DRAFT')) return 'draft';

  return 'inactive';
};

/** Every logic function of the workspace, by name, both apps included. */
export const logicFunctionIds = async (): Promise<Map<string, string>> => {
  const data = await graphql<{ findManyLogicFunctions: { id: string; name: string }[] }>(
    `{ findManyLogicFunctions { id name } }`,
    {},
    'metadata',
  );

  return new Map((data.findManyLogicFunctions ?? []).map((row) => [row.name, row.id]));
};

/** `object.field` → field metadata id, for every object of the workspace. */
export type FieldIds = Map<string, string>;

/**
 * What the editor needs to show the value of a SELECT condition: without
 * `fieldMetadataId` it has no options to label `["EXPIRED"]` with and paints
 * the value blank (`WorkflowStepFilterValueInput.tsx`). The run never reads
 * it, so a failed lookup costs the label, not the install.
 */
export const fieldMetadataIds = async (): Promise<FieldIds> => {
  try {
    const data = await graphql<{
      objects: { edges: { node: { nameSingular: string; fields: { edges: { node: { id: string; name: string } }[] } } }[] };
    }>(
      `{ objects(paging: { first: 1000 }) { edges { node { nameSingular fields(paging: { first: 1000 }) { edges { node { id name } } } } } } }`,
      {},
      'metadata',
    );

    return new Map(
      data.objects.edges.flatMap(({ node }) =>
        node.fields.edges.map(({ node: field }) => [`${node.nameSingular}.${field.name}`, field.id] as const),
      ),
    );
  } catch {
    return new Map();
  }
};

const loadTemplate = async (id: string | null | undefined): Promise<TemplateChoice | null> => {
  if (!id) return null;

  const data = await graphql<{
    chatWhatsappTemplates: { edges: { node: { id: string; variableNames: string[] | null } }[] };
  }>(
    `query($id: UUID!) { chatWhatsappTemplates(filter: { id: { eq: $id } }, first: 1) { edges { node { id variableNames } } } }`,
    { id },
  );
  const node = data.chatWhatsappTemplates.edges[0]?.node;

  return node ? { id: node.id, variableNames: node.variableNames ?? [] } : null;
};

/** The business's zone, and how far it is from UTC today: the scheduled workflows run at their hour there (#242). */
export const scheduleNow = (timeZone: string, now = new Date()): NonNullable<CatalogContext['schedule']> => ({
  timeZone,
  offsetMinutes: utcOffsetMinutes(timeZone, now),
});

export const readContext = async (
  options: InstallOptions,
  functionIds: Map<string, string>,
): Promise<{ context: CatalogContext; choices: InstalledChoices }> => {
  const chatInstalled = functionIds.has('chat-notify-message') && functionIds.has('chat-notify-template');
  const schedule = scheduleNow(settings().timeZone);

  if (!chatInstalled) return { context: { chat: null, messages: options.messages, schedule }, choices: NONE };

  const choices = resolveChoices(options, await readInstalledChoices());
  const [paymentTemplate, reminderTemplate] = await Promise.all([
    loadTemplate(choices.paymentTemplateId),
    loadTemplate(choices.reminderTemplateId),
  ]);

  return {
    context: { chat: { inboxId: choices.inboxId, paymentTemplate, reminderTemplate }, messages: options.messages, schedule },
    choices,
  };
};

export type InstallReport = {
  chatInstalled: boolean;
  choices: InstalledChoices;
  workflows: AutomationStatus[];
  dashboards: DashboardStatus[];
  /** Members with no Employee record, whose sales earn no commission; null when they could not be read. Status read only. */
  membersWithoutEmployee?: SetupMember[] | null;
  /** View fields moved on the standard pages (owner and funnel under "Deal", customer fields first on Person, unit after duration), and what was hidden on Person: the company-only groups plus the rows that already have their own widget. Absent on a status read. */
  layouts?: { moved: number; hidden: number };
};

export const automationStatus = async (options: InstallOptions = {}): Promise<InstallReport> => {
  const functionIds = await logicFunctionIds();
  const { context, choices } = await readContext(options, functionIds);
  const specs = buildCatalog(context);
  const { keep } = planRebuild(specs);
  const workflows: AutomationStatus[] = [];

  for (const spec of specs) {
    const row = await findWorkflow(spec.name);

    workflows.push({
      key: spec.key,
      name: spec.name,
      purpose: spec.purpose, talks: talks(spec),
      status: statusOf(row),
      workflowId: row?.id ?? null,
      ...(keep.includes(spec) ? { note: LOOP_NOTE } : {}),
    });
  }

  return {
    chatInstalled: context.chat !== null,
    choices,
    workflows,
    dashboards: await dashboardStatus(graphql),
    membersWithoutEmployee: await teamSetupStatus(graphql).catch(() => null),
  };
};

// ── building one workflow ───────────────────────────────────────────────────

/** The field a trigger condition tests: `{{trigger.properties.after.status}}` → `status`. */
const conditionField = (path: string): string | undefined =>
  /^\{\{trigger\.properties\.(?:after|before)\.([A-Za-z0-9_]+)\}\}$/.exec(path)?.[1];

export const triggerJson = (trigger: TriggerSpec, key = 'trigger', fieldIds: FieldIds = new Map()): Record<string, unknown> => {
  switch (trigger.type) {
    case 'DATABASE_EVENT': {
      const objectName = trigger.eventName.split('.')[0];
      const fieldMetadataIdOf = (filter: TriggerFilter): string | undefined =>
        filter.type === 'SELECT' ? fieldIds.get(`${objectName}.${conditionField(filter.path)}`) : undefined;

      return {
        name: trigger.name,
        type: 'DATABASE_EVENT',
        settings: {
          eventName: trigger.eventName,
          outputSchema: {},
          ...(trigger.fields && trigger.fields.length > 0 ? { fields: trigger.fields } : {}),
          ...(trigger.filter && trigger.filter.length > 0
            ? { filter: stepFilterInput(`${key}/trigger`, trigger.filter, fieldMetadataIdOf) }
            : {}),
        },
      };
    }
    case 'CRON':
      if ('pattern' in trigger) {
        return { name: trigger.name, type: 'CRON', settings: { type: 'CUSTOM', pattern: trigger.pattern, outputSchema: {} } };
      }

      if ('everyMinutes' in trigger) {
        return {
          name: trigger.name,
          type: 'CRON',
          settings: { type: 'MINUTES', schedule: { minute: trigger.everyMinutes }, outputSchema: {} },
        };
      }

      return {
        name: trigger.name,
        type: 'CRON',
        settings: { type: 'DAYS', schedule: { day: 1, hour: trigger.hour, minute: trigger.minute }, outputSchema: {} },
      };
    case 'MANUAL':
      return {
        name: trigger.name,
        type: 'MANUAL',
        settings: {
          icon: trigger.icon,
          isPinned: trigger.isPinned,
          availability: trigger.availability,
          ...(trigger.availability.type === 'SINGLE_RECORD' ? { objectType: trigger.availability.objectNameSingular } : {}),
          outputSchema: {},
        },
      };
  }
};

type VersionState = { id: string; trigger: unknown; steps: Record<string, any>[] | null };

const readVersion = async (versionId: string): Promise<VersionState> => {
  const data = await graphql<{ workflowVersions: { edges: { node: VersionState }[] } }>(
    `query($id: UUID!) { workflowVersions(filter: { id: { eq: $id } }, first: 1) { edges { node { id trigger steps } } } }`,
    { id: versionId },
  );
  const node = data.workflowVersions.edges[0]?.node;

  if (!node) throw new Error(`Workflow version ${versionId} not found`);

  return node;
};

const waitForDraftVersion = async (workflowId: string): Promise<string> => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const data = await graphql<{ workflowVersions: { edges: { node: { id: string; status: string } }[] } }>(
      `query($id: UUID!) { workflowVersions(filter: { workflowId: { eq: $id } }, first: 5) { edges { node { id status } } } }`,
      { id: workflowId },
    );
    const draft = data.workflowVersions.edges.map((edge) => edge.node).find((row) => row.status === 'DRAFT');

    if (draft) return draft.id;

    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  throw new Error('The draft version was not created');
};

const STEP_TYPES: Record<StepSpec['kind'], string> = {
  function: 'LOGIC_FUNCTION',
  form: 'FORM',
  iterator: 'ITERATOR',
  filter: 'FILTER',
  search: 'FIND_RECORDS',
};

const stepTypeOf = (step: StepSpec): string => STEP_TYPES[step.kind];

/** Twenty's cap on a Search Records (`QUERY_MAX_RECORDS`), the same as the actions that list. */
const SEARCH_LIMIT = 200;

/**
 * A form field as the FORM step stores it. A SELECT is tied to its field the
 * way the editor ties it; the form filler drops a SELECT without that tie
 * (`WorkflowEditActionFormFiller.tsx`), so without the id it stays the text
 * field it replaced.
 */
export const formFieldJson = (formKey: string, field: FormField, fieldIds: FieldIds): Record<string, unknown> => {
  const id = stableId(`${formKey}/${field.name}`);
  const placeholder = field.placeholder ? { placeholder: field.placeholder } : {};

  if (field.type === 'SELECT') {
    const selectedFieldId = fieldIds.get(field.field);

    return selectedFieldId
      ? { id, name: field.name, label: field.label, type: 'SELECT', settings: { selectType: 'EXISTING_FIELD', selectedFieldId } }
      : { id, name: field.name, label: field.textLabel, type: 'TEXT', ...placeholder };
  }

  return {
    id,
    name: field.name,
    label: field.label,
    type: field.type,
    ...placeholder,
    ...(field.type === 'RECORD' ? { settings: { objectName: field.objectName } } : {}),
  };
};

/**
 * The FIND_RECORDS input: `id` in the list, inside a root AND group because
 * the editor shows only the filters of that group
 * (`AdvancedFilterSidePanelContainer.tsx`). The run compiles a UUID `IS` over
 * a list to `in`, and an empty list to a no-match
 * (`turnRecordFilterIntoGqlOperationFilter.ts`).
 */
export const searchInput = (step: Extract<StepSpec, { kind: 'search' }>, fieldIds: FieldIds): Record<string, unknown> => {
  const idFieldId = fieldIds.get(`${step.objectName}.id`);
  const sortFieldId = fieldIds.get(`${step.objectName}.${step.sortBy}`);

  // The run drops, without an error, a filter whose field it cannot find:
  // better no workflow than a search that returns every record.
  if (!idFieldId) throw new Error(`The field ${step.objectName}.id was not found, and "${step.name}" needs it to filter`);

  const groupId = stableId(`${step.key}/filter-group`);

  return {
    objectName: step.objectName,
    limit: SEARCH_LIMIT,
    offset: 0,
    filter: {
      recordFilterGroups: [{ id: groupId, logicalOperator: 'AND' }],
      recordFilters: [
        {
          id: stableId(`${step.key}/filter/0`),
          fieldMetadataId: idFieldId,
          type: 'UUID',
          operand: 'IS',
          value: step.ids,
          displayValue: step.ids,
          label: 'Id',
          recordFilterGroupId: groupId,
          positionInRecordFilterGroup: 0,
        },
      ],
    },
    orderBy: {
      recordSorts: sortFieldId ? [{ id: stableId(`${step.key}/sort/0`), fieldMetadataId: sortFieldId, direction: 'ASC' }] : [],
      gqlOperationOrderBy: [{ [step.sortBy]: 'AscNullsLast' }],
    },
  };
};

export const settingsInputOf = (step: StepSpec, functionIds: Map<string, string>, fieldIds: FieldIds = new Map()): unknown => {
  switch (step.kind) {
    case 'filter':
      return stepFilterInput(step.key, step.filters);
    case 'function': {
      const logicFunctionId = functionIds.get(step.functionName);

      if (!logicFunctionId) throw new Error(`Logic function "${step.functionName}" is not installed`);

      return { logicFunctionId, logicFunctionInput: step.input };
    }
    case 'form':
      return step.fields.map((field) => formFieldJson(step.key, field, fieldIds));
    case 'iterator':
      return {
        items: step.items,
        initialLoopStepIds: step.loop.length > 0 ? [stableId(step.loop[0].key)] : [],
        shouldContinueOnIterationFailure: true,
      };
    case 'search':
      return searchInput(step, fieldIds);
  }
};

/**
 * The input an iterator is patched with right after it is created: ours, but
 * with the loop start the server seeded (its empty node). Naming the first loop
 * step there, before it exists, is what Twenty 2.42 refuses ("references a
 * non-existent step"); the server itself swaps the empty node for that step
 * when it is inserted with `isConnectedToLoop` (`insert-step.ts`).
 */
export const iteratorPatchInput = (input: unknown, seeded: unknown): unknown => ({
  ...(input as Record<string, unknown>),
  initialLoopStepIds: (seeded as { initialLoopStepIds?: string[] } | undefined)?.initialLoopStepIds ?? [],
});

type StepConnection = { nextStepId: string; parentStepConnectionOptions?: unknown };

/**
 * Where a loop step goes: in front of the node that closes the loop, and the
 * first one also as the start of the loop. Without `nextStepId` Twenty hangs
 * the step off its parent as a second branch (`insert-step.ts`), which is not
 * in the loop (`get-all-step-ids-in-loop.util.ts` stops at the step that
 * closes it): every step after the first used to run once the list was done,
 * with no item left ("subscription is required").
 */
export const loopConnection = (index: number, closingStepId: string): StepConnection => ({
  nextStepId: closingStepId,
  ...(index === 0 ? { parentStepConnectionOptions: { connectedStepType: 'ITERATOR', settings: { isConnectedToLoop: true } } } : {}),
});

const createStep = async (
  versionId: string,
  step: StepSpec,
  parentStepId: string,
  functionIds: Map<string, string>,
  fieldIds: FieldIds,
  connection?: StepConnection,
): Promise<void> => {
  const id = stableId(step.key);

  await graphql(
    `mutation($input: CreateWorkflowVersionStepInput!) { createWorkflowVersionStep(input: $input) { __typename } }`,
    {
      input: {
        workflowVersionId: versionId,
        stepType: stepTypeOf(step),
        parentStepId,
        id,
        ...(connection ?? {}),
        ...(step.kind === 'function'
          ? { defaultSettings: { input: { logicFunctionId: functionIds.get(step.functionName), logicFunctionInput: {} } } }
          : {}),
      },
    },
  );

  // Fill it in: name, inputs, error handling. The server's copy is read back
  // so nothing it generated (output schema, position) is lost.
  const version = await readVersion(versionId);
  const created = (version.steps ?? []).find((row) => row.id === id);

  if (!created) throw new Error(`Step "${step.name}" was not created`);

  const continueOnFailure = step.kind === 'function' && step.continueOnFailure === true;
  const input = settingsInputOf(step, functionIds, fieldIds);
  const patched = {
    ...created,
    name: step.name,
    valid: true,
    settings: {
      ...created.settings,
      input: step.kind === 'iterator' ? iteratorPatchInput(input, created.settings?.input) : input,
      errorHandlingOptions: {
        retryOnFailure: { value: false },
        continueOnFailure: { value: continueOnFailure },
      },
    },
  };

  await graphql(
    `mutation($input: UpdateWorkflowVersionStepInput!) { updateWorkflowVersionStep(input: $input) { id } }`,
    { input: { workflowVersionId: versionId, step: patched } },
  );

  if (step.kind === 'iterator' && step.loop.length > 0) {
    // The server seeds the loop with an empty node that closes it. Every loop
    // step goes in front of that node (`loopConnection`); then the placeholder
    // goes and the last step points back at the iterator.
    const emptyNodeId = (created.settings?.input?.initialLoopStepIds ?? [])[0] as string | undefined;
    let parent = id;

    for (const [index, loopStep] of step.loop.entries()) {
      await createStep(versionId, loopStep, parent, functionIds, fieldIds, loopConnection(index, emptyNodeId ?? id));
      parent = stableId(loopStep.key);
    }

    if (emptyNodeId) {
      await graphql(
        `mutation($input: DeleteWorkflowVersionStepInput!) { deleteWorkflowVersionStep(input: $input) { __typename } }`,
        { input: { workflowVersionId: versionId, stepId: emptyNodeId } },
      );
    }

    // The loop has to start at its first step. If it does not, the workflow is
    // left as a failure, not as a loop that runs nothing.
    const iterator = ((await readVersion(versionId)).steps ?? []).find((row) => row.id === id);
    const start = (iterator?.settings?.input?.initialLoopStepIds ?? []) as string[];

    if (start.length !== 1 || start[0] !== stableId(step.loop[0].key)) {
      throw new Error(`The loop of "${step.name}" does not start at "${step.loop[0].name}"`);
    }
  }
};

/** Every step's input, loops included: what cannot be built fails before anything is created or deleted. */
const checkInputs = (steps: StepSpec[], functionIds: Map<string, string>, fieldIds: FieldIds): void => {
  for (const step of steps) {
    settingsInputOf(step, functionIds, fieldIds);
    if (step.kind === 'iterator') checkInputs(step.loop, functionIds, fieldIds);
  }
};

const createWorkflow = async (spec: WorkflowSpec, functionIds: Map<string, string>, fieldIds: FieldIds): Promise<string> => {
  checkInputs(spec.steps, functionIds, fieldIds);

  const { createWorkflow: created } = await graphql<{ createWorkflow: { id: string } }>(
    `mutation($data: WorkflowCreateInput!) { createWorkflow(data: $data) { id } }`,
    { data: { name: spec.name } },
  );
  const versionId = await waitForDraftVersion(created.id);

  await graphql(
    `mutation($input: UpdateWorkflowVersionTriggerInput!) { updateWorkflowVersionTrigger(input: $input) { __typename } }`,
    { input: { workflowVersionId: versionId, trigger: triggerJson(spec.trigger, spec.key, fieldIds) } },
  );

  let parent = 'trigger';

  for (const step of spec.steps) {
    await createStep(versionId, step, parent, functionIds, fieldIds);
    parent = stableId(step.key);
  }

  await graphql(`mutation($id: UUID!) { activateWorkflowVersion(workflowVersionId: $id) }`, { id: versionId });

  return created.id;
};

export const installAutomations = async (options: InstallOptions = {}): Promise<InstallReport> => {
  const functionIds = await logicFunctionIds();
  const { context, choices } = await readContext(options, functionIds);
  const specs = buildCatalog(context);
  const missing = functionNamesOf(specs).filter((name) => !functionIds.has(name));

  if (missing.length > 0) {
    throw new Error(`These actions are not installed yet: ${missing.join(', ')}. Apply the app first.`);
  }

  const fieldIds = await fieldMetadataIds();
  const workflows: AutomationStatus[] = [];

  const { keep } = planRebuild(specs);

  for (const spec of specs) {
    const row = await findWorkflow(spec.name);

    if (row) {
      workflows.push({ key: spec.key, name: spec.name, purpose: spec.purpose, talks: talks(spec), status: statusOf(row), workflowId: row.id });
      continue;
    }

    // Built on this Twenty it would come out without its loop (#139).
    if (keep.includes(spec)) {
      workflows.push({ key: spec.key, name: spec.name, purpose: spec.purpose, talks: talks(spec), status: 'missing', workflowId: null, note: LOOP_NOTE });
      continue;
    }

    try {
      const workflowId = await createWorkflow(spec, functionIds, fieldIds);

      workflows.push({ key: spec.key, name: spec.name, purpose: spec.purpose, talks: talks(spec), status: 'created', workflowId });
    } catch (caught) {
      workflows.push({
        key: spec.key,
        name: spec.name,
        purpose: spec.purpose, talks: talks(spec),
        status: 'failed',
        workflowId: null,
        error: caught instanceof Error ? caught.message : String(caught),
      });
    }
  }

  return { chatInstalled: context.chat !== null, choices, workflows, dashboards: await installDashboards(graphql), layouts: await arrangeLayouts(graphql) };
};

export type ArrangeReport = {
  layouts: { moved: number; hidden: number };
  /** Chat labels whose note ("Etapa · Stage → Cotizado · Quoted") was written or cleared. */
  labels: { noted: number };
  /** The copies of Customers and Customer funnel for each platform (platform-views.ts), and the ones given their Spanish name. */
  views: { created: number; skipped: number; renamed: number };
};

const activePlatforms = async (): Promise<PlatformRef[]> => {
  const data = await graphql<{ platforms: { edges: { node: PlatformRef }[] } }>(
    'query { platforms(filter: { isActive: { eq: true } }, first: 100, orderBy: [{ name: AscNullsLast }]) { edges { node { id code name } } } }',
  );

  return data.platforms.edges.map((edge) => edge.node);
};

/**
 * Where things sit on the pages the app does not own, without touching a
 * workflow: the button for after an update that did not change the catalog.
 * The app's fields on the standard pages (Install does that too, but its button
 * is disabled once nothing is missing), the note of each chat label this app
 * reacts to, and a list and a funnel of customers for each platform, named in
 * Spanish (platform-views.ts).
 */
export const arrangePages = async (): Promise<ArrangeReport> => {
  const objects = await loadObjectRows(graphql);
  const platforms = await activePlatforms();

  return {
    layouts: await arrangeLayouts(graphql, objects),
    labels: { noted: await noteLabels(graphql, platforms) },
    views: await ensurePlatformViews(graphql, { platforms, personPlatformFieldId: personPlatformFieldOf(objects) }),
  };
};

const personPlatformFieldOf = (objects: Awaited<ReturnType<typeof loadObjectRows>>): string | null =>
  objects.find((object) => object.nameSingular === 'person')?.fields.find((field) => field.name === 'platform')?.id ?? null;

/** The notes of what each chat label does, written on the labels (#282: after creating them from the Home). */
export const arrangeLabelNotes = async (): Promise<{ noted: number }> => ({ noted: await noteLabels(graphql, await activePlatforms()) });

/**
 * Only the views per platform: the owner's «Create the views» on their Home
 * (#240). With their token — a shared view takes the VIEWS permission, which
 * the Owner role has — and nothing else of Arrange pages, which is the admin's.
 */
export const arrangePlatformViews = async (): Promise<{ created: number; skipped: number; renamed: number }> => {
  const objects = await loadObjectRows(graphql);

  return ensurePlatformViews(graphql, { platforms: await activePlatforms(), personPlatformFieldId: personPlatformFieldOf(objects) });
};

const deleteWorkflow = async (id: string): Promise<void> => {
  await graphql(`mutation($id: UUID!) { deleteWorkflow(id: $id) { id } }`, { id });
};

/** Every workflow whose name carries the app's prefix: the catalog's, plus whatever an older catalog left behind. */
const listPrefixed = async (): Promise<WorkflowRow[]> => {
  const data = await graphql<{ workflows: { edges: { node: WorkflowRow }[] } }>(
    `query($prefix: String!) { workflows(filter: { name: { startsWith: $prefix } }, first: 100) { edges { node { id name statuses } } } }`,
    { prefix: PREFIX },
  );

  return data.workflows.edges.map((edge) => edge.node);
};

/**
 * Delete every catalog workflow that exists and build it again from the
 * current catalog. The owner's edits and the run history of those workflows
 * are lost: that is what the confirmation in the panel is for. A workflow with
 * a loop is left exactly as it is (#139), and `keys` limits the run to those
 * workflows.
 */
export const reinstallAutomations = async (options: InstallOptions = {}): Promise<InstallReport> => {
  const functionIds = await logicFunctionIds();
  const { context, choices } = await readContext(options, functionIds);
  const specs = buildCatalog(context);
  const { build, keep, sweep } = planRebuild(specs, { keys: options.keys });
  const missing = functionNamesOf(build).filter((name) => !functionIds.has(name));

  if (missing.length > 0) {
    throw new Error(`These actions are not installed yet: ${missing.join(', ')}. Apply the app first.`);
  }

  const fieldIds = await fieldMetadataIds();
  const workflows: AutomationStatus[] = [];

  // A workflow of an older catalog (renamed or dropped since) would keep
  // firing against actions that no longer exist: everything under the app's
  // prefix goes, so the prefix is the app's namespace and not the owner's.
  // Not on a partial run: that one touches only the workflows it names.
  const names = new Set(specs.map((spec) => spec.name));

  for (const row of sweep ? await listPrefixed() : []) {
    if (names.has(row.name)) continue;

    await deleteWorkflow(row.id);
    workflows.push({ key: `removed:${row.id}`, name: row.name, purpose: 'Not in the current catalog: removed.', status: 'removed', workflowId: null });
  }

  // In catalog order, because the panel lists the report as it comes.
  for (const spec of specs) {
    if (!build.includes(spec)) {
      const row = await findWorkflow(spec.name);
      const kept = keep.includes(spec);

      workflows.push({
        key: spec.key,
        name: spec.name,
        purpose: spec.purpose, talks: talks(spec),
        status: kept && row ? 'kept' : statusOf(row),
        workflowId: row?.id ?? null,
        ...(kept ? { note: LOOP_NOTE } : {}),
      });
      continue;
    }

    try {
      // What cannot be built fails here, before the installed one is deleted.
      checkInputs(spec.steps, functionIds, fieldIds);

      // A name can exist more than once if someone duplicated a workflow by hand.
      for (let row = await findWorkflow(spec.name); row; row = await findWorkflow(spec.name)) {
        await deleteWorkflow(row.id);
      }

      const workflowId = await createWorkflow(spec, functionIds, fieldIds);

      workflows.push({ key: spec.key, name: spec.name, purpose: spec.purpose, talks: talks(spec), status: 'created', workflowId });
    } catch (caught) {
      workflows.push({
        key: spec.key,
        name: spec.name,
        purpose: spec.purpose, talks: talks(spec),
        status: 'failed',
        workflowId: null,
        error: caught instanceof Error ? caught.message : String(caught),
      });
    }
  }

  return { chatInstalled: context.chat !== null, choices, workflows, dashboards: await installDashboards(graphql), layouts: await arrangeLayouts(graphql) };
};
