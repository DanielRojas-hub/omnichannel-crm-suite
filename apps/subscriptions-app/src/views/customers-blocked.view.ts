import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PERSON_CUSTOMER_SINCE_FIELD,
  PERSON_CUSTOMER_STATUS_FIELD,
  PERSON_PRICE_TIER_FIELD,
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  VIEW_CUSTOMERS_BLOCKED,
} from 'src/constants/universal-identifiers';

// The customers blocked by hand: the ones not to sell to again. They are also in
// "Customers"; this list answers "who is blocked?" without a filter. Twenty only
// shows the columns the view declares, the name included.
const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;

export default defineView({
  universalIdentifier: VIEW_CUSTOMERS_BLOCKED,
  name: 'Blocked',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconBan',
  position: 12,
  fields: [
    { universalIdentifier: 'a2c5f9b7-5ace-5018-bbc2-a5641f8fa629', fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: 'cbf9778f-3ef5-5a3c-9012-535f16fffa09', fieldMetadataUniversalIdentifier: PERSON.fields.phones.universalIdentifier, position: 1, isVisible: true, size: 160 },
    { universalIdentifier: '90e69258-690a-572d-a298-eabde5ac5790', fieldMetadataUniversalIdentifier: PERSON.fields.emails.universalIdentifier, position: 2, isVisible: true, size: 200 },
    { universalIdentifier: '1e017be6-9bbe-53f4-884a-53ead5efb1f3', fieldMetadataUniversalIdentifier: PERSON_PRICE_TIER_FIELD, position: 3, isVisible: true, size: 130 },
    { universalIdentifier: '39b6dcee-8199-52e3-bdb1-c80d8b90c774', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_SINCE_FIELD, position: 4, isVisible: true, size: 150 },
    { universalIdentifier: 'c585b265-473c-50ef-a617-95d135692289', fieldMetadataUniversalIdentifier: SUBSCRIPTIONS_ON_PERSON_FIELD, position: 5, isVisible: true, size: 260 },
  ],
  filters: [
    { universalIdentifier: '8b4c10bc-8335-51ff-9660-d398637aad80', fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['BLOCKED'] },
  ],
});
