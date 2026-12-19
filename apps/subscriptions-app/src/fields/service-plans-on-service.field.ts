import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  PLANS_ON_SERVICE_FIELD,
  PLAN_SERVICE_FIELD,
  SERVICE_OBJECT,
  SERVICE_PLAN_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `servicePlan.service`.
export default defineField({
  universalIdentifier: PLANS_ON_SERVICE_FIELD,
  objectUniversalIdentifier:
    SERVICE_OBJECT,
  type: FieldType.RELATION,
  name: 'servicePlans',
  label: 'Plans',
  icon: 'IconDevices',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SERVICE_PLAN_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PLAN_SERVICE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
