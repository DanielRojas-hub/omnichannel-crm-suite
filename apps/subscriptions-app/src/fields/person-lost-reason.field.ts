import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { PERSON_LOST_REASON_FIELD } from 'src/constants/universal-identifiers';

// Why a lead went nowhere: set with the stage LOST, by the agent or by the
// sweep that closes what nobody answered. The same reasons as the "Mark lost"
// form, in both languages because Twenty does not translate a SELECT.
export default defineField({
  universalIdentifier: PERSON_LOST_REASON_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.SELECT,
  name: 'lostReason',
  label: 'Lost reason',
  description: 'Why the lead was lost. Set with the stage Lost.',
  icon: 'IconMoodSad',
  isNullable: true,
  options: [
    { id: '001ace0a-da2d-5b67-aa84-211f626f939a', value: 'PRICE', label: 'Precio · Price', position: 0, color: 'orange' },
    { id: '87ac306d-d011-5bda-b27e-d4744801c854', value: 'NO_RESPONSE', label: 'Sin respuesta · No response', position: 1, color: 'gray' },
    { id: 'bbc19cf1-36e7-51f4-a154-8e878332858f', value: 'COMPETITOR', label: 'Competencia · Competitor', position: 2, color: 'red' },
    { id: '415ad7eb-d272-5db6-94ad-3c80c1cc6f54', value: 'OTHER', label: 'Otro · Other', position: 3, color: 'gray' },
  ],
});
