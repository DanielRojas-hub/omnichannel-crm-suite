import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  ACCESSES_ON_SUBSCRIPTION_FIELD,
  ACCESS_SUBSCRIPTION_FIELD,
  SUBSCRIPTION_ACCESS_OBJECT,
  SUBSCRIPTION_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `subscriptionAccess.subscription`: the «Access» table of the
// subscription page. One row at most (a unique index on the other side).
export default defineField({
  universalIdentifier: ACCESSES_ON_SUBSCRIPTION_FIELD,
  objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
  type: FieldType.RELATION,
  name: 'accesses',
  label: 'Access',
  icon: 'IconKey',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SUBSCRIPTION_ACCESS_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: ACCESS_SUBSCRIPTION_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
