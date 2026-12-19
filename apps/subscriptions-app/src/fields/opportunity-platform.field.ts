import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import { OPP_PLATFORM_FIELD, OPPORTUNITIES_ON_PLATFORM_FIELD, PLATFORM_OBJECT } from 'src/constants/universal-identifiers';

// What is being sold, one hop each: platform, service, package, subscription.
export default defineField({
  universalIdentifier: OPP_PLATFORM_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.RELATION,
  name: 'platform',
  label: 'Platform',
  icon: 'IconBuildingStore',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PLATFORM_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: OPPORTUNITIES_ON_PLATFORM_FIELD,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'platformId',
  },
});
