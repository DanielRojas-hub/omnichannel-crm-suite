import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';
import { PERSON_REVENUE_TOTAL_FIELD } from 'src/constants/universal-identifiers';

// Everything this customer has paid in confirmed payments. Filled by the app.
// Kept by `sync-person-totals` (handlers/person-totals.ts); hidden from the Agent
// role, and never audit-logged.
export default defineField({
  universalIdentifier: PERSON_REVENUE_TOTAL_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.CURRENCY,
  name: 'revenueTotal',
  label: 'Total paid',
  description: 'Everything this customer has paid in confirmed payments. Filled by the app.',
  icon: 'IconCash',
  isNullable: true,
  isUIEditable: false,
  isAuditLogged: false,
});
