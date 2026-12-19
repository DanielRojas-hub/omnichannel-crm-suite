import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  COMMISSIONS_ON_PAYMENT_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PAYMENT_FIELD,
  PAYMENT_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `commission.payment`.
export default defineField({
  universalIdentifier: COMMISSIONS_ON_PAYMENT_FIELD,
  objectUniversalIdentifier:
    PAYMENT_OBJECT,
  type: FieldType.RELATION,
  name: 'commissions',
  label: 'Commissions',
  description:
    'At most one: the unique index on the payment guarantees it.',
  icon: 'IconCoin',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: COMMISSION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: COMMISSION_PAYMENT_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
