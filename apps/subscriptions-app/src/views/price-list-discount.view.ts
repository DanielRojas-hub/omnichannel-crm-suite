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
  VIEW_PRICE_LIST_DISCOUNT,
} from 'src/constants/universal-identifiers';

// The fallback list for customers who complained about the price.
export default defineView({
  universalIdentifier: VIEW_PRICE_LIST_DISCOUNT,
  name: 'Discount',
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconTagOff',
  position: 3,
  fields: [
    { universalIdentifier: '3addfafb-ecfa-543c-ba42-c67afe63d64e', fieldMetadataUniversalIdentifier: PACKAGE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '10032eae-6dfd-559a-a1b3-7ae3203681bc', fieldMetadataUniversalIdentifier: PACKAGE_PLAN_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '31697c83-29d4-5322-bb9c-3b0ae9d8e6bc', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_FIELD, position: 2, isVisible: true, size: 110 },
    { universalIdentifier: '8d7c7642-971f-56b2-ac40-3404bb9c0b13', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_UNIT_FIELD, position: 2.5, isVisible: true, size: 110 },
    { universalIdentifier: '1b9aeef8-5dac-58f3-bb7d-8ef9d162e7d0', fieldMetadataUniversalIdentifier: PACKAGE_BONUS_FIELD, position: 3, isVisible: true, size: 110 },
    { universalIdentifier: '3c9bf16e-ddaf-53bd-84cb-a234e5758b94', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: '324b5db0-ceff-5a0b-a9a9-2817e30d7b64', fieldMetadataUniversalIdentifier: PACKAGE_IS_ACTIVE_FIELD, position: 5, isVisible: true, size: 100 },
  ],
  filters: [
    { universalIdentifier: '3c0a34de-4be4-5d1e-8599-125b10daa49b', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_TIER_FIELD, operand: ViewFilterOperand.IS, value: ['DISCOUNT'] },
    { universalIdentifier: 'cf0ab2c6-a8f1-5463-8c18-61f0ce2a5a60', fieldMetadataUniversalIdentifier: PACKAGE_IS_ACTIVE_FIELD, operand: ViewFilterOperand.IS, value: true },
  ],
  sorts: [
    { universalIdentifier: 'd2281d6e-02de-59f4-92f9-d3c1dad2b25a', fieldMetadataUniversalIdentifier: PACKAGE_SORT_ORDER_FIELD, direction: ViewSortDirection.ASC },
  ],
});
