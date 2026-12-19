import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  ACCESSES_ON_SUBSCRIPTION_FIELD,
  ACCESS_LOGIN_FIELD,
  ACCESS_NOTES_FIELD,
  ACCESS_PASSWORD_FIELD,
  ACCESS_SUBSCRIPTION_FIELD,
  SUBSCRIPTION_ACCESS_OBJECT,
  SUBSCRIPTION_OBJECT,
} from 'src/constants/universal-identifiers';

// THE ACCESS TO THE PROVIDER'S APP, APART FROM THE SUBSCRIPTION (#292)
//
// The login and password a customer uses in the provider's app used to be
// fields of the subscription. Twenty keeps, in every workflow run, the record
// that triggered it and, for a payment, the whole subscription it points to:
// every "Subscription expired" and every payment run carried the password, and
// an old one stayed there after it changed.
//
// Here nothing triggers on it: no workflow of the catalog and no function
// listens to `subscriptionAccess`, and the link lives on this side, so a
// subscription or a payment never embeds it (the trigger listener only pulls in
// the records a record points to). `access.test.ts` guards both.
//
// Plain text on purpose, as before: Twenty has no masked field type, and the
// agent reads it back to hand it to the customer. Out of the timeline. The
// field is `login` and not `user`: Twenty reserves `user`.
export default defineObject({
  universalIdentifier: SUBSCRIPTION_ACCESS_OBJECT,
  nameSingular: 'subscriptionAccess',
  namePlural: 'subscriptionAccesses',
  labelSingular: 'Access',
  labelPlural: 'Accesses',
  description:
    'How the customer gets into the provider\'s app for one subscription: login, password and notes. Kept apart from the subscription so that no workflow run keeps a copy.',
  icon: 'IconKey',
  isSearchable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: ACCESS_LOGIN_FIELD,
  fields: [
    {
      universalIdentifier: ACCESS_LOGIN_FIELD,
      type: FieldType.TEXT,
      label: 'Login',
      description: 'The user the customer types in the provider\'s app.',
      icon: 'IconUser',
      name: 'login',
      isAuditLogged: false,
    },
    {
      universalIdentifier: ACCESS_PASSWORD_FIELD,
      type: FieldType.TEXT,
      label: 'Password',
      description: 'Stored and shown in plain text; its changes do not go to the timeline.',
      icon: 'IconLock',
      name: 'password',
      isAuditLogged: false,
    },
    {
      universalIdentifier: ACCESS_NOTES_FIELD,
      type: FieldType.TEXT,
      label: 'Notes',
      description: 'Anything else the customer needs to get in, such as a PIN or a profile.',
      icon: 'IconNotes',
      name: 'notes',
      isAuditLogged: false,
    },
    {
      universalIdentifier: ACCESS_SUBSCRIPTION_FIELD,
      type: FieldType.RELATION,
      label: 'Subscription',
      icon: 'IconCalendarRepeat',
      name: 'subscription',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier: SUBSCRIPTION_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier: ACCESSES_ON_SUBSCRIPTION_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        // Destroying a subscription takes its access with it: credentials
        // hanging from nothing are the worst kind to keep.
        onDelete: OnDeleteAction.CASCADE,
        joinColumnName: 'subscriptionId',
      },
    },
  ],
});
