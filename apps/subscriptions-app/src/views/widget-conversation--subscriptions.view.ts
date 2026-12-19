import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_EXPIRES_AT_FIELD,
  SUB_LAST_PAYMENT_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_PERSON_FIELD,
  SUB_PLAN_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_WIDGET_CONVERSATION_SUBSCRIPTIONS,
} from 'src/constants/universal-identifiers';

// The "Subscriptions" table of Chat's conversation page: what the customer the
// agent is talking to has bought. The widget goes conversation → person →
// subscriptions and hands this view the person as the current record, so the
// filter is on `person`, as on the person page.
//
// Its own view and not the person page's: the side panel is ~400 px wide, and
// there only the first two columns show. Name (it starts with the customer and
// the platform), status and expiry come first; the newest expiry on top.
export default defineView({
  universalIdentifier: VIEW_WIDGET_CONVERSATION_SUBSCRIPTIONS,
  name: 'Subscriptions on conversation page',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconRepeat',
  fields: [
    { universalIdentifier: '83601386-6d3b-5e0e-9714-0fcff4849358', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: 'e3881b5d-09a0-5e15-84ac-89d4b79b59ea', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, position: 1, isVisible: true, size: 110 },
    { universalIdentifier: '5f35c68e-c935-5d04-b259-d33bca7caed4', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 2, isVisible: true, size: 140 },
    { universalIdentifier: '32f4003c-ab03-57eb-b80a-e496590e87ab', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 3, isVisible: true, size: 150 },
    { universalIdentifier: 'a8d71013-af68-5496-97b3-b683132d570d', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 4, isVisible: true, size: 140 },
    { universalIdentifier: 'a7569f1d-fe49-55c4-b48e-b6abbd2c9477', fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD, position: 5, isVisible: true, size: 150 },
    { universalIdentifier: '6aaadbc7-81e5-5fa3-8f3f-8bdaf15f5e8f', fieldMetadataUniversalIdentifier: SUB_LAST_PAYMENT_AT_FIELD, position: 6, isVisible: true, size: 140 },
  ],
  filters: [
    {
      universalIdentifier: '099c2a08-e4ee-5c99-b852-2b08d96abf13',
      fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
  sorts: [
    {
      universalIdentifier: 'bea092de-6e05-5b22-8806-a92100484fe9',
      fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD,
      direction: ViewSortDirection.DESC,
    },
  ],
});
