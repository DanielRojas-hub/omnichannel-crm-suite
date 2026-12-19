import { ViewType, defineView } from 'twenty-sdk/define';

import {
  PAYMENT_BUSINESS_AMOUNT_FIELD,
  PAYMENT_COMMISSION_AMOUNT_FIELD,
  PAYMENT_OBJECT,
  VIEW_PAYMENT_MONEY_FIELDS,
} from 'src/constants/universal-identifiers';

// What the payment left as commission and what the business keeps, on the
// "Commission" tab of the payment page, above the commission itself. Both
// fields are hidden from the Agent role: an agent who opens the tab sees the
// same empty notice as for the commission.
export default defineView({
  universalIdentifier: VIEW_PAYMENT_MONEY_FIELDS,
  name: 'Payment money fields',
  objectUniversalIdentifier: PAYMENT_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  // In two languages, like the stages: the catalog in locales/ does not translate
  // a view's field groups (twenty-sdk: «viewFieldGroup … simply absent»).
  fieldGroups: [
    { universalIdentifier: '1e1142d0-2bb6-5348-88c7-303ec9ff9e39', name: 'Dinero · Money', position: 0, isVisible: true },
  ],
  fields: [
    { universalIdentifier: 'd33336d6-eb55-54b8-98ef-cc631bf0a7f1', fieldMetadataUniversalIdentifier: PAYMENT_COMMISSION_AMOUNT_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: '1e1142d0-2bb6-5348-88c7-303ec9ff9e39' },
    { universalIdentifier: '91179019-affc-57ef-83b6-5fd139f83591', fieldMetadataUniversalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: '1e1142d0-2bb6-5348-88c7-303ec9ff9e39' },
  ],
});
