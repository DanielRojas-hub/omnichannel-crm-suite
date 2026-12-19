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
  OPP_SOURCE_FIELD,
  VIEW_OPPORTUNITIES_UNOWNED,
} from 'src/constants/universal-identifiers';

// Open cards with no owner, the newest first: a lead from a conversation nobody
// had, or a renewal whose last payment had no employee. Nobody sees them in "My
// pipeline", so the owner hands them out from here.
const OPPORTUNITY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity;

export default defineView({
  universalIdentifier: VIEW_OPPORTUNITIES_UNOWNED,
  name: 'Unowned',
  objectUniversalIdentifier: OPPORTUNITY.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconUserOff',
  position: 22,
  fields: [
    { universalIdentifier: '8d62c7ee-39e7-5f80-a9e0-695ccc13f1f7', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.name.universalIdentifier, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '92f4db79-2dd6-5762-8541-c39ee41b5e7f', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.pointOfContact.universalIdentifier, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '8f27059b-428f-5f4d-9447-f06bcd03a20b', fieldMetadataUniversalIdentifier: OPP_FUNNEL_KIND_FIELD, position: 2, isVisible: true, size: 130 },
    { universalIdentifier: 'c3477a37-b66c-5382-8e8d-f7b26ae63400', fieldMetadataUniversalIdentifier: OPP_FUNNEL_STAGE_FIELD, position: 3, isVisible: true, size: 130 },
    { universalIdentifier: '757b961d-41ab-5862-bd54-9bb16f56f4c2', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.amount.universalIdentifier, position: 4, isVisible: true, size: 120 },
    { universalIdentifier: '84960e1b-0ed6-5004-abe5-6b5d4cb3516f', fieldMetadataUniversalIdentifier: OPP_SOURCE_FIELD, position: 5, isVisible: true, size: 140 },
    { universalIdentifier: '2cc16da9-312a-5364-bbf5-c8717cbc86c2', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.createdAt.universalIdentifier, position: 6, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: '3d2edc00-6322-5959-9232-cfedd94a9cdc', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.owner.universalIdentifier, operand: ViewFilterOperand.IS_EMPTY, value: '' },
    { universalIdentifier: 'ba0268de-3d41-544e-82ef-348d92e881b6', fieldMetadataUniversalIdentifier: OPP_FUNNEL_STAGE_FIELD, operand: ViewFilterOperand.IS, value: ['NEW', 'QUOTED', 'TRIAL', 'RENEWAL', 'AT_RISK'] },
  ],
  sorts: [
    { universalIdentifier: '7420d725-165e-5061-84a0-603487f04b66', fieldMetadataUniversalIdentifier: OPPORTUNITY.fields.createdAt.universalIdentifier, direction: ViewSortDirection.DESC },
  ],
});
