import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { FN_TEMPLATE_VALUES } from 'src/constants/universal-identifiers';
import { asId, asString, readInput } from 'src/logic-functions/handlers/input';
import { required } from 'src/logic-functions/handlers/messages';
import {
  fillByMeaning,
  knownValuesOf,
  loadCustomerFacts,
  positionalOrder,
} from 'src/logic-functions/handlers/template-values';

// The values of a WhatsApp template for a customer (2026-09-26): what the Chat
// inbox asks when an agent picks an approved template, so the message shows up
// already filled — the name, the service, the expiry date, the amount. The
// agent sees the whole message and can change any value before sending: this
// only reads, and sends nothing. How each slot is read, in
// handlers/template-values.ts.
//
// With the caller's role, as every route of the app: an agent reads what their
// role may read, and a person they may not see answers as unknown.
const MAX_VARIABLES = 20;

const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const personId = asId(input.person) ?? asId(input.personId);

  if (!personId) return required('person is required');

  const variableNames = (Array.isArray(input.variableNames) ? input.variableNames : [])
    .filter((name): name is string => typeof name === 'string' && name.trim() !== '')
    .slice(0, MAX_VARIABLES);

  if (variableNames.length === 0) return { ok: true, values: {} };

  const facts = await loadCustomerFacts(new CoreApiClient(), personId);

  if (!facts) return { ok: true, values: {} };

  const order = positionalOrder(asString(input.templateName) ?? '', asString(input.bodyText) ?? '');

  return { ok: true, values: fillByMeaning(variableNames, knownValuesOf(facts, new Date()), order) };
};

export default defineLogicFunction({
  universalIdentifier: FN_TEMPLATE_VALUES,
  name: 'template-values',
  description:
    'The values of a WhatsApp template for a customer, by variable name: the customer’s name, the service and expiry date of the subscription a renewal would pay, the days left, the last confirmed payment or else the quoted amount. Named variables are read by meaning; numbered ones in the order the template’s name suggests. Reads only; sends nothing.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/subscriptions/template-values',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  handler,
});
