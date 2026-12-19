import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  PAYMENTS_ON_SUBSCRIPTION_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_SUBSCRIPTION_FIELD,
  SUBSCRIPTION_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `payment.subscription`.
export default defineField({
  universalIdentifier: PAYMENTS_ON_SUBSCRIPTION_FIELD,
  objectUniversalIdentifier:
    SUBSCRIPTION_OBJECT,
  type: FieldType.RELATION,
  name: 'payments',
  label: 'Payments',
  icon: 'IconReceipt',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYMENT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
