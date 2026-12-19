import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  EMPLOYEE_OBJECT,
  PAYMENTS_ON_EMPLOYEE_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `payment.employee`.
export default defineField({
  universalIdentifier: PAYMENTS_ON_EMPLOYEE_FIELD,
  objectUniversalIdentifier:
    EMPLOYEE_OBJECT,
  type: FieldType.RELATION,
  name: 'payments',
  label: 'Payments registered',
  icon: 'IconReceipt',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYMENT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYMENT_EMPLOYEE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
