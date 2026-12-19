import { ViewType, defineView } from 'twenty-sdk/define';

import {
  PLATFORM_CODE_FIELD,
  PLATFORM_COMMISSION_METHODS_FIELD,
  PLATFORM_COMMISSION_RATE_FIELD,
  PLATFORM_DESCRIPTION_FIELD,
  PLATFORM_IS_ACTIVE_FIELD,
  PLATFORM_NAME_FIELD,
  PLATFORM_OBJECT,
  VIEW_PLATFORM_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Platform record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_PLATFORM_RECORD_FIELDS,
  name: 'Platform record page fields',
  objectUniversalIdentifier: PLATFORM_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: 'ad75a065-c617-5af1-82f7-6bb0331e448a', name: 'Details', position: 0, isVisible: true },
    { universalIdentifier: 'dbd8f094-96f4-5e0e-a200-05a84b611111', name: 'Sales', position: 1, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '5071d294-9e60-5370-99ed-147e9af9beb9', fieldMetadataUniversalIdentifier: PLATFORM_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: 'ad75a065-c617-5af1-82f7-6bb0331e448a' },
    { universalIdentifier: 'acdb5e2c-de6f-5d1b-8d89-d68bc6b4d2a4', fieldMetadataUniversalIdentifier: PLATFORM_CODE_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: 'ad75a065-c617-5af1-82f7-6bb0331e448a' },
    { universalIdentifier: '8cc22b94-b8be-5969-8eab-be341179057b', fieldMetadataUniversalIdentifier: PLATFORM_DESCRIPTION_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: 'ad75a065-c617-5af1-82f7-6bb0331e448a' },
    { universalIdentifier: '3a5e24e3-aa75-51b1-a8a7-9b7e6be79cea', fieldMetadataUniversalIdentifier: PLATFORM_IS_ACTIVE_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: 'ad75a065-c617-5af1-82f7-6bb0331e448a' },
    { universalIdentifier: 'fbc4e9f6-00a1-5d64-94ff-f4b80ee705e4', fieldMetadataUniversalIdentifier: PLATFORM_COMMISSION_RATE_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: 'dbd8f094-96f4-5e0e-a200-05a84b611111' },
    { universalIdentifier: '0d377223-5e2d-5968-ac91-0550680b1edb', fieldMetadataUniversalIdentifier: PLATFORM_COMMISSION_METHODS_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: 'dbd8f094-96f4-5e0e-a200-05a84b611111' },
  ],
});
