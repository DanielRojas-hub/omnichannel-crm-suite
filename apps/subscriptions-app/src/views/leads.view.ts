import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PERSON_CUSTOMER_SINCE_FIELD,
  PERSON_CUSTOMER_STATUS_FIELD,
  PERSON_PLATFORM_FIELD,
  PERSON_PRICE_TIER_FIELD,
  PERSON_QUOTED_PACKAGE_FIELD,
  PERSON_STAGE_CHANGED_AT_FIELD,
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  VIEW_LEADS,
} from 'src/constants/universal-identifiers';

// People still being won: they wrote or were added by hand, were quoted or are
// on trial, and have not paid yet (LEAD, QUOTED, TRIAL — handlers/stages.ts).
// A view on the standard Person object: the name, the phones and emails, so the
// agent calls or writes from the list, and then the app's own fields. Twenty
// only shows the columns the view declares, the name included.
const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;

export default defineView({
  universalIdentifier: VIEW_LEADS,
  name: 'Leads',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconUserQuestion',
  position: 11,
  fields: [
    { universalIdentifier: 'cff1b20e-fac0-5b38-9d42-bc244a0764dd', fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: '712e2749-7943-5b00-a2dd-c4f44c7dc320', fieldMetadataUniversalIdentifier: PERSON.fields.phones.universalIdentifier, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: '1c23e02e-4ba5-5f9a-84b0-f890e8256444', fieldMetadataUniversalIdentifier: PERSON.fields.emails.universalIdentifier, position: 2, isVisible: true, size: 200 },
    { universalIdentifier: 'd6e03350-6185-5640-84ca-8daedc7fc80d', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD, position: 3, isVisible: true, size: 150 },
    { universalIdentifier: 'a3939014-af08-5346-b684-34ce8e61aa16', fieldMetadataUniversalIdentifier: PERSON_PLATFORM_FIELD, position: 5, isVisible: true, size: 140 },
    { universalIdentifier: '8f6a6890-ca78-5f88-87fd-924c6f9ef1ef', fieldMetadataUniversalIdentifier: PERSON_QUOTED_PACKAGE_FIELD, position: 6, isVisible: true, size: 160 },
    { universalIdentifier: '5131c098-1f36-5c8d-a4ab-b69ae90fe05a', fieldMetadataUniversalIdentifier: PERSON_STAGE_CHANGED_AT_FIELD, position: 7, isVisible: true, size: 150 },
    { universalIdentifier: 'c064c628-e387-5c4f-9b22-6bf598a0924d', fieldMetadataUniversalIdentifier: PERSON_PRICE_TIER_FIELD, position: 8, isVisible: true, size: 130 },
    { universalIdentifier: '27728b6b-81bc-54c2-a45d-2a19b82fd5d2', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_SINCE_FIELD, position: 9, isVisible: true, size: 150 },
    { universalIdentifier: 'c437682f-5d95-547a-930f-39430ae742c9', fieldMetadataUniversalIdentifier: SUBSCRIPTIONS_ON_PERSON_FIELD, position: 10, isVisible: true, size: 260 },
  ],
  filters: [
    { universalIdentifier: '91e5f480-8749-5715-a9e5-ef9ca8434b27', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['LEAD', 'QUOTED', 'TRIAL'] },
  ],
});
