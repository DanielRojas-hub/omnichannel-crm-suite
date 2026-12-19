import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  PAYMENTS_ON_PLATFORM_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PLATFORM_FIELD,
  PLATFORM_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `payment.platform`.
export default defineField({
  universalIdentifier: PAYMENTS_ON_PLATFORM_FIELD,
  objectUniversalIdentifier: PLATFORM_OBJECT,
  type: FieldType.RELATION,
  name: 'payments',
  label: 'Payments',
  icon: 'IconReceipt',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYMENT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYMENT_PLATFORM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
