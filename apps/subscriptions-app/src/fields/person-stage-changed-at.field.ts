import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { PERSON_STAGE_CHANGED_AT_FIELD } from 'src/constants/universal-identifiers';

// When the customer's stage last changed: by the funnel, which writes it with
// the stage, or by hand, which `sync-person-stage` dates. The sweep of stale
// leads counts from it. Not audit-logged: the stage change already shows in
// the timeline.
export default defineField({
  universalIdentifier: PERSON_STAGE_CHANGED_AT_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.DATE_TIME,
  name: 'stageChangedAt',
  label: 'Stage since',
  description: 'When the customer status last changed. Filled by the app.',
  icon: 'IconClockHour4',
  isNullable: true,
  isUIEditable: false,
  isAuditLogged: false,
});
