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
  VIEW_FUNNEL_RENEWALS,
} from 'src/constants/universal-identifiers';

// Customers whose subscription is about to lapse or has lapsed: money at risk, by stage.
const OPPORTUNITY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity;

export default defineView({
  universalIdentifier: VIEW_FUNNEL_RENEWALS,
  name: 'Renewals',
  objectUniversalIdentifier: OPPORTUNITY.universalIdentifier,
  type: ViewType.KANBAN,
  icon: 'IconRefresh',
  position: 21,
  mainGroupByFieldMetadataUniversalIdentifier: OPP_FUNNEL_STAGE_FIELD,
  kanbanAggregateOperation: AggregateOperations.SUM,
  kanbanAggregateOperationFieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier,
  fields: [
    { universalIdentifier: '5069eef3-3806-5a2f-8308-f933bf9eb163', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.name.universalIdentifier, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '83d23259-4564-5d6f-bcbb-5d9d9b58cf51', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.pointOfContact.universalIdentifier, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'bdf16f71-bb50-561f-8c7c-4c7c9f3726ff', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier, position: 2, isVisible: true, size: 120 },
    { universalIdentifier: 'da2ad1fb-8674-5ce0-9694-7dbf6f4ac2a8', fieldMetadataUniversalIdentifier: OPP_PLATFORM_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '7d8e489e-a19b-5aa4-b805-469612cbdce8', fieldMetadataUniversalIdentifier: OPP_SERVICE_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: 'c512678b-a763-55cd-824f-7986ce28b239', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.closeDate.universalIdentifier, position: 5, isVisible: true, size: 140 },
  ],
  groups: [
    { universalIdentifier: '818dcd73-21df-5570-8f2a-a48a6bf6dbc0', fieldValue: 'RENEWAL', position: 0, isVisible: true },
    { universalIdentifier: '3033965b-efb1-5799-95f2-8a1bb7904d31', fieldValue: 'AT_RISK', position: 1, isVisible: true },
    { universalIdentifier: 'e3f5ba24-654d-5849-a198-eeee401d8573', fieldValue: 'WON', position: 2, isVisible: true },
    { universalIdentifier: '406ca708-c745-546b-b142-f523ce34847f', fieldValue: 'CHURNED', position: 3, isVisible: true },
  ],
  filters: [
    { universalIdentifier: '3c7ed527-9bfa-5ad0-ae30-15131a530d22', fieldMetadataUniversalIdentifier: OPP_FUNNEL_KIND_FIELD, operand: ViewFilterOperand.IS, value: ['RENEWAL'] },
  ],
});
