import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import { OPP_SERVICE_FIELD, OPPORTUNITIES_ON_SERVICE_FIELD, SERVICE_OBJECT } from 'src/constants/universal-identifiers';

// The service the lead asked about, or the one up for renewal.
export default defineField({
  universalIdentifier: OPP_SERVICE_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.RELATION,
  name: 'service',
  label: 'Service',
  icon: 'IconDeviceTv',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SERVICE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: OPPORTUNITIES_ON_SERVICE_FIELD,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'serviceId',
  },
});
