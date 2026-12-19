import { FieldType, RelationType, defineField } from 'twenty-sdk/define';
import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import { OPPORTUNITIES_ON_SERVICE_FIELD, SERVICE_OBJECT, OPP_SERVICE_FIELD } from 'src/constants/universal-identifiers';

// Inverse side of `opportunity.service`.
export default defineField({
  universalIdentifier: OPPORTUNITIES_ON_SERVICE_FIELD,
  objectUniversalIdentifier: SERVICE_OBJECT,
  type: FieldType.RELATION,
  name: 'opportunities',
  label: 'Opportunities',
  icon: 'IconTargetArrow',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier: OPP_SERVICE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
