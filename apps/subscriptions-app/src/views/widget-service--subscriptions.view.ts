import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_EXPIRES_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_WIDGET_SERVICE_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// The "Subscriptions" table on the service record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Subscriptions index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_SERVICE_SUBSCRIPTIONS,
  name: 'Subscriptions on service page',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconRepeat',
  fields: [
    { universalIdentifier: '990a723f-faeb-5caf-9b05-c273332d62bc', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '2a130e9a-4c8f-5537-82ba-64dca03d145d', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: 'afac62e9-179c-5e2a-9481-3ccccefd6c17', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 2, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: 'f79af147-4372-5064-b003-1ae90982670d',
      fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
