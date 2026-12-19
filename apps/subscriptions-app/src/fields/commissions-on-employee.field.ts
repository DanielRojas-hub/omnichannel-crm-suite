import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  COMMISSIONS_ON_EMPLOYEE_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_OBJECT,
  EMPLOYEE_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `commission.employee`.
export default defineField({
  universalIdentifier: COMMISSIONS_ON_EMPLOYEE_FIELD,
  objectUniversalIdentifier:
    EMPLOYEE_OBJECT,
  type: FieldType.RELATION,
  name: 'commissions',
  label: 'Commissions',
  icon: 'IconCoin',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: COMMISSION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
