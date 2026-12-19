import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  SERVICE_PLAN_OBJECT,
  SUBSCRIPTIONS_ON_PLAN_FIELD,
  SUBSCRIPTION_OBJECT,
  SUB_PLAN_FIELD,
} from 'src/constants/universal-identifiers';

// Inverse side of `subscription.servicePlan`.
export default defineField({
  universalIdentifier: SUBSCRIPTIONS_ON_PLAN_FIELD,
  objectUniversalIdentifier:
    SERVICE_PLAN_OBJECT,
  type: FieldType.RELATION,
  name: 'subscriptions',
  label: 'Subscriptions',
  icon: 'IconRepeat',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SUBSCRIPTION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: SUB_PLAN_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
