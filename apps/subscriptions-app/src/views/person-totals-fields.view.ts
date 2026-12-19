import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, ViewType, defineView } from 'twenty-sdk/define';

import {
  PERSON_BUSINESS_TOTAL_FIELD,
  PERSON_COMMISSION_TOTAL_FIELD,
  PERSON_REVENUE_TOTAL_FIELD,
  VIEW_PERSON_TOTALS_FIELDS,
} from 'src/constants/universal-identifiers';

// The customer's three totals, for the block at the top of their
// "Subscriptions" tab (person-subscriptions.page-layout-tab.ts).
export default defineView({
  universalIdentifier: VIEW_PERSON_TOTALS_FIELDS,
  name: 'Customer totals',
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: ViewType.FIELDS_WIDGET,
  fieldGroups: [
    { universalIdentifier: 'f0e86a6b-f926-58f2-b336-c37edacd5a9c', name: 'Totals', position: 0, isVisible: true },
  ],
  fields: [
    { universalIdentifier: '91aa8f1b-59e2-5a1f-83ef-7d05243ceb34', fieldMetadataUniversalIdentifier: PERSON_REVENUE_TOTAL_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: 'f0e86a6b-f926-58f2-b336-c37edacd5a9c' },
    { universalIdentifier: '4ddd7ca1-ffc3-5db7-ae56-0a1d88510668', fieldMetadataUniversalIdentifier: PERSON_COMMISSION_TOTAL_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: 'f0e86a6b-f926-58f2-b336-c37edacd5a9c' },
    { universalIdentifier: '45ef4687-ad81-5f5b-95fb-4c9bcfc6de63', fieldMetadataUniversalIdentifier: PERSON_BUSINESS_TOTAL_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: 'f0e86a6b-f926-58f2-b336-c37edacd5a9c' },
  ],
});
