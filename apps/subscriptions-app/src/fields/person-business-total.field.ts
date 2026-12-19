import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';
import { PERSON_BUSINESS_TOTAL_FIELD } from 'src/constants/universal-identifiers';

// What the business kept of their confirmed payments, after commissions. Filled by the app.
// Kept by `sync-person-totals` (handlers/person-totals.ts); hidden from the Agent
// role, and never audit-logged.
export default defineField({
  universalIdentifier: PERSON_BUSINESS_TOTAL_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.CURRENCY,
  name: 'businessTotal',
  label: 'Business keeps',
  description: 'What the business kept of their confirmed payments, after commissions. Filled by the app.',
  icon: 'IconBuildingBank',
  isNullable: true,
  isUIEditable: false,
  isAuditLogged: false,
});
