import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  PAYOUTS_ON_TEAM_FIELD,
  PAYOUT_OBJECT,
  PAYOUT_TEAM_FIELD,
  TEAM_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `payout.team`.
export default defineField({
  universalIdentifier: PAYOUTS_ON_TEAM_FIELD,
  objectUniversalIdentifier:
    TEAM_OBJECT,
  type: FieldType.RELATION,
  name: 'payouts',
  label: 'Payouts',
  icon: 'IconCash',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYOUT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYOUT_TEAM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
