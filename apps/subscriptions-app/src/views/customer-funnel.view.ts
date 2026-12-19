import {
  AggregateOperations,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PERSON_CUSTOMER_STATUS_FIELD,
  PERSON_PLATFORM_FIELD,
  PERSON_QUOTED_AMOUNT_FIELD,
  PERSON_QUOTED_PACKAGE_FIELD,
  PERSON_STAGE_CHANGED_AT_FIELD,
  VIEW_CUSTOMER_FUNNEL,
} from 'src/constants/universal-identifiers';

// The customer funnel of the whole team, one column per stage: from the first
// message to the last renewal (handlers/stages.ts). Each card is a person, with
// where they buy, what was quoted and since when they sit in the column. Lost and Blocked are hidden columns; the lost ones have
// their own list. The columns count people.
const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;

export default defineView({
  universalIdentifier: VIEW_CUSTOMER_FUNNEL,
  name: 'Customer funnel',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  type: ViewType.KANBAN,
  icon: 'IconLayoutKanban',
  position: 13,
  mainGroupByFieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD,
  kanbanAggregateOperation: AggregateOperations.COUNT,
  fields: [
    { universalIdentifier: 'aa5ae2b5-862b-5309-9852-708b3f292380', fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: '842e5471-e695-52f7-a5d2-2f26f3bf4158', fieldMetadataUniversalIdentifier: PERSON.fields.phones.universalIdentifier, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: '78f4a100-6da4-56d3-891d-8799274ee6ad', fieldMetadataUniversalIdentifier: PERSON_PLATFORM_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '30177fa2-fbfd-58f0-a4b3-31838a1d635c', fieldMetadataUniversalIdentifier: PERSON_QUOTED_PACKAGE_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: '2c7dd2f7-23b6-5b0c-b1c9-be6d5324ea3e', fieldMetadataUniversalIdentifier: PERSON_QUOTED_AMOUNT_FIELD, position: 5, isVisible: true, size: 120 },
    { universalIdentifier: '0a1f4bba-3a68-5c83-862a-705c0bc4e971', fieldMetadataUniversalIdentifier: PERSON_STAGE_CHANGED_AT_FIELD, position: 6, isVisible: true, size: 150 },
  ],
  groups: [
    { universalIdentifier: '52924158-21f6-5cd6-98ac-7498c7f6475c', fieldValue: 'LEAD', position: 0, isVisible: true },
    { universalIdentifier: 'c2abb7f4-7291-5382-a6e7-27e852840362', fieldValue: 'QUOTED', position: 1, isVisible: true },
    { universalIdentifier: '9827cf18-0ac2-52e7-8733-7ac19aa10193', fieldValue: 'TRIAL', position: 2, isVisible: true },
    { universalIdentifier: '90f738a2-29b6-53df-a441-e43247ae7f9d', fieldValue: 'ACTIVE', position: 3, isVisible: true },
    { universalIdentifier: '5468d076-cf33-554d-8d49-903455dde51a', fieldValue: 'RENEWAL', position: 4, isVisible: true },
    { universalIdentifier: '15fb09ae-8cc3-5ed6-8f57-e1287c2f75fb', fieldValue: 'INACTIVE', position: 5, isVisible: true },
    { universalIdentifier: 'affd0c11-5ea2-5900-bf30-55247e731bb9', fieldValue: 'LOST', position: 6, isVisible: false },
    { universalIdentifier: 'e860e655-6bc5-5eba-ab2a-a8eaf19f03fe', fieldValue: 'BLOCKED', position: 7, isVisible: false },
  ],
});
