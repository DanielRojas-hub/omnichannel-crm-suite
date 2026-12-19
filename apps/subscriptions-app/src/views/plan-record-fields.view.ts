import { ViewType, defineView } from 'twenty-sdk/define';

import {
  PLAN_DESCRIPTION_FIELD,
  PLAN_DEVICE_COUNT_FIELD,
  PLAN_IS_ACTIVE_FIELD,
  PLAN_NAME_FIELD,
  PLAN_SERVICE_FIELD,
  PLAN_SORT_ORDER_FIELD,
  SERVICE_PLAN_OBJECT,
  VIEW_PLAN_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Plan record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_PLAN_RECORD_FIELDS,
  name: 'Plan record page fields',
  objectUniversalIdentifier: SERVICE_PLAN_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: '2eb38717-79f0-5135-ae7d-bd3d2cb33f9b', name: 'Details', position: 0, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '77cdd371-9afa-52aa-8cb1-c0cf8550f74e', fieldMetadataUniversalIdentifier: PLAN_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: '2eb38717-79f0-5135-ae7d-bd3d2cb33f9b' },
    { universalIdentifier: '8972b9d7-4af6-58a0-ae89-d01fcdca5cc0', fieldMetadataUniversalIdentifier: PLAN_SERVICE_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: '2eb38717-79f0-5135-ae7d-bd3d2cb33f9b' },
    { universalIdentifier: 'f8be1b06-cfd9-5ee9-aee3-da97b6b0040e', fieldMetadataUniversalIdentifier: PLAN_DEVICE_COUNT_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: '2eb38717-79f0-5135-ae7d-bd3d2cb33f9b' },
    { universalIdentifier: '02ceaedc-6ad0-5d91-8a82-184607223ca7', fieldMetadataUniversalIdentifier: PLAN_DESCRIPTION_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: '2eb38717-79f0-5135-ae7d-bd3d2cb33f9b' },
    { universalIdentifier: '1239faf4-5f44-5c85-a365-c51f266796cc', fieldMetadataUniversalIdentifier: PLAN_IS_ACTIVE_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: '2eb38717-79f0-5135-ae7d-bd3d2cb33f9b' },
    { universalIdentifier: 'aa20633c-2bc4-5c18-92e7-20af8888888d', fieldMetadataUniversalIdentifier: PLAN_SORT_ORDER_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: '2eb38717-79f0-5135-ae7d-bd3d2cb33f9b' },
  ],
});
