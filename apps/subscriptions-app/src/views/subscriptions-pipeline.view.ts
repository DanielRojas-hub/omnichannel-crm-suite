import {
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_PERSON_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_EXPIRES_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
  VIEW_SUBSCRIPTIONS_PIPELINE,
} from 'src/constants/universal-identifiers';

// Subscriptions by lifecycle stage.
export default defineView({
  universalIdentifier: VIEW_SUBSCRIPTIONS_PIPELINE,
  name: 'Pipeline',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.KANBAN,
  icon: 'IconLayoutKanban',
  position: 4,
  mainGroupByFieldMetadataUniversalIdentifier: SUB_STATUS_FIELD,
  fields: [
    { universalIdentifier: 'a1b04f2f-933b-5dd4-9d79-be649040d03f', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'a8668851-6985-5f14-bd8d-edf79309010f', fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: '39842632-4912-5ad3-b36e-8d55f37032a9', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 1.5, isVisible: true, size: 140 },
    { universalIdentifier: '86c059fc-31ec-552b-914b-9656649845df', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: 'ef7b9cfc-a4a7-57da-8451-72aefcdd8020', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 3, isVisible: true, size: 160 },
  ],
  groups: [
    { universalIdentifier: '1481f7be-1e22-52cb-887a-4c4679a2671b', fieldValue: 'PENDING', position: 0, isVisible: true },
    { universalIdentifier: 'f4eb037b-df7c-5814-b8bf-13d9d4716ad2', fieldValue: 'ACTIVE', position: 1, isVisible: true },
    { universalIdentifier: '76f9cccc-810e-5ef7-9ff8-68409e998ca9', fieldValue: 'EXPIRED', position: 2, isVisible: true },
    { universalIdentifier: 'e448a43d-a0d2-5336-8a48-319126845f70', fieldValue: 'CANCELLED', position: 3, isVisible: true },
  ],
});
