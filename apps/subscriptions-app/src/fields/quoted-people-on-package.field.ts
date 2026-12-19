import { FieldType, RelationType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { PERSON_QUOTED_PACKAGE_FIELD, PRICE_PACKAGE_OBJECT, QUOTED_PEOPLE_ON_PACKAGE_FIELD } from 'src/constants/universal-identifiers';

// Inverse side of `person.quotedPackage`.
export default defineField({
  universalIdentifier: QUOTED_PEOPLE_ON_PACKAGE_FIELD,
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  type: FieldType.RELATION,
  name: 'quotedTo',
  label: 'Quoted to',
  description: 'The people this package was last quoted to.',
  icon: 'IconUsers',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier: PERSON_QUOTED_PACKAGE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
