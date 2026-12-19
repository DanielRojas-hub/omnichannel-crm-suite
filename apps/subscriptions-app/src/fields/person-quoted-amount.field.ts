import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { PERSON_QUOTED_AMOUNT_FIELD } from 'src/constants/universal-identifiers';

// The price last quoted: the package's, or another one agreed in the chat.
// The payment forms start from it.
export default defineField({
  universalIdentifier: PERSON_QUOTED_AMOUNT_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.CURRENCY,
  name: 'quotedAmount',
  label: 'Quoted amount',
  description: 'The price last quoted: the package’s, or another one agreed in the chat.',
  icon: 'IconReceipt',
  isNullable: true,
});
