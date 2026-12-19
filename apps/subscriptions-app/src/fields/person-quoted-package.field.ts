import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import { PERSON_QUOTED_PACKAGE_FIELD, PRICE_PACKAGE_OBJECT, QUOTED_PEOPLE_ON_PACKAGE_FIELD } from 'src/constants/universal-identifiers';

// The package last quoted to this person. The payment forms start from it.
export default defineField({
  universalIdentifier: PERSON_QUOTED_PACKAGE_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'quotedPackage',
  label: 'Quoted package',
  description: 'The package last quoted. The payment forms start from it.',
  icon: 'IconPackage',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: QUOTED_PEOPLE_ON_PACKAGE_FIELD,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'quotedPackageId',
  },
});
