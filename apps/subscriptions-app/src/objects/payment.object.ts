import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineObject,
} from 'twenty-sdk/define';

import {
  EMPLOYEE_OBJECT,
  PAYMENTS_ON_EMPLOYEE_FIELD,
  PAYMENTS_ON_PACKAGE_FIELD,
  PAYMENTS_ON_PERSON_FIELD,
  PAYMENTS_ON_SUBSCRIPTION_FIELD,
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_BUSINESS_AMOUNT_FIELD,
  PAYMENT_COMMISSION_AMOUNT_FIELD,
  PAYMENT_COMMISSION_ISSUE_FIELD,
  PAYMENT_APPLIED_AT_FIELD,
  PAYMENT_EMPLOYEE_FIELD,
  PAYMENT_EXTENDED_UNTIL_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_NOTES_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PACKAGE_FIELD,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_PERSON_FIELD,
  PAYMENT_PLATFORM_FIELD,
  PAYMENTS_ON_PLATFORM_FIELD,
  PLATFORM_OBJECT,
  PAYMENT_REFERENCE_FIELD,
  PAYMENT_STATUS_FIELD,
  PAYMENT_SUBSCRIPTION_FIELD,
  PRICE_PACKAGE_OBJECT,
  SUBSCRIPTION_OBJECT,
} from 'src/constants/universal-identifiers';

// Money received for a subscription. Creating a confirmed payment triggers the "Payment received" workflow: the subscription is extended, a commission is registered and the customer is notified.
export default defineObject({
  universalIdentifier: PAYMENT_OBJECT,
  nameSingular: 'payment',
  namePlural: 'payments',
  labelSingular: 'Payment',
  labelPlural: 'Payments',
  description:
    'Money received for a subscription. Creating a confirmed payment triggers the "Payment received" workflow: the subscription is extended, a commission is registered and the customer is notified.',
  icon: 'IconReceipt',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD,
  fields: [
    {
      universalIdentifier: PAYMENT_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      description:
        'Filled automatically: package · amount · date.',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: PAYMENT_SUBSCRIPTION_FIELD,
      type: FieldType.RELATION,
      label: 'Subscription',
      icon: 'IconRepeat',
      name: 'subscription',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        SUBSCRIPTION_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        PAYMENTS_ON_SUBSCRIPTION_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'subscriptionId',
      },
    },
    {
      universalIdentifier: PAYMENT_PACKAGE_FIELD,
      type: FieldType.RELATION,
      label: 'Package',
      icon: 'IconPackage',
      name: 'pricePackage',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        PRICE_PACKAGE_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        PAYMENTS_ON_PACKAGE_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'pricePackageId',
      },
    },
    {
      universalIdentifier: PAYMENT_AMOUNT_FIELD,
      type: FieldType.CURRENCY,
      label: 'Amount',
      icon: 'IconCurrencyDollar',
      name: 'amount',
      isNullable: true,
    },
    {
      universalIdentifier: PAYMENT_PAID_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Paid at',
      icon: 'IconCalendarEvent',
      name: 'paidAt',
      isNullable: true,
    },
    {
      universalIdentifier: PAYMENT_METHOD_FIELD,
      type: FieldType.SELECT,
      label: 'Method',
      icon: 'IconCreditCard',
      name: 'method',
      isNullable: true,
      options: [
        { id: 'ca03dd8e-bb96-5c83-b2b8-360582dc8f93', value: 'PAYPAL', label: 'PayPal', position: 0, color: 'blue' },
        { id: 'c90a42ac-d7cc-56c9-ae7c-fcc1de142058', value: 'ZELLE', label: 'Zelle', position: 1, color: 'purple' },
        { id: '5ae08767-4f44-5eb0-872e-93035e003765', value: 'CARD', label: 'Tarjeta · Card', position: 2, color: 'green' },
        { id: '2942f8e0-a56c-5979-b984-953e923494e1', value: 'CASH', label: 'Efectivo · Cash', position: 3, color: 'yellow' },
        { id: 'e894e8a6-2b2d-54cc-8278-d9a568130c3e', value: 'TRANSFER', label: 'Transferencia · Bank transfer', position: 4, color: 'turquoise' },
        { id: '82ef2154-8091-53b6-9966-1a9c42cfb11d', value: 'OTHER', label: 'Otro · Other', position: 5, color: 'gray' },
      ],
    },
    {
      universalIdentifier: PAYMENT_REFERENCE_FIELD,
      type: FieldType.TEXT,
      label: 'Reference',
      description:
        'Transaction id, Zelle confirmation, PayPal reference…',
      icon: 'IconHash',
      name: 'reference',
    },
    {
      universalIdentifier: PAYMENT_STATUS_FIELD,
      type: FieldType.SELECT,
      label: 'Status',
      icon: 'IconProgress',
      name: 'status',
      defaultValue: "'CONFIRMED'",
      options: [
        { id: '0fa83282-b9b0-5ff1-8e16-0a4bdf06fd5f', value: 'PENDING', label: 'Pendiente · Pending', position: 0, color: 'gray' },
        { id: '757cfbda-35d8-5efd-b845-9155c0f85868', value: 'CONFIRMED', label: 'Confirmado · Confirmed', position: 1, color: 'green' },
        { id: 'e5911bd7-01cf-5927-a993-170cf13a1291', value: 'REFUNDED', label: 'Reembolsado · Refunded', position: 2, color: 'red' },
      ],
    },
    {
      universalIdentifier: PAYMENT_EMPLOYEE_FIELD,
      type: FieldType.RELATION,
      label: 'Registered by',
      description:
        'The employee who made the sale. Filled from the current user when left empty.',
      icon: 'IconUserStar',
      name: 'employee',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        EMPLOYEE_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        PAYMENTS_ON_EMPLOYEE_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'employeeId',
      },
    },
    {
      universalIdentifier: PAYMENT_APPLIED_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Applied at',
      description:
        'Set by the "Apply payment" action once the subscription has been extended. Makes the action idempotent.',
      icon: 'IconCheck',
      name: 'appliedAt',
      isNullable: true,
      isUIEditable: false,
    },
    {
      universalIdentifier: PAYMENT_EXTENDED_UNTIL_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Extended until',
      description:
        'The subscription expiry that resulted from this payment.',
      icon: 'IconCalendarTime',
      name: 'extendedUntil',
      isNullable: true,
      isUIEditable: false,
    },
    {
      universalIdentifier: PAYMENT_NOTES_FIELD,
      type: FieldType.TEXT,
      label: 'Notes',
      icon: 'IconNotes',
      name: 'notes',
    },
    // WHAT THE BUSINESS KEEPS
    // The commission this payment left and the rest, stored: a dashboard widget
    // sums one field of one object, and Twenty has no computed field. Kept by
    // `sync-payment-net` (handlers/payment-net.ts) whenever the amount, the
    // status or the commission change. Hidden from the Agent role, and never
    // audit-logged: the timeline would show them to anyone who reads payments.
    {
      universalIdentifier: PAYMENT_COMMISSION_AMOUNT_FIELD,
      type: FieldType.CURRENCY,
      label: 'Commission',
      description: 'What this payment left as commission (pending or paid). Filled by the app.',
      icon: 'IconCoins',
      name: 'commissionAmount',
      isNullable: true,
      isUIEditable: false,
      isAuditLogged: false,
    },
    {
      universalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD,
      type: FieldType.CURRENCY,
      label: 'Business keeps',
      description: 'The amount minus its commission: what the business keeps of a confirmed payment. Filled by the app.',
      icon: 'IconBuildingBank',
      name: 'businessAmount',
      isNullable: true,
      isUIEditable: false,
      isAuditLogged: false,
    },
    {
      universalIdentifier: PAYMENT_PLATFORM_FIELD,
      type: FieldType.RELATION,
      label: 'Platform',
      description: "The platform of the payment's subscription, copied by the app so payments can be grouped by platform.",
      icon: 'IconBuildingStore',
      name: 'platform',
      isNullable: true,
      isUIEditable: false,
      relationTargetObjectMetadataUniversalIdentifier: PLATFORM_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier: PAYMENTS_ON_PLATFORM_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'platformId',
      },
    },
    // THE CUSTOMER, COPIED LIKE THE PLATFORM (2026-09-26)
    // The customer of the payment's subscription, written by the app with the
    // platform (handlers/payment-net.ts) and never by hand. It exists for the
    // lists: a record page reaches two relations deep, so the Chat
    // conversation page (conversation → person → payments) and the person page
    // could not list a customer's payments through the subscription, which
    // makes three. Not audit-logged: it only ever repeats the subscription.
    {
      universalIdentifier: PAYMENT_PERSON_FIELD,
      type: FieldType.RELATION,
      label: 'Customer',
      description: "The customer of the payment's subscription, copied by the app so a customer's payments can be listed on their page and on their conversations.",
      icon: 'IconUserDollar',
      name: 'person',
      isNullable: true,
      isUIEditable: false,
      isAuditLogged: false,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier: PAYMENTS_ON_PERSON_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'personId',
      },
    },
    // WHY A SALE HAS NO COMMISSION (#226)
    // Written by the app (handlers/commission-issue.ts) and read-only for the
    // Agent role: an agent sees why their sale did not count, the owner fixes
    // it. Not audit-logged, like the money: the timeline is not where the
    // owner looks, the view "Sales without commission" is.
    {
      universalIdentifier: PAYMENT_COMMISSION_ISSUE_FIELD,
      type: FieldType.SELECT,
      label: 'Commission issue',
      description:
        'Why this sale has no commission a team payout will include. Set "Registered by" and the commission is registered in that employee\'s name; empty it to leave the sale without commission.',
      icon: 'IconAlertTriangle',
      name: 'commissionIssue',
      isNullable: true,
      isAuditLogged: false,
      options: [
        { id: '6f7ce8b1-cfb6-5016-abef-26dbf5743bd6', value: 'NO_EMPLOYEE', label: 'No employee', position: 0, color: 'red' },
        { id: '66f5541c-6ec8-555d-a6fc-d0ea336e1a08', value: 'SEVERAL_TEAMS', label: 'Several teams', position: 1, color: 'orange' },
        { id: 'fae228d9-52ee-58e4-a546-55769c16ddfc', value: 'NO_TEAM', label: 'No team', position: 2, color: 'yellow' },
      ],
    },
  ],
});
