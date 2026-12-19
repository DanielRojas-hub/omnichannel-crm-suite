import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';
import { PERSON_CUSTOMER_STATUS_FIELD } from 'src/constants/universal-identifiers';

// Where this person stands with the business: the customer funnel, from the
// first message to the last renewal (handlers/stages.ts). The workspace only
// holds customers and people about to become one, so the funnel lives on
// Person and not on a separate object: the chat links conversations to the
// same record.
//
// LEAD by default: the chat creates nothing, but an agent who adds a person by
// hand is adding a prospect. LOST and BLOCKED are columns the kanban hides.
//
// The labels carry both languages because Twenty does not translate the
// options of a SELECT (tests/unit/stage-options.test.ts keeps them in step).
// The ids of the first four options are the original ones: the values in the
// database stay as they are.
export default defineField({
  universalIdentifier: PERSON_CUSTOMER_STATUS_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.SELECT,
  name: 'customerStatus',
  label: 'Customer status',
  description:
    'The customer funnel: Lead, Quoted, On trial, Active, Renewal due, Inactive; Lost for a lead that went nowhere; Blocked, by hand only.',
  icon: 'IconProgress',
  defaultValue: "'LEAD'",
  options: [
    { id: 'e47a054d-3b69-5ed6-bb15-43b073d261ec', value: 'LEAD', label: 'Lead', position: 0, color: 'gray' },
    { id: '38f652d5-8b95-5789-a8e2-9c66082d36ac', value: 'QUOTED', label: 'Cotizado · Quoted', position: 1, color: 'blue' },
    { id: 'be52ea3a-2ce5-59ae-96a1-5a3104577e51', value: 'TRIAL', label: 'En prueba · On trial', position: 2, color: 'purple' },
    { id: 'f5bc2bb5-c87e-59eb-be12-173d25b1ff10', value: 'ACTIVE', label: 'Activo · Active', position: 3, color: 'green' },
    { id: '8ad3a82a-cdf5-57c6-a93a-b78c350acf3b', value: 'RENEWAL', label: 'Por renovar · Renewal due', position: 4, color: 'yellow' },
    { id: '8d61d8d2-76a8-5d6b-9e44-db2a259f750a', value: 'INACTIVE', label: 'Inactivo · Inactive', position: 5, color: 'orange' },
    { id: 'bf47c093-db58-5c4e-a770-b61d710fd633', value: 'LOST', label: 'Perdido · Lost', position: 6, color: 'pink' },
    { id: '28936454-f3d3-57c2-a248-938fd4e6dd65', value: 'BLOCKED', label: 'Bloqueado · Blocked', position: 7, color: 'red' },
  ],
});
