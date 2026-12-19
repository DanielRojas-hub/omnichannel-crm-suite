import { FieldType, RelationType, defineField } from 'twenty-sdk/define';
import {
  PLATFORM_OBJECT,
  SUBSCRIPTIONS_ON_PLATFORM_FIELD,
  SUBSCRIPTION_OBJECT,
  SUB_PLATFORM_FIELD,
} from 'src/constants/universal-identifiers';

// Inverse side of `subscription.platform`.
export default defineField({
  universalIdentifier: SUBSCRIPTIONS_ON_PLATFORM_FIELD,
  objectUniversalIdentifier: PLATFORM_OBJECT,
  type: FieldType.RELATION,
  name: 'subscriptions',
  label: 'Subscriptions',
  icon: 'IconRepeat',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SUBSCRIPTION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
