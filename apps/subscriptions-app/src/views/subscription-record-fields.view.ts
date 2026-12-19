import { ViewType, defineView } from 'twenty-sdk/define';

import {
  SUBSCRIPTION_OBJECT,
  SUB_ACCESS_NOTES_FIELD,
  SUB_ACCESS_PASSWORD_FIELD,
  SUB_ACCESS_USER_FIELD,
  SUB_EXTERNAL_ID_FIELD,
  SUB_IS_TRIAL_FIELD,
  SUB_PERSON_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_EXPIRES_AT_FIELD,
  SUB_LAST_PAYMENT_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_PLAN_FIELD,
  SUB_REMINDER_SENT_AT_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STARTS_AT_FIELD,
  SUB_STATUS_FIELD,
  VIEW_SUBSCRIPTION_RECORD_FIELDS,
} from 'src/constants/universal-identifiers';

// The fields of the Subscription record page, in sections. Referenced by
// the FIELDS widget of the record page layout; the sections are the
// `fieldGroups` of the view (there is no other place to put them). Trial goes
// next to the status: a trial is a subscription too, and the agent has to see
// which it is at a glance. The old access fields stay listed, hidden: a field
// missing from the view would come back as a hidden field anyway, and this way
// the group is hidden too (#292).
export default defineView({
  universalIdentifier: VIEW_SUBSCRIPTION_RECORD_FIELDS,
  name: 'Subscription record page fields',
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: ViewType.FIELDS_WIDGET,
  // In two languages, like the stages: the catalog in locales/ does not translate
  // a view's field groups (twenty-sdk: «viewFieldGroup … simply absent»).
  fieldGroups: [
    { universalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2', name: 'Servicio · Service', position: 0, isVisible: true },
    { universalIdentifier: '4711e6f8-798c-598f-8daa-862b139c3d71', name: 'Vigencia · Validity', position: 1, isVisible: true },
    // Hidden since #292: the access has its own table under the fields.
    { universalIdentifier: '38dfb61b-fc23-53a7-b248-3980968fe812', name: 'Acceso · Access', position: 2, isVisible: false },
  ],
  fields: [
    { universalIdentifier: 'abd51c7c-9cdc-5a30-b4a2-d2a86abe58b7', fieldMetadataUniversalIdentifier: SUB_NAME_FIELD, position: 0, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
    { universalIdentifier: '0e16be99-7755-5526-a2d8-90ca4d696c30', fieldMetadataUniversalIdentifier: SUB_PERSON_FIELD, position: 1, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
    { universalIdentifier: '6328218c-8853-5810-90ef-4c99614804dc', fieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD, position: 1.5, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
    { universalIdentifier: '5c84ae85-d054-517c-a2fd-ec2c6f5b63b6', fieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD, position: 2, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
    { universalIdentifier: '7927f2d8-b677-5d2d-86be-ae9c6783d736', fieldMetadataUniversalIdentifier: SUB_PLAN_FIELD, position: 3, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
    { universalIdentifier: 'f33b0d0d-1ff9-5bf2-89db-8706c1e8cbe0', fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, position: 4, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
    { universalIdentifier: '7c4f1a9e-0dd7-551d-a167-82c82df3a2c3', fieldMetadataUniversalIdentifier: SUB_IS_TRIAL_FIELD, position: 4.5, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
    { universalIdentifier: '2fd554f6-1e0e-569b-b0eb-ddcd2dcefc7b', fieldMetadataUniversalIdentifier: SUB_STARTS_AT_FIELD, position: 5, isVisible: true, viewFieldGroupUniversalIdentifier: '4711e6f8-798c-598f-8daa-862b139c3d71' },
    { universalIdentifier: '6edfb6f0-22fa-5160-a842-540fc208ce5d', fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, position: 6, isVisible: true, viewFieldGroupUniversalIdentifier: '4711e6f8-798c-598f-8daa-862b139c3d71' },
    { universalIdentifier: '259bf0da-0a1b-58ff-8c36-8ed1e2c2ef08', fieldMetadataUniversalIdentifier: SUB_LAST_PAYMENT_AT_FIELD, position: 7, isVisible: true, viewFieldGroupUniversalIdentifier: '4711e6f8-798c-598f-8daa-862b139c3d71' },
    { universalIdentifier: '253635ed-8c57-5772-bc63-42221b2d7e2d', fieldMetadataUniversalIdentifier: SUB_REMINDER_SENT_AT_FIELD, position: 8, isVisible: true, viewFieldGroupUniversalIdentifier: '4711e6f8-798c-598f-8daa-862b139c3d71' },
    { universalIdentifier: 'cbd50595-008c-577d-892a-84b11da76ec4', fieldMetadataUniversalIdentifier: SUB_ACCESS_USER_FIELD, position: 9, isVisible: false, viewFieldGroupUniversalIdentifier: '38dfb61b-fc23-53a7-b248-3980968fe812' },
    { universalIdentifier: '7819b46d-6f28-4f70-af18-50df3104aa43', fieldMetadataUniversalIdentifier: SUB_ACCESS_PASSWORD_FIELD, position: 9.5, isVisible: false, viewFieldGroupUniversalIdentifier: '38dfb61b-fc23-53a7-b248-3980968fe812' },
    { universalIdentifier: '025e5751-0918-5dd8-959c-81694e4221b4', fieldMetadataUniversalIdentifier: SUB_ACCESS_NOTES_FIELD, position: 10, isVisible: false, viewFieldGroupUniversalIdentifier: '38dfb61b-fc23-53a7-b248-3980968fe812' },
    // The customer's id in the provider's panel is not a secret: it stays, now under Service.
    { universalIdentifier: '3f97af44-c31f-554f-9ecd-2ca0f64eae91', fieldMetadataUniversalIdentifier: SUB_EXTERNAL_ID_FIELD, position: 4.8, isVisible: true, viewFieldGroupUniversalIdentifier: '3ec8ba66-3cff-5c42-add8-6bce67580de2' },
  ],
});
