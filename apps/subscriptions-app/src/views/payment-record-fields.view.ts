import { ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_APPLIED_AT_FIELD,
  PAYMENT_BUSINESS_AMOUNT_FIELD,
  PAYMENT_COMMISSION_AMOUNT_FIELD,
  PAYMENT_COMMISSION_ISSUE_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_EXTENDED_UNTIL_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_NOTES_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PACKAGE_FIELD,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_PERSON_FIELD,
  PAYMENT_PLATFORM_FIELD,
  PAYMENT_REFERENCE_FIELD,
  PAYMENT_STATUS_FIELD,
  PAYMENT_SUBSCRIPTION_FIELD,
  VIEW_PAYMENT_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Payment record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_PAYMENT_RECORD_FIELDS,
  name: 'Payment record page fields',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378', name: 'Payment', position: 0, isVisible: true },
    { universalIdentifier: 'b5d0ea90-1a31-569c-8549-47dbe8d80e55', name: 'Sale', position: 1, isVisible: true },
    { universalIdentifier: '084dd567-b569-52cd-a59a-0535434af6cd', name: 'Result', position: 2, isVisible: true },
  ],
  fields: [
    { universalIdentifier: 'fe2c31d2-b712-5476-b683-48b7412f17ba', fieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: '4ecb851f-811a-5b96-ac2a-d15d89c2d53c', fieldMetadataUniversalIdentifier: PAYMENT_SUBSCRIPTION_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    // Right after the subscription it is copied from (2026-09-26). Listed, or the
    // widget would show it on its own wherever new fields land.
    { universalIdentifier: '9ad6c763-0403-5654-90dc-892725051cd9', fieldMetadataUniversalIdentifier: PAYMENT_PERSON_FIELD, position: 1.5, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: '8bdb2946-704d-506b-8dc1-819af526d742', fieldMetadataUniversalIdentifier: PAYMENT_PACKAGE_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: '4d393cb6-420d-5da4-8840-aa4fd7a7ab3a', fieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: '1c78b746-102a-5649-9433-98f6bf73bb5c', fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: '4d0e65ba-c9b9-5d1b-83c0-34b96e650a36', fieldMetadataUniversalIdentifier: PAYMENT_METHOD_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: '37667f8e-b59d-528b-9854-92f18600acd1', fieldMetadataUniversalIdentifier: PAYMENT_REFERENCE_FIELD, position: 6, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: '4c2f53ef-be2f-5605-8570-a0b001e87f3b', fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, position: 7, isVisible: true, viewFieldGroupUniversalIdentifier: '6e267382-650a-50b7-9b99-a8b04a095378' },
    { universalIdentifier: 'a67a2e17-7caf-55b1-8133-b058c9d6f661', fieldMetadataUniversalIdentifier: PAYMENT_EMPLOYEE_FIELD, position: 8, isVisible: true, viewFieldGroupUniversalIdentifier: 'b5d0ea90-1a31-569c-8549-47dbe8d80e55' },
    { universalIdentifier: 'fa20015a-0fe2-5df9-95a9-17255c2df52f', fieldMetadataUniversalIdentifier: PAYMENT_NOTES_FIELD, position: 9, isVisible: true, viewFieldGroupUniversalIdentifier: 'b5d0ea90-1a31-569c-8549-47dbe8d80e55' },
    { universalIdentifier: '6382463b-5964-5f36-be27-3a23cffda727', fieldMetadataUniversalIdentifier: PAYMENT_APPLIED_AT_FIELD, position: 10, isVisible: true, viewFieldGroupUniversalIdentifier: '084dd567-b569-52cd-a59a-0535434af6cd' },
    { universalIdentifier: 'f1125b9d-8037-5ad6-b63d-d8cdddb5fd42', fieldMetadataUniversalIdentifier: PAYMENT_EXTENDED_UNTIL_FIELD, position: 11, isVisible: true, viewFieldGroupUniversalIdentifier: '084dd567-b569-52cd-a59a-0535434af6cd' },
    { universalIdentifier: '2ab18e1e-62d7-5ac3-ba46-bf7189620f8f', fieldMetadataUniversalIdentifier: PAYMENT_PLATFORM_FIELD, position: 12, isVisible: true, viewFieldGroupUniversalIdentifier: 'b5d0ea90-1a31-569c-8549-47dbe8d80e55' },
    // Listed and hidden: the widget shows new fields by default, and the money
    // belongs to the "Commission" tab, where the Agent meets the notice instead.
    { universalIdentifier: '0855335e-7632-55f8-97f8-796626c01f45', fieldMetadataUniversalIdentifier: PAYMENT_COMMISSION_AMOUNT_FIELD, position: 13, isVisible: false, viewFieldGroupUniversalIdentifier: '084dd567-b569-52cd-a59a-0535434af6cd' },
    { universalIdentifier: '5900a498-a04e-544a-8572-55387811921e', fieldMetadataUniversalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD, position: 14, isVisible: false, viewFieldGroupUniversalIdentifier: '084dd567-b569-52cd-a59a-0535434af6cd' },
    // In the sale, with "Registered by": setting that one is what fixes this one
    // (#226). The agent reads it; only the app and the owner change it.
    { universalIdentifier: 'cf9df39b-a291-54da-9d7f-dd45b3f35807', fieldMetadataUniversalIdentifier: PAYMENT_COMMISSION_ISSUE_FIELD, position: 15, isVisible: true, viewFieldGroupUniversalIdentifier: 'b5d0ea90-1a31-569c-8549-47dbe8d80e55' },
  ],
});
