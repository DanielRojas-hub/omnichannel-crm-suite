import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  EMPLOYEE_OBJECT,
  PAYOUTS_ON_EMPLOYEE_FIELD,
  PAYOUT_EMPLOYEE_FIELD,
  PAYOUT_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `payout.employee`.
export default defineField({
  universalIdentifier: PAYOUTS_ON_EMPLOYEE_FIELD,
  objectUniversalIdentifier:
    EMPLOYEE_OBJECT,
  type: FieldType.RELATION,
  name: 'payouts',
  label: 'Payouts',
  icon: 'IconCash',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYOUT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYOUT_EMPLOYEE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
