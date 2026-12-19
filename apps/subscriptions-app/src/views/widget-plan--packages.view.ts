import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  PACKAGE_BONUS_FIELD,
  PACKAGE_DURATION_FIELD,
  PACKAGE_DURATION_UNIT_FIELD,
  PACKAGE_IS_ACTIVE_FIELD,
  PACKAGE_NAME_FIELD,
  PACKAGE_PLAN_FIELD,
  PACKAGE_PRICE_FIELD,
  PACKAGE_PRICE_TIER_FIELD,
  PRICE_PACKAGE_OBJECT,
  VIEW_WIDGET_PLAN_PACKAGES,
} from 'src/constants/universal-identifiers';

// The "Packages" table on the plan record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Packages index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_PLAN_PACKAGES,
  name: 'Packages on plan page',
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconPackage',
  fields: [
    { universalIdentifier: '5c294e04-0bff-57ff-b8a4-9376401261da', fieldMetadataUniversalIdentifier: PACKAGE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '1ee6d169-486e-5f89-8fab-f8db5e75dda5', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_FIELD, position: 1, isVisible: true, size: 110 },
    { universalIdentifier: 'f485af81-9116-50ab-ba34-5f7a72727057', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_UNIT_FIELD, position: 1.5, isVisible: true, size: 110 },
    { universalIdentifier: 'c13dd319-0bf7-5829-a2d8-42eabcc04118', fieldMetadataUniversalIdentifier: PACKAGE_BONUS_FIELD, position: 2, isVisible: true, size: 110 },
    { universalIdentifier: 'd0a5c0bf-5280-5066-9ba7-a850cec7cde7', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '900ee6af-5831-5675-810d-4e5c78b06935', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_TIER_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: '5310c852-888e-5edb-96f3-7fd84b9a0420', fieldMetadataUniversalIdentifier: PACKAGE_IS_ACTIVE_FIELD, position: 5, isVisible: true, size: 100 },
  ],
  filters: [
    {
      universalIdentifier: 'fea8e585-9318-5859-b16e-4ddd320fbd20',
      fieldMetadataUniversalIdentifier: PACKAGE_PLAN_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
