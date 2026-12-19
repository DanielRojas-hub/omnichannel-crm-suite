import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  PAYOUTS_PAID_ON_MEMBER_FIELD,
  PAYOUT_OBJECT,
  PAYOUT_PAID_BY_FIELD,
} from 'src/constants/universal-identifiers';

// Inverse side of `payout.paidBy`.
export default defineField({
  universalIdentifier: PAYOUTS_PAID_ON_MEMBER_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'payoutsPaid',
  label: 'Payouts made',
  description:
    'Payout runs this member executed as the owner.',
  icon: 'IconCash',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYOUT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYOUT_PAID_BY_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
