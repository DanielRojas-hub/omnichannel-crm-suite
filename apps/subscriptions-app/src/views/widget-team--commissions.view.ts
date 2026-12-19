import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EARNED_AT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_NAME_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_STATUS_FIELD,
  COMMISSION_TEAM_FIELD,
  VIEW_WIDGET_TEAM_COMMISSIONS,
} from 'src/constants/universal-identifiers';

// The "Commissions" table on the team record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Commissions index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_TEAM_COMMISSIONS,
  name: 'Commissions on team page',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconCoin',
  fields: [
    { universalIdentifier: '5a91ed91-b988-57da-9083-15a8f60ca247', fieldMetadataUniversalIdentifier: COMMISSION_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '57d67823-45ed-5980-95d1-5c0ad05ce1ec', fieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '79ce245a-1456-53ee-8983-9737f5f2bdd2', fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, position: 2, isVisible: true, size: 140 },
    { universalIdentifier: '95f309fd-6818-564d-ac1d-a221d4199f0f', fieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD, position: 3, isVisible: true, size: 180 },
    { universalIdentifier: 'f427e489-2423-58ce-840c-7374a162acda', fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, position: 4, isVisible: true, size: 160 },
  ],
  filters: [
    {
      universalIdentifier: '41dfa1e8-258a-5c94-9179-223f64366299',
      fieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
