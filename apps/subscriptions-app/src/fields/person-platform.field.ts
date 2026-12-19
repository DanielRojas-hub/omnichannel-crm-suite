import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import { PEOPLE_ON_PLATFORM_FIELD, PERSON_PLATFORM_FIELD, PLATFORM_OBJECT } from 'src/constants/universal-identifiers';

// The company this customer buys from — for this business, each platform is
// one of its companies. One main platform: a customer of two keeps the first,
// so the lists by platform are a guide, not a wall.
export default defineField({
  universalIdentifier: PERSON_PLATFORM_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'platform',
  label: 'Platform',
  description: 'The platform this customer buys from. The first one, if they buy from several.',
  icon: 'IconBuildingStore',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PLATFORM_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PEOPLE_ON_PLATFORM_FIELD,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'platformId',
  },
});
