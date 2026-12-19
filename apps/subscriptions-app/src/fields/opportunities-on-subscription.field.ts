import { FieldType, RelationType, defineField } from 'twenty-sdk/define';
import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import { OPPORTUNITIES_ON_SUBSCRIPTION_FIELD, SUBSCRIPTION_OBJECT, OPP_SUBSCRIPTION_FIELD } from 'src/constants/universal-identifiers';

// Inverse side of `opportunity.subscription`.
export default defineField({
  universalIdentifier: OPPORTUNITIES_ON_SUBSCRIPTION_FIELD,
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: FieldType.RELATION,
  name: 'opportunities',
  label: 'Opportunities',
  icon: 'IconTargetArrow',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier: OPP_SUBSCRIPTION_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
