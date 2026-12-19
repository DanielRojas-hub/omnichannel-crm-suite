import { ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYOUT_AMOUNT_FIELD,
  PAYOUT_BATCH_FIELD,
  PAYOUT_COMMISSION_COUNT_FIELD,
  PAYOUT_EMPLOYEE_FIELD,
  PAYOUT_METHOD_FIELD,
  PAYOUT_NAME_FIELD,
  PAYOUT_NOTES_FIELD,
  PAYOUT_OBJECT,
  PAYOUT_PAID_AT_FIELD,
  PAYOUT_PAID_BY_FIELD,
  PAYOUT_REFERENCE_FIELD,
  PAYOUT_TEAM_FIELD,
  VIEW_PAYOUT_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Payout record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_PAYOUT_RECORD_FIELDS,
  name: 'Payout record page fields',
  objectUniversalIdentifier: PAYOUT_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  // In two languages, like the stages: the catalog in locales/ does not translate
  // a view's field groups (twenty-sdk: «viewFieldGroup … simply absent»).
  fieldGroups: [
    { universalIdentifier: 'ff24536d-8d80-5a63-a482-e86cd1e5b111', name: 'Detalles · Details', position: 0, isVisible: true },
    { universalIdentifier: 'a6908294-1532-57b1-bf83-1734c74dd747', name: 'Liquidación · Settlement', position: 1, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '996b3dc5-4568-5c56-beef-01115f244b49', fieldMetadataUniversalIdentifier: PAYOUT_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: 'ff24536d-8d80-5a63-a482-e86cd1e5b111' },
    { universalIdentifier: '00ddcc12-6b7d-5eaf-a9b3-8d19c0881e2f', fieldMetadataUniversalIdentifier: PAYOUT_TEAM_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: 'ff24536d-8d80-5a63-a482-e86cd1e5b111' },
    { universalIdentifier: '04b613b7-f98f-5d3a-8008-50c6aa2309bf', fieldMetadataUniversalIdentifier: PAYOUT_EMPLOYEE_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: 'ff24536d-8d80-5a63-a482-e86cd1e5b111' },
    { universalIdentifier: 'e20e6657-18ae-5c95-80cf-dab4564a5784', fieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: 'ff24536d-8d80-5a63-a482-e86cd1e5b111' },
    { universalIdentifier: '7bfaedc1-1552-59f5-955c-2528b894b84b', fieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: 'ff24536d-8d80-5a63-a482-e86cd1e5b111' },
    { universalIdentifier: 'f1e15629-f2b3-54c0-97a1-a2a4e2b9876e', fieldMetadataUniversalIdentifier: PAYOUT_PAID_BY_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: 'ff24536d-8d80-5a63-a482-e86cd1e5b111' },
    { universalIdentifier: '32730d14-be76-582b-9a52-3e2e0ede25f9', fieldMetadataUniversalIdentifier: PAYOUT_METHOD_FIELD, position: 6, isVisible: true, viewFieldGroupUniversalIdentifier: 'a6908294-1532-57b1-bf83-1734c74dd747' },
    { universalIdentifier: '2eceaa2c-7e57-5f21-b454-2804ffdb278f', fieldMetadataUniversalIdentifier: PAYOUT_REFERENCE_FIELD, position: 7, isVisible: true, viewFieldGroupUniversalIdentifier: 'a6908294-1532-57b1-bf83-1734c74dd747' },
    { universalIdentifier: 'c374c7e3-9fea-5102-86ff-5472bbe9e32e', fieldMetadataUniversalIdentifier: PAYOUT_BATCH_FIELD, position: 8, isVisible: true, viewFieldGroupUniversalIdentifier: 'a6908294-1532-57b1-bf83-1734c74dd747' },
    { universalIdentifier: '29b99dff-38ab-5068-b943-abc6d359f8d6', fieldMetadataUniversalIdentifier: PAYOUT_COMMISSION_COUNT_FIELD, position: 9, isVisible: true, viewFieldGroupUniversalIdentifier: 'a6908294-1532-57b1-bf83-1734c74dd747' },
    { universalIdentifier: '187b3aec-e718-545a-8dc7-d12de9a45c84', fieldMetadataUniversalIdentifier: PAYOUT_NOTES_FIELD, position: 10, isVisible: true, viewFieldGroupUniversalIdentifier: 'a6908294-1532-57b1-bf83-1734c74dd747' },
  ],
});
