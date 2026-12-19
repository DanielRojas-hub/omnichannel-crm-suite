import {
  AggregateOperations,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  OPP_FUNNEL_KIND_FIELD,
  OPP_FUNNEL_STAGE_FIELD,
  OPP_PLATFORM_FIELD,
  OPP_SERVICE_FIELD,
  VIEW_MY_RENEWALS,
} from 'src/constants/universal-identifiers';

// The renewals of whoever opens it. A renewal card belongs to whoever registered
// the last payment of the subscription, and its close date is the expiry date.
// Churned cards are hidden here and listed in "Lost".
const OPPORTUNITY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity;

export default defineView({
  universalIdentifier: VIEW_MY_RENEWALS,
  name: 'My renewals',
  objectUniversalIdentifier: OPPORTUNITY.universalIdentifier,
  type: ViewType.KANBAN,
  icon: 'IconRefresh',
  position: 19,
  mainGroupByFieldMetadataUniversalIdentifier: OPP_FUNNEL_STAGE_FIELD,
  kanbanAggregateOperation: AggregateOperations.SUM,
  kanbanAggregateOperationFieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier,
  fields: [
    { universalIdentifier: '05951d76-c555-57ed-b5da-0578aa0763d4', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.name.universalIdentifier, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '05615147-ad14-5d5f-bd4f-e54f6a67c356', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.pointOfContact.universalIdentifier, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'b9f051dc-0a13-5030-9c0c-c5672ae9908e', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier, position: 2, isVisible: true, size: 120 },
    { universalIdentifier: '88dd0220-8c42-5dd8-9633-f7293adb51ca', fieldMetadataUniversalIdentifier: OPP_PLATFORM_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '54ff8165-eb6e-5c92-98c3-bca5c09c1062', fieldMetadataUniversalIdentifier: OPP_SERVICE_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: '8630cf85-604a-56a8-9e9c-32ae2d3ddc83', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.closeDate.universalIdentifier, position: 5, isVisible: true, size: 140 },
  ],
  groups: [
    { universalIdentifier: '7ac7755a-eab9-5d4f-93b2-35d9b4c17cc7', fieldValue: 'RENEWAL', position: 0, isVisible: true },
    { universalIdentifier: '8156d5ce-f049-529a-ae08-bdc87067fc52', fieldValue: 'AT_RISK', position: 1, isVisible: true },
    { universalIdentifier: 'a76b03c8-706f-542d-bef3-567855f869ae', fieldValue: 'WON', position: 2, isVisible: true },
    { universalIdentifier: 'd123e880-0590-5167-913c-23bf08cadf13', fieldValue: 'CHURNED', position: 3, isVisible: false },
  ],
  filters: [
    { universalIdentifier: '4ebb1772-8c83-55a1-897b-ff055b8e7698', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.owner.universalIdentifier, operand: ViewFilterOperand.IS, value: { isCurrentWorkspaceMemberSelected: true, selectedRecordIds: [] } },
    { universalIdentifier: '173bb840-9ed5-5797-ac83-bd3dea4f4d0b', fieldMetadataUniversalIdentifier: OPP_FUNNEL_KIND_FIELD, operand: ViewFilterOperand.IS, value: ['RENEWAL'] },
  ],
});
