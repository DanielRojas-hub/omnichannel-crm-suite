import { ViewType, defineView } from 'twenty-sdk/define';

import {
  TEAM_DESCRIPTION_FIELD,
  TEAM_IS_ACTIVE_FIELD,
  TEAM_NAME_FIELD,
  TEAM_OBJECT,
  TEAM_PLATFORM_FIELD,
  VIEW_TEAM_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Team record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_TEAM_RECORD_FIELDS,
  name: 'Team record page fields',
  objectUniversalIdentifier: TEAM_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: 'fbe6384f-29c5-50a0-a7ce-9392614af61c', name: 'Details', position: 0, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '0ddae967-569b-5018-a6c1-0dde1cfd8fee', fieldMetadataUniversalIdentifier: TEAM_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: 'fbe6384f-29c5-50a0-a7ce-9392614af61c' },
    { universalIdentifier: 'c3225f83-7c5e-57a6-b71a-a346065b221a', fieldMetadataUniversalIdentifier: TEAM_PLATFORM_FIELD, position: 0.5, isVisible: true, viewFieldGroupUniversalIdentifier: 'fbe6384f-29c5-50a0-a7ce-9392614af61c' },
    { universalIdentifier: 'e1f0deb2-2443-553b-9d8c-4565d1cc538a', fieldMetadataUniversalIdentifier: TEAM_DESCRIPTION_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: 'fbe6384f-29c5-50a0-a7ce-9392614af61c' },
    { universalIdentifier: 'a27eecf7-53ef-5434-b129-6e3447a9423d', fieldMetadataUniversalIdentifier: TEAM_IS_ACTIVE_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: 'fbe6384f-29c5-50a0-a7ce-9392614af61c' },
  ],
});
