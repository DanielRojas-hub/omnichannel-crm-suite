import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineObject,
} from 'twenty-sdk/define';

import {
  EMPLOYEE_OBJECT,
  PAYOUTS_ON_EMPLOYEE_FIELD,
  PAYOUTS_ON_TEAM_FIELD,
  PAYOUTS_PAID_ON_MEMBER_FIELD,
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
  TEAM_OBJECT,
} from 'src/constants/universal-identifiers';

// Money paid to one employee in one payout run. "Pay the team" creates one payout per active member of the team.
export default defineObject({
  universalIdentifier: PAYOUT_OBJECT,
  nameSingular: 'payout',
  namePlural: 'payouts',
  labelSingular: 'Payout',
  labelPlural: 'Payouts',
  description:
    'Money paid to one employee in one payout run. "Pay the team" creates one payout per active member of the team.',
  icon: 'IconCash',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: PAYOUT_NAME_FIELD,
  fields: [
    {
      universalIdentifier: PAYOUT_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: PAYOUT_TEAM_FIELD,
      type: FieldType.RELATION,
      label: 'Team',
      icon: 'IconUsersGroup',
      name: 'team',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        TEAM_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        PAYOUTS_ON_TEAM_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'teamId',
      },
    },
    {
      universalIdentifier: PAYOUT_EMPLOYEE_FIELD,
      type: FieldType.RELATION,
      label: 'Employee',
      icon: 'IconUserStar',
      name: 'employee',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        EMPLOYEE_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        PAYOUTS_ON_EMPLOYEE_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'employeeId',
      },
    },
    {
      universalIdentifier: PAYOUT_AMOUNT_FIELD,
      type: FieldType.CURRENCY,
      label: 'Amount',
      icon: 'IconCurrencyDollar',
      name: 'amount',
      isNullable: true,
    },
    {
      universalIdentifier: PAYOUT_PAID_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Paid at',
      icon: 'IconCalendarEvent',
      name: 'paidAt',
      isNullable: true,
    },
    {
      universalIdentifier: PAYOUT_PAID_BY_FIELD,
      type: FieldType.RELATION,
      label: 'Paid by',
      icon: 'IconUserCircle',
      name: 'paidBy',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        PAYOUTS_PAID_ON_MEMBER_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'paidById',
      },
    },
    {
      universalIdentifier: PAYOUT_METHOD_FIELD,
      type: FieldType.SELECT,
      label: 'Method',
      icon: 'IconCreditCard',
      name: 'method',
      isNullable: true,
      options: [
        { id: 'd9d95e4a-c255-5c5f-830b-4d1263b07b7f', value: 'PAYPAL', label: 'PayPal', position: 0, color: 'blue' },
        { id: '356e48a4-4c67-51f6-809e-2ef437b57892', value: 'ZELLE', label: 'Zelle', position: 1, color: 'purple' },
        { id: '2a4ee385-de46-54a5-bc11-98a2484bf030', value: 'CARD', label: 'Tarjeta · Card', position: 2, color: 'green' },
        { id: 'fbc82191-1548-59ac-8492-4fee31fb0635', value: 'CASH', label: 'Efectivo · Cash', position: 3, color: 'yellow' },
        { id: '4caf8b7b-f3d0-554f-86ea-93f9a64f8fdb', value: 'TRANSFER', label: 'Transferencia · Bank transfer', position: 4, color: 'turquoise' },
        { id: 'e0e35529-730d-5c71-80f4-1a2ede1cdf72', value: 'OTHER', label: 'Otro · Other', position: 5, color: 'gray' },
      ],
    },
    {
      universalIdentifier: PAYOUT_REFERENCE_FIELD,
      type: FieldType.TEXT,
      label: 'Reference',
      icon: 'IconHash',
      name: 'reference',
    },
    {
      universalIdentifier: PAYOUT_BATCH_FIELD,
      type: FieldType.TEXT,
      label: 'Payout batch',
      description:
        'Shared by every payout of the same run, and by the commissions it settled.',
      icon: 'IconHash',
      name: 'payoutBatch',
    },
    {
      universalIdentifier: PAYOUT_COMMISSION_COUNT_FIELD,
      type: FieldType.NUMBER,
      label: 'Commissions settled',
      icon: 'IconCoin',
      name: 'commissionCount',
      isNullable: true,
    },
    {
      universalIdentifier: PAYOUT_NOTES_FIELD,
      type: FieldType.TEXT,
      label: 'Notes',
      icon: 'IconNotes',
      name: 'notes',
    },
  ],
});
