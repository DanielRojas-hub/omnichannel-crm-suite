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
  OPP_SERVICE_FIELD,
  OPP_SOURCE_FIELD,
  OPP_TRIAL_ENDS_AT_FIELD,
  VIEW_MY_PIPELINE,
} from 'src/constants/universal-identifiers';

// The sales funnel of whoever opens it: the cards they own. Each card says what
// they want, where they came from and when the trial ends. Lost cards are hidden
// here and listed in "Lost".
const OPPORTUNITY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity;

export default defineView({
  universalIdentifier: VIEW_MY_PIPELINE,
  name: 'My pipeline',
  objectUniversalIdentifier: OPPORTUNITY.universalIdentifier,
  type: ViewType.KANBAN,
  icon: 'IconLayoutKanban',
  position: 18,
  mainGroupByFieldMetadataUniversalIdentifier: OPP_FUNNEL_STAGE_FIELD,
  kanbanAggregateOperation: AggregateOperations.SUM,
  kanbanAggregateOperationFieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier,
  fields: [
    { universalIdentifier: '3e80fd62-3f9a-5917-998b-092ebc094f3f', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.name.universalIdentifier, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '578651e2-bc94-5ce6-9f74-eb00c2011d13', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.pointOfContact.universalIdentifier, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'f2820a0a-379e-5092-8bc2-789a847ecaaa', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier, position: 2, isVisible: true, size: 120 },
    { universalIdentifier: '4f4a27f6-f96d-51b1-8a0b-6f49cb2acaaa', fieldMetadataUniversalIdentifier: OPP_SERVICE_FIELD, position: 3, isVisible: true, size: 160 },
    { universalIdentifier: 'b2708d1b-10eb-5931-b540-c85aa26e0e5c', fieldMetadataUniversalIdentifier: OPP_TRIAL_ENDS_AT_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: '3b8e301b-151d-5ca9-9aea-fa00e79766f9', fieldMetadataUniversalIdentifier: OPP_SOURCE_FIELD, position: 5, isVisible: true, size: 140 },
  ],
  groups: [
    { universalIdentifier: 'dd983bf8-fcaf-5276-a0ae-08f48129c600', fieldValue: 'NEW', position: 0, isVisible: true },
    { universalIdentifier: 'c57bfe88-80b2-513a-8887-768a61a18ab5', fieldValue: 'QUOTED', position: 1, isVisible: true },
    { universalIdentifier: '47e2234c-a9d9-5b7b-a780-b01ca6848bd8', fieldValue: 'TRIAL', position: 2, isVisible: true },
    { universalIdentifier: '6f5106d2-1b7e-5e86-a623-9c846cbc6abb', fieldValue: 'WON', position: 3, isVisible: true },
    { universalIdentifier: 'd0ccc2c5-535c-56c2-981e-0db814b14745', fieldValue: 'LOST', position: 4, isVisible: false },
  ],
  filters: [
    { universalIdentifier: '7215b4bc-eb32-5908-bc28-aa551c964b75', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.owner.universalIdentifier, operand: ViewFilterOperand.IS, value: { isCurrentWorkspaceMemberSelected: true, selectedRecordIds: [] } },
    { universalIdentifier: 'fb99da7e-8cee-5051-a558-13040b535903', fieldMetadataUniversalIdentifier: OPP_FUNNEL_KIND_FIELD, operand: ViewFilterOperand.IS, value: ['ACQUISITION'] },
  ],
});
