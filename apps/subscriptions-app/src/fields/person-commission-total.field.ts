import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';
import { PERSON_COMMISSION_TOTAL_FIELD } from 'src/constants/universal-identifiers';

// What their confirmed payments left as commission (pending or paid). Filled by the app.
// Kept by `sync-person-totals` (handlers/person-totals.ts); hidden from the Agent
// role, and never audit-logged.
export default defineField({
  universalIdentifier: PERSON_COMMISSION_TOTAL_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.CURRENCY,
  name: 'commissionTotal',
  label: 'Commissions',
  description: 'What their confirmed payments left as commission (pending or paid). Filled by the app.',
  icon: 'IconCoins',
  isNullable: true,
  isUIEditable: false,
  isAuditLogged: false,
});
