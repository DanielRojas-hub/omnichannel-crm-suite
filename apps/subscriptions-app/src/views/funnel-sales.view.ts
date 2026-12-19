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
  VIEW_FUNNEL_SALES,
} from 'src/constants/universal-identifiers';

// New customers: from the first message to the first paid payment. Columns sum the amount.
const OPPORTUNITY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity;

export default defineView({
  universalIdentifier: VIEW_FUNNEL_SALES,
  name: 'Sales funnel',
  objectUniversalIdentifier: OPPORTUNITY.universalIdentifier,
  type: ViewType.KANBAN,
  icon: 'IconLayoutKanban',
  position: 20,
  mainGroupByFieldMetadataUniversalIdentifier: OPP_FUNNEL_STAGE_FIELD,
  kanbanAggregateOperation: AggregateOperations.SUM,
  kanbanAggregateOperationFieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier,
  fields: [
    { universalIdentifier: 'af279090-56e3-5b83-9447-335c695d8a63', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.name.universalIdentifier, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'c9f9f9e2-0095-5d6d-9afe-654c91e6d56f', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.pointOfContact.universalIdentifier, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'b5a40a2f-6c88-50f6-96e0-96b706f478b0', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier, position: 2, isVisible: true, size: 120 },
    { universalIdentifier: '15f63fcc-8d9a-5646-b569-c576178a3406', fieldMetadataUniversalIdentifier: OPP_PLATFORM_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '0d896271-e9c5-5aa1-b6f2-135afca3c7e6', fieldMetadataUniversalIdentifier: OPP_SERVICE_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: '1f8548e3-c5a1-5223-ad3f-59235340fc2d', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.closeDate.universalIdentifier, position: 5, isVisible: true, size: 140 },
  ],
  groups: [
    { universalIdentifier: '566cc7b1-bbba-5a27-b222-e7290ae4dc6e', fieldValue: 'NEW', position: 0, isVisible: true },
    { universalIdentifier: 'a6f83e0d-8807-56fd-b492-12826ee39a33', fieldValue: 'QUOTED', position: 1, isVisible: true },
    { universalIdentifier: '467440fe-352a-5ecc-91d0-7851facdc522', fieldValue: 'TRIAL', position: 2, isVisible: true },
    { universalIdentifier: '06f48bb3-c962-5b76-a713-af0ae8054f70', fieldValue: 'WON', position: 3, isVisible: true },
    { universalIdentifier: '54421e46-d238-54c6-a641-df56d3f32cab', fieldValue: 'LOST', position: 4, isVisible: true },
  ],
  filters: [
    { universalIdentifier: '57e8ff23-5a1e-5804-8dd5-1c4a60e45203', fieldMetadataUniversalIdentifier: OPP_FUNNEL_KIND_FIELD, operand: ViewFilterOperand.IS, value: ['ACQUISITION'] },
  ],
});
