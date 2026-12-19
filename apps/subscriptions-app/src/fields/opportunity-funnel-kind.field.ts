import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { OPP_FUNNEL_KIND_FIELD } from 'src/constants/universal-identifiers';

// Two funnels share the object: winning a new customer, and keeping one whose
// subscription is about to lapse. Each has its own stages and its own kanban.
export default defineField({
  universalIdentifier: OPP_FUNNEL_KIND_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.SELECT,
  name: 'funnelKind',
  label: 'Funnel',
  icon: 'IconRoute',
  defaultValue: "'ACQUISITION'",
  options: [
    { id: '0b3906c3-6ad8-57ef-aa8a-6ac3f6ea23b3', value: 'ACQUISITION', label: 'Acquisition', position: 0, color: 'blue' },
    { id: '364a49ee-bbaa-5d8c-8621-46f438f3b421', value: 'RENEWAL', label: 'Renewal', position: 1, color: 'sky' },
  ],
});
