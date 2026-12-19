import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { CHAT_CONVERSATION_OBJECT, FN_CREATE_TASK, SUBSCRIPTION_OBJECT } from 'src/constants/universal-identifiers';
import { asId, asString, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { required } from 'src/logic-functions/handlers/messages';
import { type Client, loadSubscription } from 'src/logic-functions/handlers/records';
import { createTaskOnce, pickAssignee } from 'src/logic-functions/handlers/tasks';

// "Create follow-up task": a Twenty task with its targets. Assigned to the
// member named in the input; else, with `assignTo: 'caller'`, to whoever
// pressed the button — the agent's own follow-up sends that, so the task lands
// in their "My tasks"; else to nobody: the platform's team, whose agents see it
// on their Home and one of them takes it (#312). The workflows that leave
// tasks ("Win back") keep that last rule. The no-code CREATE_RECORD step
// cannot do this: `taskTarget` is a system object it does not list.
//
// An opportunity is still accepted, from the workflows and forms written
// before the funnel moved to the customer: its person counts as the
// customer, as long as the Opportunity object is active.
//
// A Chat conversation too (2026-09-26): the follow-up left from its customer
// card is linked to it as well, so it shows in the conversation's Tasks tab.

type OpportunityLink = { pointOfContactId: string | null };

const loadOpportunityLink = async (client: Client, id: string): Promise<OpportunityLink | null> => {
  const result = await client.query({
    opportunities: { __args: { filter: { id: { eq: id } }, first: 1 }, edges: { node: { pointOfContactId: true } } },
  });

  return (result as { opportunities?: { edges?: { node: OpportunityLink }[] } }).opportunities?.edges?.[0]?.node ?? null;
};

const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput(payload);
  const title = asString(input.title);

  if (!title) return required('title is required');

  const client = new CoreApiClient();
  const opportunityId = asId(input.opportunity) ?? asId(input.opportunityId);
  const subscriptionId = asId(input.subscription) ?? asId(input.subscriptionId);
  const conversationId = asId(input.conversation) ?? asId(input.conversationId);
  const [subscription, opportunity] = await Promise.all([
    subscriptionId ? loadSubscription(client, subscriptionId) : Promise.resolve(null),
    opportunityId ? loadOpportunityLink(client, opportunityId) : Promise.resolve(null),
  ]);
  const personId = asId(input.person) ?? asId(input.personId) ?? subscription?.personId ?? opportunity?.pointOfContactId ?? null;
  const assigneeId = pickAssignee({
    explicit: asId(input.assignee) ?? asId(input.assigneeId),
    assignTo: asString(input.assignTo) === 'caller' ? 'caller' : 'team',
    callerMemberId: memberOf(context),
  });
  const result = await createTaskOnce(client, {
    title,
    body: asString(input.body),
    dueAt: asString(input.dueAt),
    assigneeId,
    targets: { personId, opportunityId, subscriptionId, conversationId },
  });

  return { ...result, assigneeId };
};

export default defineLogicFunction({
  universalIdentifier: FN_CREATE_TASK,
  name: 'create-task',
  description:
    "Creates a task linked to a person and/or a subscription, and to a Chat conversation when one is given. Assigned to the member named, to the caller when assignTo is 'caller', else to nobody: the platform's team, on whose Home it shows. Idempotent by title while the task is open.",
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/create-task',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Create follow-up task',
    icon: 'IconCheckbox',
    inputSchema: [
      {
        type: 'object',
        properties: {
          title: { type: 'string', label: 'Title' },
          body: { type: 'string', label: 'Details', multiline: true },
          dueAt: { type: 'string', label: 'Due at (ISO date, optional)' },
          person: {
            type: 'record',
            objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
            label: 'Person (optional)',
          },
          subscription: { type: 'record', objectUniversalIdentifier: SUBSCRIPTION_OBJECT, label: 'Subscription (optional)' },
          conversation: { type: 'record', objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT, label: 'Conversation (optional)' },
          assignee: {
            type: 'record',
            objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
            label: 'Assignee (optional)',
          },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          error: { type: 'string', label: 'Error' },
          created: { type: 'boolean', label: 'Created (false if one was open already)' },
          taskId: { type: 'string', label: 'Task id' },
          assigneeId: { type: 'string', label: 'Assignee id' },
        },
      },
    ],
  },
  handler,
});
