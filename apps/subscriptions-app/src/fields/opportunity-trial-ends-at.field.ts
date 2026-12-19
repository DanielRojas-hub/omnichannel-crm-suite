import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { OPP_TRIAL_ENDS_AT_FIELD } from 'src/constants/universal-identifiers';

// When the free trial behind this opportunity runs out: the moment to call.
export default defineField({
  universalIdentifier: OPP_TRIAL_ENDS_AT_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.DATE_TIME,
  name: 'trialEndsAt',
  label: 'Trial ends at',
  icon: 'IconHourglass',
  isNullable: true,
});
