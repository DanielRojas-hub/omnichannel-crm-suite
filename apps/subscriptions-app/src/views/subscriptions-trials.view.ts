import {
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_EXPIRES_AT_FIELD,
  SUB_IS_TRIAL_FIELD,
  SUB_NAME_FIELD,
  SUB_PERSON_FIELD,
  SUB_PLAN_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_SUBSCRIPTIONS_TRIALS,
} from 'src/constants/universal-identifiers';

// Every trial, the latest expiry first; the status tells running ones from ended
// ones. A trial is sold, not renewed: its card is in the sales funnel.
export default defineView({
  universalIdentifier: VIEW_SUBSCRIPTIONS_TRIALS,
  name: 'Trials',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconFlask',
  position: 5,
  fields: [
    { universalIdentifier: 'b549c6c6-cf57-5563-9d7b-22fe27ec5657', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '7f92c5ea-3214-5b5e-accf-2f2911225f97', fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '36f7bad2-e87a-5999-8b41-7e9cc9bf05cb', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 1.5, isVisible: true, size: 140 },
    { universalIdentifier: '0ea655a5-2b67-5145-b3f8-5e8418ebcb6c', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '5c5ce0cb-6472-59f0-b42e-c19c042099c4', fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: 'a7c3c4f7-f7c7-5960-a71c-de4ba5f041d0', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, position: 4, isVisible: true, size: 120 },
    { universalIdentifier: '3340b964-ccab-572e-a958-1072b6cb8da9', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 5, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: 'eabdff79-aeda-5ecd-bbb0-a25a43128721', fieldMetadataUniversalIdentifier: SUB_IS_TRIAL_FIELD, operand: ViewFilterOperand.IS, value: true },
  ],
  sorts: [
    { universalIdentifier: '6221e49d-2bf2-5cbb-80fc-c41e9f536034', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
