import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  PLATFORM_OBJECT,
  SERVICES_ON_PLATFORM_FIELD,
  SERVICE_OBJECT,
  SERVICE_PLATFORM_FIELD,
} from 'src/constants/universal-identifiers';

// Inverse side of `service.platform`.
export default defineField({
  universalIdentifier: SERVICES_ON_PLATFORM_FIELD,
  objectUniversalIdentifier:
    PLATFORM_OBJECT,
  type: FieldType.RELATION,
  name: 'services',
  label: 'Services',
  icon: 'IconDeviceTv',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SERVICE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: SERVICE_PLATFORM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
