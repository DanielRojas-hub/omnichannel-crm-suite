import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';

import { OPP_FUNNEL_STAGE_FIELD } from 'src/constants/universal-identifiers';

// The app's own stage, instead of editing the options of the standard `stage`
// field: values, colours and translations then belong to the app and survive
// upgrades, and the workflows can rely on them. Acquisition runs NEW → QUOTED →
// TRIAL → WON | LOST; renewal runs RENEWAL → WON | AT_RISK → CHURNED.
export default defineField({
  universalIdentifier: OPP_FUNNEL_STAGE_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.opportunity.universalIdentifier,
  type: FieldType.SELECT,
  name: 'funnelStage',
  label: 'Stage',
  icon: 'IconProgressCheck',
  defaultValue: "'NEW'",
  options: [
    { id: '05b5300e-b79d-5734-aa21-53858be84684', value: 'NEW', label: 'New', position: 0, color: 'gray' },
    { id: '61c767e3-adb0-52e2-954b-02003e348a64', value: 'QUOTED', label: 'Quoted', position: 1, color: 'blue' },
    { id: 'ab0bbac4-e55c-5ebb-bba9-a2513c9794e4', value: 'TRIAL', label: 'On trial', position: 2, color: 'purple' },
    { id: '3e3113a6-b6b4-53d6-b523-65b7c44e0d8f', value: 'WON', label: 'Won', position: 3, color: 'green' },
    { id: 'be7ecd7f-1bad-52c4-a7b7-af1783037ff8', value: 'LOST', label: 'Lost', position: 4, color: 'red' },
    { id: 'ba4d3c8c-3aef-5f12-84c2-cc46391c86b5', value: 'RENEWAL', label: 'Up for renewal', position: 5, color: 'sky' },
    { id: '3e11fd2f-e6e7-5ba6-b1ca-b22d8ec6780f', value: 'AT_RISK', label: 'At risk', position: 6, color: 'orange' },
    { id: '1d24fe33-4a86-59c6-b46d-ce7fb36b8570', value: 'CHURNED', label: 'Churned', position: 7, color: 'gray' },
  ],
});
