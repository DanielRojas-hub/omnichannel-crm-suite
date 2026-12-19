import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  PLANS_ON_SERVICE_FIELD,
  PLAN_DESCRIPTION_FIELD,
  PLAN_DEVICE_COUNT_FIELD,
  PLAN_IS_ACTIVE_FIELD,
  PLAN_NAME_FIELD,
  PLAN_SERVICE_FIELD,
  PLAN_SORT_ORDER_FIELD,
  SERVICE_OBJECT,
  SERVICE_PLAN_OBJECT,
} from 'src/constants/universal-identifiers';

// A variant of a service, usually by number of devices ("1 device", "3 devices"). Named servicePlan because "plan" is reserved by Twenty.
export default defineObject({
  universalIdentifier: SERVICE_PLAN_OBJECT,
  nameSingular: 'servicePlan',
  namePlural: 'servicePlans',
  labelSingular: 'Plan',
  labelPlural: 'Plans',
  description:
    'A variant of a service, usually by number of devices ("1 device", "3 devices"). Named servicePlan because "plan" is reserved by Twenty.',
  icon: 'IconDevices',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: PLAN_NAME_FIELD,
  fields: [
    {
      universalIdentifier: PLAN_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: PLAN_SERVICE_FIELD,
      type: FieldType.RELATION,
      label: 'Service',
      icon: 'IconDeviceTv',
      name: 'service',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        SERVICE_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        PLANS_ON_SERVICE_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'serviceId',
      },
    },
    {
      universalIdentifier: PLAN_DEVICE_COUNT_FIELD,
      type: FieldType.NUMBER,
      label: 'Devices',
      description:
        'How many devices can use the service at the same time.',
      icon: 'IconDevices',
      name: 'deviceCount',
      isNullable: true,
    },
    {
      universalIdentifier: PLAN_DESCRIPTION_FIELD,
      type: FieldType.TEXT,
      label: 'Description',
      icon: 'IconFileDescription',
      name: 'description',
    },
    {
      universalIdentifier: PLAN_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      icon: 'IconToggleRight',
      name: 'isActive',
      defaultValue: true,
    },
    {
      universalIdentifier: PLAN_SORT_ORDER_FIELD,
      type: FieldType.NUMBER,
      label: 'Sort order',
      icon: 'IconSortAscending',
      name: 'sortOrder',
      isNullable: true,
    },
  ],
});
