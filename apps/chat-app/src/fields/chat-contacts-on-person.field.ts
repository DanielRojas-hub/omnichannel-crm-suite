import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  CHAT_CONTACTS_ON_PERSON_FIELD,
  CHAT_CONTACT_OBJECT,
  CONTACT_PERSON_FIELD,
} from 'src/constants/universal-identifiers';

// Lado inverso de ChatContact → Person.
//
// Es plural a propósito: la misma persona puede ser dos contactos distintos en
// Chatwoot —uno por WhatsApp y otro por email, por ejemplo— porque Chatwoot los
// identifica por canal. Aquí se juntan bajo una sola ficha.
export default defineField({
  universalIdentifier: CHAT_CONTACTS_ON_PERSON_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'chatContacts',
  label: 'Channel contacts',
  description: 'How Chatwoot knows this person, channel by channel',
  icon: 'IconAddressBook',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: CHAT_CONTACT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: CONTACT_PERSON_FIELD,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
  isUIEditable: false,
});
