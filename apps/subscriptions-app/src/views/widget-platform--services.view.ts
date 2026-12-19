import { ViewFilterOperand, ViewType, defineView } from 'twenty-sdk/define';

import {
  SERVICE_DESCRIPTION_FIELD,
  SERVICE_IS_ACTIVE_FIELD,
  SERVICE_NAME_FIELD,
  SERVICE_OBJECT,
  SERVICE_PLATFORM_FIELD,
  VIEW_WIDGET_PLATFORM_SERVICES,
} from 'src/constants/universal-identifiers';

// The "Services" table on the platform record page.
// TABLE_WIDGET rather than TABLE so it stays out of the view pickers of the
// Services index; the filter scopes it to the record being viewed.
export default defineView({
  universalIdentifier: VIEW_WIDGET_PLATFORM_SERVICES,
  name: 'Services on platform page',
  objectUniversalIdentifier: SERVICE_OBJECT,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconDeviceTv',
  fields: [
    { universalIdentifier: 'e4919fab-6876-59d8-acf0-5c65798ffff8', fieldMetadataUniversalIdentifier: SERVICE_NAME_FIELD, position: 0, isVisible: true, size: 220 },
    { universalIdentifier: '1c38f45b-5091-5bfe-bc88-1864ba39af16', fieldMetadataUniversalIdentifier: SERVICE_IS_ACTIVE_FIELD, position: 1, isVisible: true, size: 100 },
    { universalIdentifier: '7a5adb0f-ac17-518c-a809-effbd66be536', fieldMetadataUniversalIdentifier: SERVICE_DESCRIPTION_FIELD, position: 2, isVisible: true, size: 200 },
  ],
  filters: [
    {
      universalIdentifier: 'd570cf58-ee8f-5b73-a6f7-1ad6b86e28ce',
      fieldMetadataUniversalIdentifier: SERVICE_PLATFORM_FIELD,
      operand: ViewFilterOperand.IS,
      value: { selectedRecordIds: [], isCurrentRecordSelected: true },
    },
  ],
});
