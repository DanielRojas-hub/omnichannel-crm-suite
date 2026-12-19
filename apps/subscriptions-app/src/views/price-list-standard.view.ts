import {
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  PACKAGE_BONUS_FIELD,
  PACKAGE_DURATION_FIELD,
  PACKAGE_DURATION_UNIT_FIELD,
  PACKAGE_IS_ACTIVE_FIELD,
  PACKAGE_NAME_FIELD,
  PACKAGE_PLAN_FIELD,
  PACKAGE_PRICE_FIELD,
  PACKAGE_PRICE_TIER_FIELD,
  PACKAGE_SORT_ORDER_FIELD,
  PRICE_PACKAGE_OBJECT,
  VIEW_PRICE_LIST_STANDARD,
} from 'src/constants/universal-identifiers';

// The list offered first.
export default defineView({
  universalIdentifier: VIEW_PRICE_LIST_STANDARD,
  name: 'Standard',
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconTag',
  position: 2,
  fields: [
    { universalIdentifier: 'e23159f4-ff09-553a-86b0-246b56003bc2', fieldMetadataUniversalIdentifier: PACKAGE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '68fb6e1f-2776-5c3b-b641-0e24203a4a6f', fieldMetadataUniversalIdentifier: PACKAGE_PLAN_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '342c080d-b957-57bc-8921-c858add245e9', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_FIELD, position: 2, isVisible: true, size: 110 },
    { universalIdentifier: '452df7fd-0284-5a84-b22f-db7342671664', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_UNIT_FIELD, position: 2.5, isVisible: true, size: 110 },
    { universalIdentifier: '4155a797-653a-5549-93ca-b73f76224e88', fieldMetadataUniversalIdentifier: PACKAGE_BONUS_FIELD, position: 3, isVisible: true, size: 110 },
    { universalIdentifier: 'ed45d0d9-aba3-5db0-84c4-b4958ac485d4', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: 'd89d0705-8c26-5020-85b9-2861e2a96bbf', fieldMetadataUniversalIdentifier: PACKAGE_IS_ACTIVE_FIELD, position: 5, isVisible: true, size: 100 },
  ],
  filters: [
    { universalIdentifier: '38fb9f50-2a95-5b83-9a1c-1afd00716225', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_TIER_FIELD, operand: ViewFilterOperand.IS, value: ['STANDARD'] },
    { universalIdentifier: '01816174-45ca-51d3-811a-479c2927964f', fieldMetadataUniversalIdentifier: PACKAGE_IS_ACTIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
  ],
  sorts: [
    { universalIdentifier: '4f6143c1-cabf-5770-89d2-4f2a253495b8', fieldMetadataUniversalIdentifier: PACKAGE_SORT_ORDER_FIELD, direction: ViewSortDirection.ASC },
  ],
});
