import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { OPP_SOURCE_FIELD } from 'src/constants/universal-identifiers';

// Where the opportunity came from: a conversation, an agent's hand, or the
// expiry of a subscription.
export default defineField({
  universalIdentifier: OPP_SOURCE_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.SELECT,
  name: 'source',
  label: 'Source',
  icon: 'IconDirectionSign',
  defaultValue: "'MANUAL'",
  options: [
    { id: 'a47ad152-df3c-519e-848e-2d5b77d74c76', value: 'CHAT', label: 'Chat', position: 0, color: 'turquoise' },
    { id: '9dda20e9-989f-54b5-8f4b-b74528979aec', value: 'MANUAL', label: 'Manual', position: 1, color: 'gray' },
    { id: 'df19e084-ed75-5e37-8dfb-606f39f8c3c8', value: 'RENEWAL', label: 'Renewal', position: 2, color: 'sky' },
  ],
});
