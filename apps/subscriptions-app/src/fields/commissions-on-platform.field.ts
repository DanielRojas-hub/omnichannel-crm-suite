import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  COMMISSIONS_ON_PLATFORM_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PLATFORM_FIELD,
  PLATFORM_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `commission.platform`.
export default defineField({
  universalIdentifier: COMMISSIONS_ON_PLATFORM_FIELD,
  objectUniversalIdentifier: PLATFORM_OBJECT,
  type: FieldType.RELATION,
  name: 'commissions',
  label: 'Commissions',
  icon: 'IconCoin',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: COMMISSION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: COMMISSION_PLATFORM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
