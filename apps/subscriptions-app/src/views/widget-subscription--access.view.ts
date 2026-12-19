import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  ACCESS_LOGIN_FIELD,
  ACCESS_NOTES_FIELD,
  ACCESS_PASSWORD_FIELD,
  ACCESS_SUBSCRIPTION_FIELD,
  SUBSCRIPTION_ACCESS_OBJECT,
  VIEW_WIDGET_SUBSCRIPTION_ACCESS,
} from 'src/constants/universal-identifiers';

// The «Access» table on the subscription record page (#292): where the login
// and password used to be a group of fields. TABLE_WIDGET, like Payments, so it
// stays out of the view pickers; the filter scopes it to the record open.
export default defineView({
  universalIdentifier: VIEW_WIDGET_SUBSCRIPTION_ACCESS,
  name: 'Access on subscription page',
  objectUniversalIdentifier: SUBSCRIPTION_ACCESS_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconKey',
  fields: [
    { universalIdentifier: '69916cb3-9683-537c-acf7-257afb08324b', fieldMetadataUniversalIdentifier: ACCESS_LOGIN_FIELD, position: 0, isVisible: true, size: 200 },
    { universalIdentifier: 'b782b6ac-9170-5b16-8781-2509881028b0', fieldMetadataUniversalIdentifier: ACCESS_PASSWORD_FIELD, position: 1, isVisible: true, size: 200 },
    { universalIdentifier: '357b9171-f99b-5bde-8e82-136599cb1c41', fieldMetadataUniversalIdentifier: ACCESS_NOTES_FIELD, position: 2, isVisible: true, size: 260 },
  ],
  filters: [
    {
      universalIdentifier: 'aa436387-24a7-581a-accf-59316064a681',
      fieldMetadataUniversalIdentifier: ACCESS_SUBSCRIPTION_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
