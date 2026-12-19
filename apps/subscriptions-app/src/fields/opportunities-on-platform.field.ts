import { FieldType, RelationType, defineField } from 'twenty-sdk/define';
import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import { OPPORTUNITIES_ON_PLATFORM_FIELD, PLATFORM_OBJECT, OPP_PLATFORM_FIELD } from 'src/constants/universal-identifiers';

// Inverse side of `opportunity.platform`.
export default defineField({
  universalIdentifier: OPPORTUNITIES_ON_PLATFORM_FIELD,
  objectUniversalIdentifier: PLATFORM_OBJECT,
  type: FieldType.RELATION,
  name: 'opportunities',
  label: 'Opportunities',
  icon: 'IconTargetArrow',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier: OPP_PLATFORM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
