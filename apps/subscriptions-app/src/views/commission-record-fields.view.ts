import { ViewType, defineView } from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EARNED_AT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_NAME_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PAID_AT_FIELD,
  COMMISSION_PAYMENT_FIELD,
  COMMISSION_PAYMENT_METHOD_FIELD,
  COMMISSION_PLATFORM_FIELD,
  COMMISSION_PAYOUT_BATCH_FIELD,
  COMMISSION_RATE_FIELD,
  COMMISSION_STATUS_FIELD,
  COMMISSION_TEAM_FIELD,
  VIEW_COMMISSION_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Commission record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_COMMISSION_RECORD_FIELDS,
  name: 'Commission record page fields',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  // In two languages, like the stages: the catalog in locales/ does not translate
  // a view's field groups (twenty-sdk: «viewFieldGroup … simply absent»).
  fieldGroups: [
    { universalIdentifier: 'bc9f0d27-5150-536c-bc52-e3750e12f79a', name: 'Venta · Sale', position: 0, isVisible: true },
    { universalIdentifier: '2d4bfa35-9e9c-565f-987e-165e6868ec95', name: 'Liquidación · Settlement', position: 1, isVisible: true },
  ],
  fields: [
    { universalIdentifier: 'c4173289-f0d6-50d3-b34f-610aa6158be2', fieldMetadataUniversalIdentifier: COMMISSION_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: 'bc9f0d27-5150-536c-bc52-e3750e12f79a' },
    { universalIdentifier: '2906e0dc-7901-59b2-9758-ca43da168a46', fieldMetadataUniversalIdentifier: COMMISSION_PAYMENT_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: 'bc9f0d27-5150-536c-bc52-e3750e12f79a' },
    { universalIdentifier: 'abe93764-c549-5995-b6df-c11a15b0f983', fieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: 'bc9f0d27-5150-536c-bc52-e3750e12f79a' },
    { universalIdentifier: '3da7037d-78e9-5898-80c5-abece661ae7f', fieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: 'bc9f0d27-5150-536c-bc52-e3750e12f79a' },
    { universalIdentifier: '6ce2f73c-1727-50b8-8395-dd270a64779e', fieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: '2d4bfa35-9e9c-565f-987e-165e6868ec95' },
    { universalIdentifier: 'fefae7ed-ba5c-59cf-aa64-8a63abc99019', fieldMetadataUniversalIdentifier: COMMISSION_RATE_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: '2d4bfa35-9e9c-565f-987e-165e6868ec95' },
    { universalIdentifier: 'd01e7f6e-187d-5b4e-8821-d5770b0e53b6', fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, position: 6, isVisible: true, viewFieldGroupUniversalIdentifier: '2d4bfa35-9e9c-565f-987e-165e6868ec95' },
    { universalIdentifier: '37176706-074a-528e-9319-3f2cfd6bd555', fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, position: 7, isVisible: true, viewFieldGroupUniversalIdentifier: '2d4bfa35-9e9c-565f-987e-165e6868ec95' },
    { universalIdentifier: '61a86f6f-4754-5461-acec-cd7524bfb449', fieldMetadataUniversalIdentifier: COMMISSION_PAID_AT_FIELD, position: 8, isVisible: true, viewFieldGroupUniversalIdentifier: '2d4bfa35-9e9c-565f-987e-165e6868ec95' },
    { universalIdentifier: '9820facb-6ba0-53de-98da-911ef48d1b18', fieldMetadataUniversalIdentifier: COMMISSION_PAYOUT_BATCH_FIELD, position: 9, isVisible: true, viewFieldGroupUniversalIdentifier: '2d4bfa35-9e9c-565f-987e-165e6868ec95' },
    { universalIdentifier: 'f83af7c0-0c7c-5bf9-87e1-8b30df1f137b', fieldMetadataUniversalIdentifier: COMMISSION_PAYMENT_METHOD_FIELD, position: 10, isVisible: true, viewFieldGroupUniversalIdentifier: 'bc9f0d27-5150-536c-bc52-e3750e12f79a' },
    { universalIdentifier: '0571f8f6-9ee8-5ef7-840c-e3ecca049949', fieldMetadataUniversalIdentifier: COMMISSION_PLATFORM_FIELD, position: 11, isVisible: true, viewFieldGroupUniversalIdentifier: 'bc9f0d27-5150-536c-bc52-e3750e12f79a' },
  ],
});
