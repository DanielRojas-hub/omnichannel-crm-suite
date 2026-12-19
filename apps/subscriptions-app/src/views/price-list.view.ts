import {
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
  VIEW_PRICE_LIST,
} from 'src/constants/universal-identifiers';

// Every package, every tier. This is what the agent quotes from.
export default defineView({
  universalIdentifier: VIEW_PRICE_LIST,
  name: 'Price list',
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconListDetails',
  position: 1,
  fields: [
    { universalIdentifier: 'ecd17d0a-8390-5b06-b17d-4bf0b01498d2', fieldMetadataUniversalIdentifier: PACKAGE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '7b17083d-27ca-5410-8895-51f3268da7ca', fieldMetadataUniversalIdentifier: PACKAGE_PLAN_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '32cc02d5-a29e-59da-b1ff-19f92e6109f3', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_FIELD, position: 2, isVisible: true, size: 110 },
    { universalIdentifier: 'f80f492b-677f-5f29-a7aa-c087e0e7c920', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_UNIT_FIELD, position: 2.5, isVisible: true, size: 110 },
    { universalIdentifier: 'd3499b03-5d57-5d66-9da5-30a5c93681ab', fieldMetadataUniversalIdentifier: PACKAGE_BONUS_FIELD, position: 3, isVisible: true, size: 110 },
    { universalIdentifier: '4f988d6c-61fa-5222-90a7-377cd1003c8b', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: '1518d5fe-101e-52b7-9143-0b0ffe6793c3', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_TIER_FIELD, position: 5, isVisible: true, size: 140 },
    { universalIdentifier: 'c0c18cfc-f8d5-5182-8a49-6aa59d203f49', fieldMetadataUniversalIdentifier: PACKAGE_IS_ACTIVE_FIELD, position: 6, isVisible: true, size: 100 },
  ],
  sorts: [
    { universalIdentifier: '97ca5efb-c908-53e4-a505-ca9265615571', fieldMetadataUniversalIdentifier: PACKAGE_SORT_ORDER_FIELD, direction: ViewSortDirection.ASC },
  ],
});
