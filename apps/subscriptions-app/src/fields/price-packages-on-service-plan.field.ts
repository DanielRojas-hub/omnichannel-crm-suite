import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  PACKAGES_ON_PLAN_FIELD,
  PACKAGE_PLAN_FIELD,
  PRICE_PACKAGE_OBJECT,
  SERVICE_PLAN_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `pricePackage.servicePlan`.
export default defineField({
  universalIdentifier: PACKAGES_ON_PLAN_FIELD,
  objectUniversalIdentifier:
    SERVICE_PLAN_OBJECT,
  type: FieldType.RELATION,
  name: 'pricePackages',
  label: 'Packages',
  icon: 'IconPackage',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PACKAGE_PLAN_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
