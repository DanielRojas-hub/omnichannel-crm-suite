import { FieldType, RelationType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { PEOPLE_ON_PLATFORM_FIELD, PERSON_PLATFORM_FIELD, PLATFORM_OBJECT } from 'src/constants/universal-identifiers';

// Inverse side of `person.platform`.
export default defineField({
  universalIdentifier: PEOPLE_ON_PLATFORM_FIELD,
  objectUniversalIdentifier: PLATFORM_OBJECT,
  type: FieldType.RELATION,
  name: 'customers',
  label: 'Customers',
  description: 'The people whose main platform this is.',
  icon: 'IconUsers',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier: PERSON_PLATFORM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
