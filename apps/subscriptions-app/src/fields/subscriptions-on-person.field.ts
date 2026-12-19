import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';
import {
  SUBSCRIPTIONS_ON_PERSON_FIELD,
  SUBSCRIPTION_OBJECT,
  SUB_PERSON_FIELD,
} from 'src/constants/universal-identifiers';

// Inverse side of `subscription.person`.
export default defineField({
  universalIdentifier: SUBSCRIPTIONS_ON_PERSON_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'subscriptions',
  label: 'Subscriptions',
  description: 'Everything this person has bought, live or lapsed.',
  icon: 'IconRepeat',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SUBSCRIPTION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: SUB_PERSON_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
