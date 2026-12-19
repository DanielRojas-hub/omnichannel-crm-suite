import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import { VIEW_TASKS_UNASSIGNED } from 'src/constants/universal-identifiers';

// Open tasks nobody has: what the owner hands out. A follow-up on a card without
// an owner lands here (a lead from a conversation nobody was assigned to).
// Twenty's "By Status" board is the team view of every task.
const TASK = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.task;

export default defineView({
  universalIdentifier: VIEW_TASKS_UNASSIGNED,
  name: 'Unassigned',
  objectUniversalIdentifier: TASK.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconUserOff',
  position: 4,
  fields: [
    { universalIdentifier: 'a8f46e70-2c2e-5d7f-b606-11d01facfe79', fieldMetadataUniversalIdentifier: TASK.fields.title.universalIdentifier, position: 0, isVisible: true, size: 280 },
    { universalIdentifier: 'a13859e8-6700-5f94-a2dd-82ca80175372', fieldMetadataUniversalIdentifier: TASK.fields.dueAt.universalIdentifier, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: 'b1931123-e0b4-5da4-a614-cd7af5dd9302', fieldMetadataUniversalIdentifier: TASK.fields.status.universalIdentifier, position: 2, isVisible: true, size: 130 },
    { universalIdentifier: 'cc9d2f2f-35fb-5223-8018-e2599bace1a2', fieldMetadataUniversalIdentifier: TASK.fields.taskTargets.universalIdentifier, position: 3, isVisible: true, size: 260 },
    { universalIdentifier: 'b2d4e7e3-826b-511c-8880-0a2f6fe8c455', fieldMetadataUniversalIdentifier: TASK.fields.createdBy.universalIdentifier, position: 4, isVisible: true, size: 160 },
  ],
  filters: [
    { universalIdentifier: 'cde14d69-6b5e-51c5-999b-58945855f3fe', fieldMetadataUniversalIdentifier: TASK.fields.assignee.universalIdentifier, operand: ViewFilterOperand.IS_EMPTY, value: '' },
    { universalIdentifier: '25940519-2f1e-5c7b-8eba-10547aa585ea', fieldMetadataUniversalIdentifier: TASK.fields.status.universalIdentifier, operand: ViewFilterOperand.IS_NOT, value: ['DONE'] },
  ],
  sorts: [
    { universalIdentifier: 'fe515513-e7f9-570b-b5b4-433be938efa4', fieldMetadataUniversalIdentifier: TASK.fields.dueAt.universalIdentifier, direction: ViewSortDirection.ASC },
  ],
});
