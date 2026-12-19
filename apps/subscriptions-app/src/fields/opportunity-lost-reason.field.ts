import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { OPP_LOST_REASON_FIELD } from 'src/constants/universal-identifiers';

// Set when the card goes to LOST or CHURNED: by the agent, or by the sweep
// that closes what nobody answered.
export default defineField({
  universalIdentifier: OPP_LOST_REASON_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.SELECT,
  name: 'lostReason',
  label: 'Lost reason',
  icon: 'IconMoodSad',
  isNullable: true,
  options: [
    { id: 'f58462e6-73f9-5640-81a0-3ba662dc418e', value: 'PRICE', label: 'Price', position: 0, color: 'orange' },
    { id: '55a28b0c-ade8-5b0a-ae14-59c95d7ae2e9', value: 'NO_RESPONSE', label: 'No response', position: 1, color: 'gray' },
    { id: 'b30297f2-2285-55e4-984d-e3041c21d4fb', value: 'COMPETITOR', label: 'Competitor', position: 2, color: 'red' },
    { id: 'c74ea421-ae81-5907-b65d-b3ffd93fd123', value: 'OTHER', label: 'Other', position: 3, color: 'gray' },
  ],
});
