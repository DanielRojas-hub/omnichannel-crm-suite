import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  COMMISSIONS_ON_TEAM_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_TEAM_FIELD,
  TEAM_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `commission.team`.
export default defineField({
  universalIdentifier: COMMISSIONS_ON_TEAM_FIELD,
  objectUniversalIdentifier:
    TEAM_OBJECT,
  type: FieldType.RELATION,
  name: 'commissions',
  label: 'Commissions',
  icon: 'IconCoin',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: COMMISSION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
