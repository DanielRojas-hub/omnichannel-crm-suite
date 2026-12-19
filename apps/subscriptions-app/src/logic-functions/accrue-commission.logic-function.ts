import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_ACCRUE_COMMISSION, PAYMENT_OBJECT } from 'src/constants/universal-identifiers';
import { accrueCommission } from 'src/logic-functions/handlers/accrue-commission';
import { orThrow } from 'src/logic-functions/handlers/fail-loudly';
import { asId, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// Step 2 of "Payment received": the team earns its share.
//
// No HTTP route (#226). Called by hand it gave the sale to whoever called it,
// the owner who wanted to recover a commission included. A sale without
// commission is registered again by setting its "Registered by"
// (commission-follow-method), in that employee's name.
const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput<{ payment?: unknown; paymentId?: unknown }>(payload);
  const paymentId = asId(input.payment) ?? asId(input.paymentId);

  if (!paymentId) throw new Error('payment is required');

  const { defaultCommissionRate, commissionMethods, currencyCode, ownerEmail } = settings();

  const result = await accrueCommission(new CoreApiClient(), {
    paymentId,
    workspaceMemberId: memberOf(context),
    defaultRate: defaultCommissionRate,
    defaultMethods: commissionMethods,
    currencyCode,
    ownerEmail,
  });

  // Same reason as in apply-payment: only a throw paints the step red. Here it
  // is safe to be loud because the step runs with `continueOnFailure`, so the
  // run goes on. The run stays green all the same: what the owner sees is the
  // payment, which says why it has no commission (commission-issue.ts).
  return orThrow(result, 'the commission could not be registered');
};

export default defineLogicFunction({
  universalIdentifier: FN_ACCRUE_COMMISSION,
  name: 'accrue-commission',
  description:
    "Registers the commission of a confirmed payment for the selling employee's team, when its method earns one (the platform's list, else COMMISSION_METHODS: card and PayPal): the platform's rate, or the workspace default. One commission per payment, guaranteed by a unique index.",
  timeoutSeconds: 60,
  workflowActionTriggerSettings: {
    label: 'Register commission',
    icon: 'IconCoin',
    inputSchema: [
      {
        type: 'object',
        properties: {
          payment: { type: 'record', objectUniversalIdentifier: PAYMENT_OBJECT, label: 'Payment' },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          alreadyRegistered: { type: 'boolean', label: 'Was already registered' },
          error: { type: 'string', label: 'Error' },
          warning: { type: 'string', label: 'Warning' },
          commissionId: { type: 'string', label: 'Commission id' },
          amount: {
            type: 'object',
            label: 'Amount',
            properties: {
              amountMicros: { type: 'number', label: 'Amount (micros)' },
              currencyCode: { type: 'string', label: 'Currency' },
            },
          },
          rate: { type: 'number', label: 'Rate (%)' },
          employeeName: { type: 'string', label: 'Employee' },
          teamId: { type: 'string', label: 'Team id' },
          teamName: { type: 'string', label: 'Team' },
        },
      },
    ],
  },
  handler,
});
