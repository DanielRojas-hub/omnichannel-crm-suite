import { ViewType, defineView } from 'twenty-sdk/define';

import {
  PACKAGE_BONUS_FIELD,
  PACKAGE_DURATION_FIELD,
  PACKAGE_DURATION_UNIT_FIELD,
  PACKAGE_IS_ACTIVE_FIELD,
  PACKAGE_NAME_FIELD,
  PACKAGE_PLAN_FIELD,
  PACKAGE_PRICE_FIELD,
  PACKAGE_PRICE_TIER_FIELD,
  PACKAGE_SORT_ORDER_FIELD,
  PRICE_PACKAGE_OBJECT,
  VIEW_PACKAGE_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Package record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them).
export default defineView({
  universalIdentifier: VIEW_PACKAGE_RECORD_FIELDS,
  name: 'Package record page fields',
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: 'e7d5f930-bcde-505b-971e-d428131cfd95', name: 'Details', position: 0, isVisible: true },
    { universalIdentifier: '09730750-d69f-5eab-880d-eb8d70a2bb38', name: 'Pricing', position: 1, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '118a31db-b20d-5e49-ac96-08a7230d9bda', fieldMetadataUniversalIdentifier: PACKAGE_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: 'e7d5f930-bcde-505b-971e-d428131cfd95' },
    { universalIdentifier: 'fade3c58-6252-5e51-84e2-d963ac26822a', fieldMetadataUniversalIdentifier: PACKAGE_PLAN_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: 'e7d5f930-bcde-505b-971e-d428131cfd95' },
    { universalIdentifier: '17af7009-8011-5ee7-9da8-d776848768f0', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_TIER_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: 'e7d5f930-bcde-505b-971e-d428131cfd95' },
    { universalIdentifier: 'e524ee2a-e30b-54ef-9da1-41705a7ee0c8', fieldMetadataUniversalIdentifier: PACKAGE_IS_ACTIVE_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: 'e7d5f930-bcde-505b-971e-d428131cfd95' },
    { universalIdentifier: 'a2b9313a-ebd2-51fd-b60f-a1f3e6e7af22', fieldMetadataUniversalIdentifier: PACKAGE_SORT_ORDER_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: 'e7d5f930-bcde-505b-971e-d428131cfd95' },
    { universalIdentifier: 'a1863016-04ef-5696-9d35-28b9be0db8d8', fieldMetadataUniversalIdentifier: PACKAGE_PRICE_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: '09730750-d69f-5eab-880d-eb8d70a2bb38' },
    { universalIdentifier: 'cbab1d8f-fa7b-5939-a637-72ef9ed2614e', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_FIELD, position: 6, isVisible: true, viewFieldGroupUniversalIdentifier: '09730750-d69f-5eab-880d-eb8d70a2bb38' },
    { universalIdentifier: '8bb5f9c2-7e51-58d8-8bd3-0d6a2ded9717', fieldMetadataUniversalIdentifier: PACKAGE_DURATION_UNIT_FIELD, position: 6.5, isVisible: true, viewFieldGroupUniversalIdentifier: '09730750-d69f-5eab-880d-eb8d70a2bb38' },
    { universalIdentifier: '8a569c1b-5157-5326-ba97-ab6191fc30e1', fieldMetadataUniversalIdentifier: PACKAGE_BONUS_FIELD, position: 7, isVisible: true, viewFieldGroupUniversalIdentifier: '09730750-d69f-5eab-880d-eb8d70a2bb38' },
  ],
});
