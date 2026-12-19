import {
  AggregateOperations,
  ViewFilterOperand,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EARNED_AT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_NAME_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PAYMENT_FIELD,
  COMMISSION_PAYMENT_METHOD_FIELD,
  COMMISSION_STATUS_FIELD,
  COMMISSION_TEAM_FIELD,
  VIEW_COMMISSIONS_PENDING_BY_METHOD,
} from 'src/constants/universal-identifiers';

// What is still owed, one column per payment method, each with its total.
//
// The owner's review of the rule "only card and PayPal earn a commission",
// which applies from now on: the pending commissions born before it from cash,
// Zelle or a transfer stay pending, and this is where they are seen and voided
// by hand. A column per method, and not a filter on "the methods that do not
// earn one", because the rule is the owner's to change (per platform, or the
// COMMISSION_METHODS default): a filter written here would go stale with it.
// "No value" holds the commissions born before the method was copied; the
// Maintenance button in the settings fills them in.
export default defineView({
  universalIdentifier: VIEW_COMMISSIONS_PENDING_BY_METHOD,
  name: 'Pending by method',
  objectUniversalIdentifier: COMMISSION_OBJECT,
  type: ViewType.KANBAN,
  icon: 'IconCreditCard',
  position: 3,
  mainGroupByFieldMetadataUniversalIdentifier: COMMISSION_PAYMENT_METHOD_FIELD,
  kanbanAggregateOperation: AggregateOperations.SUM,
  kanbanAggregateOperationFieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD,
  fields: [
    { universalIdentifier: '3eeffd86-f81f-51a1-ab9d-8e1f5c28dcb2', fieldMetadataUniversalIdentifier: COMMISSION_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: 'ba8f019e-f149-5a4a-90e6-ab6fa48a11b4', fieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD, position: 1, isVisible: true, size: 180 },
    { universalIdentifier: 'edeb28d0-37ae-51bc-b053-f2dc19d736bd', fieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD, position: 2, isVisible: true, size: 180 },
    { universalIdentifier: '3cddb0ff-4e17-57c0-9c94-04d216142285', fieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD, position: 3, isVisible: true, size: 140 },
    { universalIdentifier: '58ee2e6e-af58-5a81-a2b7-8d55ad183b07', fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, position: 4, isVisible: true, size: 160 },
    { universalIdentifier: '9475d053-fa62-5525-89d0-a3c05e9d731f', fieldMetadataUniversalIdentifier: COMMISSION_PAYMENT_FIELD, position: 5, isVisible: true, size: 180 },
  ],
  filters: [
    { universalIdentifier: '4d5fbca7-9a50-531a-9dc0-53b2184bb97c', fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['PENDING'] },
  ],
  groups: [
    { universalIdentifier: '4956e050-66dc-5e4b-8f0f-82fa1db2f42c', fieldValue: 'PAYPAL', position: 0, isVisible: true },
    { universalIdentifier: '23278354-58b5-5557-a6ba-72806707e493', fieldValue: 'CARD', position: 1, isVisible: true },
    { universalIdentifier: 'be0d6aff-af6f-5e9d-9c92-a2a48f828adc', fieldValue: 'ZELLE', position: 2, isVisible: true },
    { universalIdentifier: '3b810daa-b1fa-589c-ad8d-6af401561cce', fieldValue: 'CASH', position: 3, isVisible: true },
    { universalIdentifier: 'e90074ce-cd2b-5444-affe-573e25d82bbf', fieldValue: 'TRANSFER', position: 4, isVisible: true },
    { universalIdentifier: '8ebe7a32-7100-548d-b1ed-4a3f6f984086', fieldValue: 'OTHER', position: 5, isVisible: true },
  ],
});
