import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import { OPP_PACKAGE_FIELD, OPPORTUNITIES_ON_PACKAGE_FIELD, PRICE_PACKAGE_OBJECT } from 'src/constants/universal-identifiers';

// The package quoted, or the one that won.
export default defineField({
  universalIdentifier: OPP_PACKAGE_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.RELATION,
  name: 'pricePackage',
  label: 'Package',
  icon: 'IconPackage',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: OPPORTUNITIES_ON_PACKAGE_FIELD,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'pricePackageId',
  },
});
