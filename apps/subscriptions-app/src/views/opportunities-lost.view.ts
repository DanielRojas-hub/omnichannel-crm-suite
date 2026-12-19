import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  OPP_FUNNEL_KIND_FIELD,
  OPP_FUNNEL_STAGE_FIELD,
  OPP_LOST_REASON_FIELD,
  VIEW_OPPORTUNITIES_LOST,
} from 'src/constants/universal-identifiers';

// Lost sales and churned renewals with their reason, the most recent first:
// closing a card sets its close date (handlers/funnel.ts). The "My" boards hide
// these columns, so this is where they are found again.
const OPPORTUNITY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity;

export default defineView({
  universalIdentifier: VIEW_OPPORTUNITIES_LOST,
  name: 'Lost',
  objectUniversalIdentifier: OPPORTUNITY.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconThumbDown',
  position: 23,
  fields: [
    { universalIdentifier: 'b30af847-7552-5872-9496-848ac1a2c929', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.name.universalIdentifier, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '5bcea5ba-c5ff-5711-85f9-6d9c235ccaf8', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.pointOfContact.universalIdentifier, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '3528f9bc-0104-5875-8df4-8c53d87b9641', fieldMetadataUniversalIdentifier: OPP_FUNNEL_KIND_FIELD, position: 2, isVisible: true, size: 130 },
    { universalIdentifier: 'bfd5280d-4b0e-50aa-80a2-22d80975ee94', fieldMetadataUniversalIdentifier: OPP_LOST_REASON_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: '1c4868df-02fb-5d8e-8d1a-0da8175b2e1c', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier, position: 4, isVisible: true, size: 120 },
    { universalIdentifier: 'b0263d29-1efc-5f32-b12b-8ed24ce2cd56', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.owner.universalIdentifier, position: 5, isVisible: true, size: 160 },
    { universalIdentifier: '284b99c6-7026-5d7d-b6de-97a295627c56', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.closeDate.universalIdentifier, position: 6, isVisible: true, size: 140 },
  ],
  filters: [
    { universalIdentifier: 'f0ea5e18-5e38-5bb6-a0cc-dfeff032fc4a', fieldMetadataUniversalIdentifier: OPP_FUNNEL_STAGE_FIELD, operand: ViewFilterOperand.IS, value: ['LOST', 'CHURNED'] },
  ],
  sorts: [
    { universalIdentifier: 'fe8ad429-7bcf-54e8-a178-dcf443fe173c', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.closeDate.universalIdentifier, direction: ViewSortDirection.DESC },
  ],
});
