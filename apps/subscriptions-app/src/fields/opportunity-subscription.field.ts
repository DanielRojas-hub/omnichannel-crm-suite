import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import { OPP_SUBSCRIPTION_FIELD, OPPORTUNITIES_ON_SUBSCRIPTION_FIELD, SUBSCRIPTION_OBJECT } from 'src/constants/universal-identifiers';

// The subscription this is about: the trial, the sale, or the one expiring.
export default defineField({
  universalIdentifier: OPP_SUBSCRIPTION_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.RELATION,
  name: 'subscription',
  label: 'Subscription',
  icon: 'IconRepeat',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: SUBSCRIPTION_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: OPPORTUNITIES_ON_SUBSCRIPTION_FIELD,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'subscriptionId',
  },
});
