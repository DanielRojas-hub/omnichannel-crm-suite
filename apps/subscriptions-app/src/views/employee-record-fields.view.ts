import { ViewType, defineView } from 'twenty-sdk/define';

import {
  EMPLOYEE_IS_ACTIVE_FIELD,
  EMPLOYEE_JOINED_AT_FIELD,
  EMPLOYEE_MEMBER_FIELD,
  EMPLOYEE_NAME_FIELD,
  EMPLOYEE_OBJECT,
  EMPLOYEE_TEAM_FIELD,
  VIEW_EMPLOYEE_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Employee record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_EMPLOYEE_RECORD_FIELDS,
  name: 'Employee record page fields',
  objectUniversalIdentifier: EMPLOYEE_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: '02dff0dd-590a-552e-9e6a-3beba4766e9c', name: 'Details', position: 0, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '5a52efa6-34b5-5f2e-82f4-3f9a5ae14ed9', fieldMetadataUniversalIdentifier: EMPLOYEE_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: '02dff0dd-590a-552e-9e6a-3beba4766e9c' },
    { universalIdentifier: 'c2d60525-e8d8-5983-ae32-3b1e1399cfb4', fieldMetadataUniversalIdentifier: EMPLOYEE_MEMBER_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: '02dff0dd-590a-552e-9e6a-3beba4766e9c' },
    { universalIdentifier: '66c85aa7-7108-5a15-bc42-6bf28ae94eb0', fieldMetadataUniversalIdentifier: EMPLOYEE_TEAM_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: '02dff0dd-590a-552e-9e6a-3beba4766e9c' },
    { universalIdentifier: 'bb55db89-57d0-5417-b1a7-4e465dceb402', fieldMetadataUniversalIdentifier: EMPLOYEE_IS_ACTIVE_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: '02dff0dd-590a-552e-9e6a-3beba4766e9c' },
    { universalIdentifier: '5a040c10-4aef-5aa7-abbd-5cfc9dccb56a', fieldMetadataUniversalIdentifier: EMPLOYEE_JOINED_AT_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: '02dff0dd-590a-552e-9e6a-3beba4766e9c' },
  ],
});
