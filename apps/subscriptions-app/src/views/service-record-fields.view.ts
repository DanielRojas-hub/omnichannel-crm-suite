import { ViewType, defineView } from 'twenty-sdk/define';

import {
  SERVICE_DESCRIPTION_FIELD,
  SERVICE_IS_ACTIVE_FIELD,
  SERVICE_NAME_FIELD,
  SERVICE_OBJECT,
  SERVICE_PLATFORM_FIELD,
  SERVICE_SORT_ORDER_FIELD,
  VIEW_SERVICE_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Service record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_SERVICE_RECORD_FIELDS,
  name: 'Service record page fields',
  objectUniversalIdentifier: SERVICE_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: '25613b1b-fd53-5ff3-bf2a-59b41b68e513', name: 'Details', position: 0, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '0ca30f03-1094-56b5-ae46-7d9a8a16a67d', fieldMetadataUniversalIdentifier: SERVICE_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: '25613b1b-fd53-5ff3-bf2a-59b41b68e513' },
    { universalIdentifier: '85bd3ba5-73ba-5c09-ba2f-b63edacdc375', fieldMetadataUniversalIdentifier: SERVICE_PLATFORM_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: '25613b1b-fd53-5ff3-bf2a-59b41b68e513' },
    { universalIdentifier: '6794824d-b018-528f-acf0-f80ffe347286', fieldMetadataUniversalIdentifier: SERVICE_DESCRIPTION_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: '25613b1b-fd53-5ff3-bf2a-59b41b68e513' },
    { universalIdentifier: '69fc02c4-3711-5a05-b4a5-2b4d383552aa', fieldMetadataUniversalIdentifier: SERVICE_IS_ACTIVE_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: '25613b1b-fd53-5ff3-bf2a-59b41b68e513' },
    { universalIdentifier: 'dfe00ec4-2513-5613-9f88-fbb052dfd7c5', fieldMetadataUniversalIdentifier: SERVICE_SORT_ORDER_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: '25613b1b-fd53-5ff3-bf2a-59b41b68e513' },
  ],
});
