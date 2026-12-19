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
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  VIEW_CUSTOMERS,
} from 'src/constants/universal-identifiers';

// The people the business calls customers: they have paid, and are live, up for
// renewal or lapsed (ACTIVE, RENEWAL, INACTIVE — handlers/stages.ts). The
// blocked ones have their own list, "Blocked".
// A view on the standard Person object: the name, the phones and emails, so the
// agent calls or writes from the list, and then the app's own fields. Twenty
// only shows the columns the view declares, the name included.
const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;

export default defineView({
  universalIdentifier: VIEW_CUSTOMERS,
  name: 'Customers',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconUserDollar',
  position: 10,
  fields: [
    { universalIdentifier: '556cf961-cfbe-5a31-ba50-39454db5a375', fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: 'd1de36b2-ad8c-53b0-a996-42682846ee5d', fieldMetadataUniversalIdentifier: PERSON.fields.phones.universalIdentifier, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: '957b3ba9-b393-5d62-a09e-8214d74c4530', fieldMetadataUniversalIdentifier: PERSON.fields.emails.universalIdentifier, position: 2, isVisible: true, size: 200 },
    { universalIdentifier: '10aa684a-ff32-53b2-97c2-4721608be884', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD, position: 3, isVisible: true, size: 150 },
    { universalIdentifier: 'f2a3a8fd-8e18-5a82-9b74-f548efb4bb29', fieldMetadataUniversalIdentifier: PERSON_PLATFORM_FIELD, position: 5, isVisible: true, size: 140 },
    { universalIdentifier: '2f9a6333-d378-54cb-8ffe-595742a8acc0', fieldMetadataUniversalIdentifier: PERSON_PRICE_TIER_FIELD, position: 6, isVisible: true, size: 130 },
    { universalIdentifier: '47669227-5ffc-5472-8e62-e9d0dbd70dd3', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_SINCE_FIELD, position: 7, isVisible: true, size: 150 },
    { universalIdentifier: '7cf454aa-c30e-5534-8a95-fd17b244f223', fieldMetadataUniversalIdentifier: SUBSCRIPTIONS_ON_PERSON_FIELD, position: 8, isVisible: true, size: 260 },
  ],
  filters: [
    { universalIdentifier: '53de6da2-f2f9-5044-b8bf-3338f36b6856', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['ACTIVE', 'RENEWAL', 'INACTIVE'] },
  ],
});
