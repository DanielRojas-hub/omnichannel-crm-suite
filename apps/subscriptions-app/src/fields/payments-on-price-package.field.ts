import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  PAYMENTS_ON_PACKAGE_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PACKAGE_FIELD,
  PRICE_PACKAGE_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `payment.pricePackage`.
export default defineField({
  universalIdentifier: PAYMENTS_ON_PACKAGE_FIELD,
  objectUniversalIdentifier:
    PRICE_PACKAGE_OBJECT,
  type: FieldType.RELATION,
  name: 'payments',
  label: 'Payments',
  icon: 'IconReceipt',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYMENT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYMENT_PACKAGE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
