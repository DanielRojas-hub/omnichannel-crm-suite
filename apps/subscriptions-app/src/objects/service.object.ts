import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  PLATFORM_OBJECT,
  SERVICES_ON_PLATFORM_FIELD,
  SERVICE_DESCRIPTION_FIELD,
  SERVICE_IS_ACTIVE_FIELD,
  SERVICE_NAME_FIELD,
  SERVICE_OBJECT,
  SERVICE_PLATFORM_FIELD,
  SERVICE_SORT_ORDER_FIELD,
} from 'src/constants/universal-identifiers';

// A product a platform sells, e.g. "MV PLAY IPTV". A service has plans, and each plan has packages with prices.
export default defineObject({
  universalIdentifier: SERVICE_OBJECT,
  nameSingular: 'service',
  namePlural: 'services',
  labelSingular: 'Service',
  labelPlural: 'Services',
  description:
    'A product a platform sells, e.g. "MV PLAY IPTV". A service has plans, and each plan has packages with prices.',
  icon: 'IconDeviceTv',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: SERVICE_NAME_FIELD,
  fields: [
    {
      universalIdentifier: SERVICE_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: SERVICE_PLATFORM_FIELD,
      type: FieldType.RELATION,
      label: 'Platform',
      icon: 'IconBuildingStore',
      name: 'platform',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        PLATFORM_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        SERVICES_ON_PLATFORM_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'platformId',
      },
    },
    {
      universalIdentifier: SERVICE_DESCRIPTION_FIELD,
      type: FieldType.TEXT,
      label: 'Description',
      icon: 'IconFileDescription',
      name: 'description',
    },
    {
      universalIdentifier: SERVICE_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      icon: 'IconToggleRight',
      name: 'isActive',
      defaultValue: true,
    },
    {
      universalIdentifier: SERVICE_SORT_ORDER_FIELD,
      type: FieldType.NUMBER,
      label: 'Sort order',
      icon: 'IconSortAscending',
      name: 'sortOrder',
      isNullable: true,
    },
  ],
});
