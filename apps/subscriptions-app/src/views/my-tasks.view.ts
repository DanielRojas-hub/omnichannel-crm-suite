import {
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
  defineView,
} from 'twenty-sdk/define';

import { VIEW_MY_TASKS } from 'src/constants/universal-identifiers';

// The open tasks of whoever opens the view, the soonest due first: what the day
// starts with. Twenty's own "Assigned to Me" keeps the done ones and has no order.
// Twenty resolves "me" for each member; without `selectedRecordIds` it drops the
// filter without a word.
const TASK = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.task;

export default defineView({
  universalIdentifier: VIEW_MY_TASKS,
  name: 'My tasks',
  objectUniversalIdentifier: TASK.universalIdentifier,
  type: ViewType.TABLE,
  icon: 'IconChecklist',
  position: 3,
  fields: [
    { universalIdentifier: '405daf7a-30c4-57a2-bbe6-7f0c615942ba', fieldMetadataUniversalIdentifier: TASK.fields.title.universalIdentifier, position: 0, isVisible: true, size: 280 },
    { universalIdentifier: '082b7121-e8be-5e6c-a612-4dee3fc592e5', fieldMetadataUniversalIdentifier: TASK.fields.dueAt.universalIdentifier, position: 1, isVisible: true, size: 140 },
    { universalIdentifier: '2bf9c962-3761-574e-aee7-8b6624ba91fa', fieldMetadataUniversalIdentifier: TASK.fields.status.universalIdentifier, position: 2, isVisible: true, size: 130 },
    { universalIdentifier: 'ac9bd027-636f-58fd-aaea-27d45cc32213', fieldMetadataUniversalIdentifier: TASK.fields.taskTargets.universalIdentifier, position: 3, isVisible: true, size: 260 },
  ],
  filters: [
    { universalIdentifier: '4031eb00-8816-5b61-9a1f-b1202d4b879a', fieldMetadataUniversalIdentifier: TASK.fields.assignee.universalIdentifier, operand: ViewFilterOperand.IS, value: { isCurrentWorkspaceMemberSelected: true, selectedRecordIds: [] } },
    { universalIdentifier: '30d6d417-abd8-57b8-a31a-5348bc0bb97d', fieldMetadataUniversalIdentifier: TASK.fields.status.universalIdentifier, operand: ViewFilterOperand.IS_NOT, value: ['DONE'] },
  ],
  sorts: [
    { universalIdentifier: '4f92e3ef-4238-5367-9446-253d15560819', fieldMetadataUniversalIdentifier: TASK.fields.dueAt.universalIdentifier, direction: ViewSortDirection.ASC },
  ],
});
