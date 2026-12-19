import {
  FieldType,
  MetadataWritability,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineObject,
} from 'twenty-sdk/define';

import {
  PLATFORM_OBJECT,
  SERVICE_OBJECT,
  SERVICE_PLAN_OBJECT,
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  SUBSCRIPTIONS_ON_PLAN_FIELD,
  SUBSCRIPTIONS_ON_PLATFORM_FIELD,
  SUBSCRIPTIONS_ON_SERVICE_FIELD,
  SUBSCRIPTION_OBJECT,
  SUB_ACCESS_NOTES_FIELD,
  SUB_ACCESS_PASSWORD_FIELD,
  SUB_ACCESS_USER_FIELD,
  SUB_EXPIRES_AT_FIELD,
  SUB_EXTERNAL_ID_FIELD,
  SUB_PERSON_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_LAST_PAYMENT_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_PLAN_FIELD,
  SUB_IS_TRIAL_FIELD,
  SUB_REMINDER_SENT_AT_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STARTS_AT_FIELD,
  SUB_STATUS_FIELD,
} from 'src/constants/universal-identifiers';

// A person using one service of a platform. Each confirmed payment extends its expiry: from the current expiry if still active, from today if it had lapsed.
export default defineObject({
  universalIdentifier: SUBSCRIPTION_OBJECT,
  nameSingular: 'subscription',
  namePlural: 'subscriptions',
  labelSingular: 'Subscription',
  labelPlural: 'Subscriptions',
  description:
    'A person using one service of a platform. Each confirmed payment extends its expiry: from the current expiry if still active, from today if it had lapsed.',
  icon: 'IconRepeat',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
  fields: [
    {
      universalIdentifier: SUB_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      description:
        'Filled automatically: person · platform · service.',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: SUB_PERSON_FIELD,
      type: FieldType.RELATION,
      label: 'Customer',
      description: 'The person who pays: phone, conversations and timeline live there.',
      icon: 'IconUserDollar',
      name: 'person',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        SUBSCRIPTIONS_ON_PERSON_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'personId',
      },
    },
    {
      universalIdentifier: SUB_PLATFORM_FIELD,
      type: FieldType.RELATION,
      label: 'Platform',
      description: 'Copied from the service so lists and commissions stay one hop away.',
      icon: 'IconBuildingStore',
      name: 'platform',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        PLATFORM_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        SUBSCRIPTIONS_ON_PLATFORM_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'platformId',
      },
    },
    {
      universalIdentifier: SUB_SERVICE_FIELD,
      type: FieldType.RELATION,
      label: 'Service',
      icon: 'IconDeviceTv',
      name: 'service',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        SERVICE_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        SUBSCRIPTIONS_ON_SERVICE_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'serviceId',
      },
    },
    {
      universalIdentifier: SUB_PLAN_FIELD,
      type: FieldType.RELATION,
      label: 'Plan',
      description:
        'Current plan; it follows the last paid package.',
      icon: 'IconDevices',
      name: 'servicePlan',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        SERVICE_PLAN_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        SUBSCRIPTIONS_ON_PLAN_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'servicePlanId',
      },
    },
    {
      universalIdentifier: SUB_STATUS_FIELD,
      type: FieldType.SELECT,
      label: 'Status',
      icon: 'IconProgress',
      name: 'status',
      defaultValue: "'PENDING'",
      options: [
        { id: '3726fe65-cc94-536d-8aac-f0fe2bf0b32e', value: 'PENDING', label: 'Pendiente · Pending', position: 0, color: 'gray' },
        { id: 'f2d1d451-eca1-5456-9048-a8a17339ddeb', value: 'ACTIVE', label: 'Activa · Active', position: 1, color: 'green' },
        { id: '969d7007-91f9-5184-980b-0243cfa871e8', value: 'EXPIRED', label: 'Vencida · Expired', position: 2, color: 'orange' },
        { id: '9f4259f8-040b-5014-8fea-36b598df0d1e', value: 'CANCELLED', label: 'Cancelada · Cancelled', position: 3, color: 'red' },
      ],
    },
    {
      universalIdentifier: SUB_STARTS_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Starts at',
      icon: 'IconCalendarEvent',
      name: 'startsAt',
      isNullable: true,
    },
    {
      universalIdentifier: SUB_EXPIRES_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Expires at',
      icon: 'IconCalendarTime',
      name: 'expiresAt',
      isNullable: true,
    },
    {
      universalIdentifier: SUB_LAST_PAYMENT_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Last payment at',
      icon: 'IconReceipt',
      name: 'lastPaymentAt',
      isNullable: true,
    },
    // THE OLD ACCESS FIELDS (#292)
    //
    // The login, the password and the notes live in their own object now
    // (`subscription-access.object.ts`): every workflow run that a subscription
    // or a payment triggered kept them. These three stay, hidden and empty,
    // until production has moved its values with the maintenance action; then
    // a later version removes them. Only the app writes them
    // (`writability: APPLICATION`: the move empties them), nobody edits them
    // from the UI, and none goes to the timeline — emptying the notes would have
    // written the old ones there.
    {
      universalIdentifier: SUB_ACCESS_USER_FIELD,
      type: FieldType.TEXT,
      label: 'Access user (old)',
      description:
        'Moved to «Access» (#292). Empty once «Move the accesses to their own object» ran; it goes away in a later version.',
      icon: 'IconKey',
      name: 'accessUser',
      isAuditLogged: false,
      isUIEditable: false,
      writability: MetadataWritability.APPLICATION,
    },
    {
      universalIdentifier: SUB_ACCESS_PASSWORD_FIELD,
      type: FieldType.TEXT,
      label: 'Access password (old)',
      description:
        'Moved to «Access» (#292). Empty once «Move the accesses to their own object» ran; it goes away in a later version.',
      icon: 'IconLock',
      name: 'accessPassword',
      isAuditLogged: false,
      isUIEditable: false,
      writability: MetadataWritability.APPLICATION,
    },
    {
      universalIdentifier: SUB_EXTERNAL_ID_FIELD,
      type: FieldType.TEXT,
      label: 'External ID',
      description:
        'The customer\'s id or username in the provider\'s own panel, if any. Per platform, which is why it lives here and not on the person.',
      icon: 'IconId',
      name: 'externalId',
    },
    {
      universalIdentifier: SUB_ACCESS_NOTES_FIELD,
      type: FieldType.TEXT,
      label: 'Access notes (old)',
      description:
        'Moved to «Access» (#292). Empty once «Move the accesses to their own object» ran; it goes away in a later version.',
      icon: 'IconNotes',
      name: 'accessNotes',
      isAuditLogged: false,
      isUIEditable: false,
      writability: MetadataWritability.APPLICATION,
    },
    {
      universalIdentifier: SUB_IS_TRIAL_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Trial',
      description:
        'The last package applied was free. Trials get their own, faster reminders and never make a customer.',
      icon: 'IconHourglass',
      name: 'isTrial',
      defaultValue: false,
    },
    {
      universalIdentifier: SUB_REMINDER_SENT_AT_FIELD,
      type: FieldType.DATE_TIME,
      label: 'Reminder sent at',
      description:
        'When the last expiry reminder went out. The reminder workflow uses it to avoid repeating itself.',
      icon: 'IconBell',
      name: 'reminderSentAt',
      isNullable: true,
    },
  ],
});
