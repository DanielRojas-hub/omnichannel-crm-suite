import { FieldType, RelationType, defineField } from 'twenty-sdk/define';
import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import { OPPORTUNITIES_ON_PACKAGE_FIELD, PRICE_PACKAGE_OBJECT, OPP_PACKAGE_FIELD } from 'src/constants/universal-identifiers';

// Inverse side of `opportunity.pricePackage`.
export default defineField({
  universalIdentifier: OPPORTUNITIES_ON_PACKAGE_FIELD,
  objectUniversalIdentifier: PRICE_PACKAGE_OBJECT,
  type: FieldType.RELATION,
  name: 'opportunities',
  label: 'Opportunities',
  icon: 'IconTargetArrow',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier: OPP_PACKAGE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
