import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  SERVICE_OBJECT,
  SUBSCRIPTIONS_ON_SERVICE_FIELD,
  SUBSCRIPTION_OBJECT,
  SUB_SERVICE_FIELD,
} from 'src/constants/universal-identifiers';

// Inverse side of `subscription.service`.
export default defineField({
  universalIdentifier: SUBSCRIPTIONS_ON_SERVICE_FIELD,
  objectUniversalIdentifier:
    SERVICE_OBJECT,
  type: FieldType.RELATION,
  name: 'subscriptions',
  label: 'Subscriptions',
  icon: 'IconRepeat',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SUBSCRIPTION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
