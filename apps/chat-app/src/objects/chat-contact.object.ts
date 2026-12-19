import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineObject,
} from 'twenty-sdk/define';

import {
  CHAT_CONTACTS_ON_PERSON_FIELD,
  CHAT_CONTACT_OBJECT,
  CONTACT_ADDITIONAL_ATTRS_FIELD,
  CONTACT_CHATWOOT_ID_FIELD,
  CONTACT_CUSTOM_ATTRS_FIELD,
  CONTACT_EMAIL_FIELD,
  CONTACT_IDENTIFIER_FIELD,
  CONTACT_IS_LIVE_FIELD,
  CONTACT_NAME_FIELD,
  CONTACT_PERSON_FIELD,
  CONTACT_PHONE_FIELD,
} from 'src/constants/universal-identifiers';

// El contacto **de canal**: quién es esta persona para Chatwoot.
//
// Hasta ahora no existía ningún `chatwootContactId` en todo el sistema, así que
// cada conversación nueva volvía a adivinar a qué `Person` pertenecía buscando
// por email o por los últimos 9 dígitos del teléfono. Funciona la primera vez y
// se rompe en cuanto alguien renombra el contacto en Chatwoot o hay dos personas
// que comparten email.
//
// Con este objeto el enlace se hace **una vez** y queda guardado:
//
//   Chatwoot Contact ──1:1──▶ chatContact ──N:1──▶ Person (Twenty)
//
// Reparto de autoridad: Chatwoot manda en el contacto de canal (es quien habla
// con él), Twenty manda en la persona. Cuando la resolución es ambigua el
// `person` queda vacío y lo resuelve el agente con un clic, igual que antes.
export default defineObject({
  universalIdentifier: CHAT_CONTACT_OBJECT,
  nameSingular: 'chatContact',
  namePlural: 'chatContacts',
  labelSingular: 'Channel contact',
  labelPlural: 'Channel contacts',
  description:
    'Who this person is for Chatwoot, and which CRM record they map to',
  icon: 'IconAddressBook',
  isSearchable: true,
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: CONTACT_NAME_FIELD,
  fields: [
    {
      universalIdentifier: CONTACT_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      description: 'As Chatwoot knows them, which is not always how the CRM does',
      icon: 'IconUser',
      name: 'name',
    },
    {
      universalIdentifier: CONTACT_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      description:
        'The stable key that avoids guessing the link again on every conversation',
      icon: 'IconHash',
      name: 'chatwootContactId',
    },
    {
      universalIdentifier: CONTACT_EMAIL_FIELD,
      type: FieldType.TEXT,
      label: 'Email',
      icon: 'IconMail',
      name: 'email',
      isSearchable: true,
    },
    {
      universalIdentifier: CONTACT_PHONE_FIELD,
      type: FieldType.TEXT,
      label: 'Phone',
      description:
        'With its country code, as Chatwoot stores it (+58412…). Twenty stores it without; the match compares the last 9 digits.',
      icon: 'IconPhone',
      name: 'phone',
      isSearchable: true,
    },
    {
      universalIdentifier: CONTACT_IDENTIFIER_FIELD,
      type: FieldType.TEXT,
      label: 'External identifier',
      description:
        'Chatwoot\'s `identifier`: the id the customer\'s own system gives them, when there is one',
      icon: 'IconFingerprint',
      name: 'identifier',
      isSearchable: true,
    },
    {
      universalIdentifier: CONTACT_CUSTOM_ATTRS_FIELD,
      type: FieldType.RAW_JSON,
      label: 'Custom attributes',
      description: 'The contact\'s `custom_attributes` in Chatwoot',
      icon: 'IconCode',
      name: 'customAttributes',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONTACT_ADDITIONAL_ATTRS_FIELD,
      type: FieldType.RAW_JSON,
      label: 'Additional attributes',
      description:
        'City, country, company and social profiles, as Chatwoot collects them',
      icon: 'IconMapPin',
      name: 'additionalAttributes',
      isAuditLogged: false,
    },
    {
      universalIdentifier: CONTACT_IS_LIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Still in Chatwoot',
      description:
        'Turned off when the contact disappears from Chatwoot, instead of deleting the record: its link to the person and its history are kept. The sweep maintains it, and only gives up on a 404 for that specific contact.',
      icon: 'IconPlugConnectedX',
      name: 'isLive',
      isAuditLogged: false,
      defaultValue: true,
      isUIEditable: false,
    },
    {
      universalIdentifier: CONTACT_PERSON_FIELD,
      type: FieldType.RELATION,
      label: 'Person',
      description:
        'The CRM record. Empty while resolution is ambiguous: we would rather the agent decides than guess wrong.',
      icon: 'IconUserCircle',
      name: 'person',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        CHAT_CONTACTS_ON_PERSON_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'personId',
      },
    },
  ],
});
