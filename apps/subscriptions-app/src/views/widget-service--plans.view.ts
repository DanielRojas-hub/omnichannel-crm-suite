import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  PLAN_DEVICE_COUNT_FIELD,
  PLAN_IS_ACTIVE_FIELD,
  PLAN_NAME_FIELD,
  PLAN_SERVICE_FIELD,
  SERVICE_PLAN_OBJECT,
  VIEW_WIDGET_SERVICE_PLANS,
} from 'src/constants/universal-identifiers';

// The "Plans" table on the service record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Plans index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_SERVICE_PLANS,
  name: 'Plans on service page',
  objectUniversalIdentifier: SERVICE_PLAN_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconDevices',
  fields: [
    { universalIdentifier: 'd37bc50a-245b-5a26-8a01-0cfa0d8a6e87', fieldMetadataUniversalIdentifier: PLAN_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'b43d9a84-4626-5b3a-9519-b33fa4a41413', fieldMetadataUniversalIdentifier: PLAN_DEVICE_COUNT_FIELD, position: 1, isVisible: true, size: 110 },
    { universalIdentifier: '86007b94-6ebf-5a33-a177-6d70dadbbe36', fieldMetadataUniversalIdentifier: PLAN_IS_ACTIVE_FIELD, position: 2, isVisible: true, size: 100 },
  ],
  filters: [
    {
      universalIdentifier: 'e131b73f-7cdd-521a-83d2-aa9150639116',
      fieldMetadataUniversalIdentifier: PLAN_SERVICE_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
