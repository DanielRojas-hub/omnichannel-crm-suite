import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type StepSpec, type TriggerSpec, buildCatalog, selectValue, stableId, stepFilterInput } from 'src/logic-functions/handlers/automations/catalog';
import {
  CAN_REBUILD_LOOPS,
  choicesFromWorkflows,
  formFieldJson,
  hasLoop,
  iteratorPatchInput,
  loopConnection,
  planRebuild,
  resolveChoices,
  searchInput,
  settingsInputOf,
  triggerJson,
} from 'src/logic-functions/handlers/automations/install';

// The JSON the installer hands to Twenty. The shapes come from the pinned
// server (`database-event-trigger-schema.ts`, `cron-trigger-schema.ts`,
// `workflow-filter-action-settings.type.ts`): a wrong key here is a workflow
// that activates and never fires.
describe('installer JSON', () => {
  test('a database-event trigger carries the watched fields and a pre-run filter', () => {
    const json = triggerJson(
      {
        type: 'DATABASE_EVENT',
        name: 'Subscription expired',
        eventName: 'subscription.updated',
        fields: ['status'],
        filter: [{ path: '{{trigger.properties.after.status}}', type: 'SELECT', operand: 'IS', value: selectValue('EXPIRED') }],
      },
      'expired',
    ) as { settings: Record<string, any> };

    assert.deepEqual(json.settings.fields, ['status']);
    assert.equal(json.settings.filter.stepFilterGroups[0].logicalOperator, 'AND');
    assert.deepEqual(
      json.settings.filter.stepFilters.map((f: any) => [f.type, f.stepOutputKey, f.operand, f.value, f.stepFilterGroupId === json.settings.filter.stepFilterGroups[0].id]),
      [['SELECT', '{{trigger.properties.after.status}}', 'IS', '["EXPIRED"]', true]],
    );
  });

  test('a trigger without fields or filter does not emit the keys at all', () => {
    const json = triggerJson({ type: 'DATABASE_EVENT', name: 'x', eventName: 'payment.created' }) as { settings: Record<string, unknown> };

    assert.equal('fields' in json.settings, false);
    assert.equal('filter' in json.settings, false);
  });

  test('a SELECT condition names its field so the editor can label the option; the others do not', () => {
    const json = triggerJson(
      {
        type: 'DATABASE_EVENT',
        name: 'Subscription expired',
        eventName: 'subscription.updated',
        fields: ['status'],
        filter: [
          { path: '{{trigger.properties.after.status}}', type: 'SELECT', operand: 'IS', value: selectValue('EXPIRED') },
          { path: '{{trigger.properties.after.isTrial}}', type: 'BOOLEAN', operand: 'IS', value: 'true' },
        ],
      },
      'trial-ended',
      new Map([
        ['subscription.status', 'field-status'],
        ['subscription.isTrial', 'field-trial'],
      ]),
    ) as { settings: Record<string, any> };

    assert.deepEqual(
      json.settings.filter.stepFilters.map((f: any) => f.fieldMetadataId),
      ['field-status', undefined],
    );
  });

  test('without the ids the condition is written as before; a `before` value gets its label too', () => {
    const trigger: TriggerSpec = {
      type: 'DATABASE_EVENT',
      name: 'Person became a customer',
      eventName: 'person.updated',
      filter: [{ path: '{{trigger.properties.before.customerStatus}}', type: 'SELECT', operand: 'IS', value: selectValue('LEAD') }],
    };
    const bare = triggerJson(trigger, 'welcome') as { settings: Record<string, any> };
    const labelled = triggerJson(trigger, 'welcome', new Map([['person.customerStatus', 'field-status']])) as { settings: Record<string, any> };

    assert.equal('fieldMetadataId' in bare.settings.filter.stepFilters[0], false);
    assert.equal(labelled.settings.filter.stepFilters[0].fieldMetadataId, 'field-status');
    assert.deepEqual(
      { ...labelled.settings.filter.stepFilters[0], fieldMetadataId: undefined },
      { ...bare.settings.filter.stepFilters[0], fieldMetadataId: undefined },
      'nothing the run reads changes',
    );
  });

  test('a cron runs by the minute, by the day, or on a raw pattern', () => {
    assert.deepEqual((triggerJson({ type: 'CRON', name: 'x', everyMinutes: 5 }) as any).settings, {
      type: 'MINUTES',
      schedule: { minute: 5 },
      outputSchema: {},
    });
    assert.deepEqual((triggerJson({ type: 'CRON', name: 'x', pattern: '0 8 1 * *' }) as any).settings, {
      type: 'CUSTOM',
      pattern: '0 8 1 * *',
      outputSchema: {},
    });
    assert.deepEqual((triggerJson({ type: 'CRON', name: 'x', hour: 9, minute: 0 }) as any).settings, {
      type: 'DAYS',
      schedule: { day: 1, hour: 9, minute: 0 },
      outputSchema: {},
    });
  });

  test('a filter step becomes the FILTER input, with ids that survive a reinstall', () => {
    const step: StepSpec = {
      kind: 'filter',
      key: 'welcome/only-first',
      name: 'Only when they become a customer',
      filters: [
        { path: '{{trigger.properties.after.customerStatus}}', type: 'SELECT', operand: 'IS', value: selectValue('ACTIVE') },
        { path: '{{trigger.properties.before.customerStatus}}', type: 'SELECT', operand: 'IS_NOT', value: selectValue('ACTIVE') },
      ],
    };
    const input = settingsInputOf(step, new Map()) as ReturnType<typeof stepFilterInput>;

    assert.equal(input.stepFilters.length, 2);
    assert.deepEqual(input.stepFilters.map((f) => f.positionInStepFilterGroup), [0, 1]);
    assert.equal(input.stepFilters[0].id, stableId('welcome/only-first/filter/0'));
    assert.deepEqual(settingsInputOf(step, new Map()), input, 'deterministic');
  });

  test('IS_EMPTY needs no value', () => {
    const input = stepFilterInput('k', [{ path: '{{trigger.properties.after.personId}}', type: 'UUID', operand: 'IS_NOT_EMPTY' }]);

    assert.equal(input.stepFilters[0].value, '');
  });
});

// The Search Records the reminder loops walk: the shape the editor stores
// (`WorkflowEditActionFindRecords.tsx`) and the run reads
// (`find-records.workflow-action.ts`).
describe('search', () => {
  const step: Extract<StepSpec, { kind: 'search' }> = {
    kind: 'search',
    key: 'expiring/search',
    name: 'Search subscriptions',
    objectName: 'subscription',
    ids: '{{find.subscriptionIds}}',
    sortBy: 'expiresAt',
  };
  const fieldIds = new Map([
    ['subscription.id', 'field-id'],
    ['subscription.expiresAt', 'field-expires'],
  ]);

  test('the subscriptions whose id is in the list, in the order the action listed them', () => {
    const input = searchInput(step, fieldIds) as Record<string, any>;
    const [group] = input.filter.recordFilterGroups;
    const [filter] = input.filter.recordFilters;

    assert.equal(input.objectName, 'subscription');
    assert.equal(input.limit, 200, 'the editor defaults to 1');
    assert.deepEqual(group, { id: stableId('expiring/search/filter-group'), logicalOperator: 'AND' });
    assert.deepEqual(
      [filter.fieldMetadataId, filter.type, filter.operand, filter.value, filter.recordFilterGroupId],
      ['field-id', 'UUID', 'IS', '{{find.subscriptionIds}}', group.id],
      'in the root group: the editor shows no other filter',
    );
    assert.deepEqual(input.orderBy.gqlOperationOrderBy, [{ expiresAt: 'AscNullsLast' }]);
    assert.deepEqual(
      input.orderBy.recordSorts.map((sort: any) => [sort.fieldMetadataId, sort.direction]),
      [['field-expires', 'ASC']],
    );
    assert.deepEqual(settingsInputOf(step, new Map(), fieldIds), input, 'what the installer writes');
  });

  test('without the id field there is no search: an empty group returns every subscription', () => {
    assert.throws(() => searchInput(step, new Map()), /subscription\.id/);
  });
});

// A form field the agent picks from the options of an existing field, and
// the text field it was.
describe('form dropdowns', () => {
  const method = {
    name: 'method',
    label: 'Payment method',
    type: 'SELECT',
    field: 'payment.method',
    textLabel: 'Payment method (PAYPAL, ZELLE, CARD, CASH, TRANSFER, OTHER)',
    placeholder: 'ZELLE',
  } as const;

  test('tied to the field whose options it offers, the way the editor ties it', () => {
    assert.deepEqual(formFieldJson('enroll/form', method, new Map([['payment.method', 'field-method']])), {
      id: stableId('enroll/form/method'),
      name: 'method',
      label: 'Payment method',
      type: 'SELECT',
      settings: { selectType: 'EXISTING_FIELD', selectedFieldId: 'field-method' },
    });
  });

  test('without that field it stays the text field, under the same name', () => {
    assert.deepEqual(formFieldJson('enroll/form', method, new Map()), {
      id: stableId('enroll/form/method'),
      name: 'method',
      label: 'Payment method (PAYPAL, ZELLE, CARD, CASH, TRANSFER, OTHER)',
      type: 'TEXT',
      placeholder: 'ZELLE',
    });
  });

  test('the other fields are written as before', () => {
    const record = { name: 'pricePackage', label: 'Package', type: 'RECORD', objectName: 'pricePackage', placeholder: 'Select a package' } as const;

    assert.deepEqual(formFieldJson('quote-sent/form', record, new Map()), {
      id: stableId('quote-sent/form/pricePackage'),
      name: 'pricePackage',
      label: 'Package',
      type: 'RECORD',
      placeholder: 'Select a package',
      settings: { objectName: 'pricePackage' },
    });
  });
});

// A miniature of Twenty's graph edits — `insert-step.ts`, and deleting a step
// relinks its parent to its children — and of how the executor decides what
// runs inside a loop (`get-all-step-ids-in-loop.util.ts`: from the loop's
// first steps, following `nextStepIds`, up to the step that points back at
// the iterator).
describe('loops', () => {
  type Node = { next: string[]; loop?: string[] };

  const seeded = (): Map<string, Node> =>
    new Map([
      ['iterator', { next: [], loop: ['empty'] }],
      ['empty', { next: ['iterator'] }],
    ]);

  const insert = (graph: Map<string, Node>, id: string, parent: string, connection?: { nextStepId?: string; parentStepConnectionOptions?: unknown }) => {
    const nextStepId = connection?.nextStepId;
    const parentNode = graph.get(parent) as Node;

    if (connection?.parentStepConnectionOptions) {
      parentNode.loop = [...(parentNode.loop ?? []).filter((entry) => entry !== nextStepId), id];
    } else {
      parentNode.next = [...new Set([...parentNode.next.filter((entry) => entry !== nextStepId), id])];
    }
    graph.set(id, { next: nextStepId ? [nextStepId] : [] });
  };

  const remove = (graph: Map<string, Node>, id: string) => {
    const removed = graph.get(id) as Node;

    graph.delete(id);
    for (const node of graph.values()) {
      if (node.next.includes(id)) node.next = [...new Set([...node.next.filter((entry) => entry !== id), ...removed.next])];
    }
  };

  const inLoop = (graph: Map<string, Node>): string[] => {
    const seen: string[] = [];
    const walk = (ids: string[]) => {
      for (const id of ids) {
        if (seen.includes(id) || id === 'iterator') continue;
        seen.push(id);
        const node = graph.get(id);
        if (!node || node.next.includes('iterator')) continue;
        walk(node.next);
      }
    };

    walk(graph.get('iterator')?.loop ?? []);

    return seen;
  };

  test('every loop step lands inside the loop, in order, and the last one closes it', () => {
    const graph = seeded();
    let parent = 'iterator';

    for (const [index, id] of ['describe', 'remind', 'mark', 'renewal'].entries()) {
      insert(graph, id, parent, loopConnection(index, 'empty'));
      parent = id;
    }
    remove(graph, 'empty');

    assert.deepEqual(inLoop(graph), ['describe', 'remind', 'mark', 'renewal']);
    assert.deepEqual(graph.get('renewal')?.next, ['iterator']);
  });

  test('without `nextStepId` every step after the first hangs outside the loop (the installed bug)', () => {
    const graph = seeded();
    let parent = 'iterator';

    for (const [index, id] of ['remind', 'mark', 'renewal'].entries()) {
      insert(graph, id, parent, index === 0 ? loopConnection(0, 'empty') : undefined);
      parent = id;
    }
    remove(graph, 'empty');

    assert.deepEqual(inLoop(graph), ['remind']);
    assert.deepEqual(graph.get('remind')?.next, ['mark', 'iterator'], 'the graph the old installer left behind');
  });

  test('the iterator is patched with the loop start the server seeded, not with a step that does not exist yet (2.42)', () => {
    const ours = { items: '{{search.all}}', initialLoopStepIds: ['first-loop-step'], shouldContinueOnIterationFailure: true };

    assert.deepEqual(iteratorPatchInput(ours, { items: '', initialLoopStepIds: ['empty'] }), {
      items: '{{search.all}}',
      initialLoopStepIds: ['empty'],
      shouldContinueOnIterationFailure: true,
    });
    assert.deepEqual((iteratorPatchInput(ours, undefined) as { initialLoopStepIds: string[] }).initialLoopStepIds, []);
  });

  test('only the first step says it starts the loop', () => {
    assert.ok(loopConnection(0, 'empty').parentStepConnectionOptions);
    assert.equal('parentStepConnectionOptions' in loopConnection(1, 'empty'), false);
    assert.equal(loopConnection(3, 'empty').nextStepId, 'empty');
  });
});

describe('notification choices', () => {
  const step = (logicFunctionInput: Record<string, unknown>) => ({ settings: { input: { logicFunctionInput } } });
  const workflow = (name: string, versions: { status: string; steps: ReturnType<typeof step>[] }[]) => ({
    id: name,
    name: `Subscriptions · ${name}`,
    statuses: ['ACTIVE'],
    versions: { edges: versions.map((node) => ({ node })) },
  });

  test('are read back from the active version of the installed workflows', () => {
    const choices = choicesFromWorkflows([
      workflow('Payment received', [
        { status: 'ARCHIVED', steps: [step({ person: 'x', template: 'tpl-old' })] },
        { status: 'ACTIVE', steps: [step({ subscription: 'x' }), step({ person: 'x', template: 'tpl-pay', variable1: 'a' })] },
      ]),
      workflow('Subscription expiring soon', [{ status: 'ACTIVE', steps: [step({ person: 'x', template: 'tpl-remind' })] }]),
      workflow('Trial ended', [{ status: 'ACTIVE', steps: [step({ person: 'x', inbox: 'inbox-1', content: 'hi' })] }]),
    ]);

    assert.deepEqual(choices, { inboxId: 'inbox-1', paymentTemplateId: 'tpl-pay', reminderTemplateId: 'tpl-remind' });
  });

  test('a workflow without message steps leaves the choices empty', () => {
    assert.deepEqual(choicesFromWorkflows([workflow('Trial ended', [{ status: 'ACTIVE', steps: [step({ subscription: 'x' })] }])]), {
      inboxId: null,
      paymentTemplateId: null,
      reminderTemplateId: null,
    });
  });

  test('a key not sent keeps the installed choice; an empty one clears it', () => {
    const installed = { inboxId: 'inbox-1', paymentTemplateId: 'tpl-pay', reminderTemplateId: null };

    assert.deepEqual(resolveChoices({}, installed), installed);
    assert.deepEqual(resolveChoices({ inboxId: null, paymentTemplateId: 'tpl-2' }, installed), { inboxId: null, paymentTemplateId: 'tpl-2', reminderTemplateId: null });
  });
});

// Twenty 2.41 no sabía construir un bucle (#139): un Reinstall dejaba «Subscription
// expiring soon» y «Trial ending» sin su iterador. Twenty 2.42.6 trae el arreglo y
// el instalador vuelve a reconstruirlos; con el interruptor apagado, los deja
// como están instalados.
describe('what a reinstall may rebuild (#139)', () => {
  const withChat = { chat: { inboxId: null, paymentTemplate: null, reminderTemplate: null } };
  const keysOf = (specs: { key: string }[]) => specs.map((spec) => spec.key);
  const off = { canRebuildLoops: false };

  test('the switch is on: the pinned Twenty (2.42.6) builds loops again', () => {
    assert.equal(CAN_REBUILD_LOOPS, true);
    assert.deepEqual(planRebuild(buildCatalog(withChat)).keep, []);
  });

  test('switched off, the two workflows with a loop are kept; every other one is rebuilt', () => {
    const specs = buildCatalog({ chat: { inboxId: 'inbox-1', paymentTemplate: null, reminderTemplate: null } });
    const { build, keep, sweep } = planRebuild(specs, off);

    assert.deepEqual(keysOf(keep), ['expiring-soon', 'trial-ending']);
    assert.equal(build.length + keep.length, specs.length);
    assert.equal(build.some(hasLoop), false);
    assert.equal(sweep, true, 'a full reinstall still sweeps what an older catalog left');
  });

  test('with nothing to send from, "Trial ending" is not in the catalog at all (#242)', () => {
    const { keep } = planRebuild(buildCatalog(withChat), off);

    assert.deepEqual(keysOf(keep), ['expiring-soon']);
  });

  test('without Chat, "Trial ending" has no loop and is rebuilt', () => {
    const { keep } = planRebuild(buildCatalog({ chat: null }), off);

    assert.deepEqual(keysOf(keep), ['expiring-soon']);
  });

  test('keys narrow the run and turn the sweep off; switched off, a loop named in them is still kept', () => {
    const specs = buildCatalog(withChat);
    // Sin bandeja de avisos —lo de producción— «Welcome» ni siquiera existe.
    const { build, keep, sweep } = planRebuild(specs, { keys: ['payment-received', 'expiring-soon'], ...off });

    assert.deepEqual(keysOf(build), ['payment-received']);
    assert.deepEqual(keysOf(keep), ['expiring-soon']);
    assert.equal(sweep, false);
  });

  test('with the switch on, a reinstall by key rebuilds the loop it names, and only that', () => {
    const { build, keep, sweep } = planRebuild(buildCatalog(withChat), { keys: ['expiring-soon'] });

    assert.deepEqual(keysOf(build), ['expiring-soon']);
    assert.deepEqual(keep, []);
    assert.equal(sweep, false);
  });
});
