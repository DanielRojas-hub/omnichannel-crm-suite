import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';
import { PERSON_CUSTOMER_SINCE_FIELD } from 'src/constants/universal-identifiers';

// The day of the first paid payment. Written once by `apply-payment`.
export default defineField({
  universalIdentifier: PERSON_CUSTOMER_SINCE_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.DATE,
  name: 'customerSince',
  label: 'Customer since',
  icon: 'IconCalendar',
  isNullable: true,
});
