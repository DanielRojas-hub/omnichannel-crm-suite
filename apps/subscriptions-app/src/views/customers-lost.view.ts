import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PERSON_CUSTOMER_STATUS_FIELD,
  PERSON_LOST_REASON_FIELD,
  PERSON_PLATFORM_FIELD,
  PERSON_STAGE_CHANGED_AT_FIELD,
  VIEW_CUSTOMERS_LOST,
} from 'src/constants/universal-identifiers';

// The leads that went nowhere, with the reason: the column the funnel hides.
// A lost lead who writes again comes back as a lead by itself.
const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;

export default defineView({
  universalIdentifier: VIEW_CUSTOMERS_LOST,
  name: 'Lost leads',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconMoodSad',
  position: 15,
  fields: [
    { universalIdentifier: '52174a63-0bba-5361-a78b-941d59c22a42', fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: '44a41d66-a6f4-518e-b8e6-4e8fac4184f6', fieldMetadataUniversalIdentifier: PERSON.fields.phones.universalIdentifier, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: '194c2de8-c194-5273-b769-89ff68d527dd', fieldMetadataUniversalIdentifier: PERSON.fields.emails.universalIdentifier, position: 2, isVisible: true, size: 200 },
    { universalIdentifier: 'e8b38255-9dc7-5400-a6ca-7da1591f3615', fieldMetadataUniversalIdentifier: PERSON_LOST_REASON_FIELD, position: 3, isVisible: true, size: 150 },
    { universalIdentifier: '0c47b57b-dfb2-5e2d-895d-1128685b502e', fieldMetadataUniversalIdentifier: PERSON_PLATFORM_FIELD, position: 5, isVisible: true, size: 140 },
    { universalIdentifier: 'fefff723-cac6-566a-9a4d-37385695dc11', fieldMetadataUniversalIdentifier: PERSON_STAGE_CHANGED_AT_FIELD, position: 6, isVisible: true, size: 150 },
  ],
  filters: [
    { universalIdentifier: 'd21518c9-4fd1-59d7-a8fc-387296e6408a', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['LOST'] },
  ],
});
