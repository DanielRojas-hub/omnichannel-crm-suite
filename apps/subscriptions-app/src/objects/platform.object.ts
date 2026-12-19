import {
  FieldType,
  defineObject,
} from 'twenty-sdk/define';

import {
  PLATFORM_CODE_FIELD,
  PLATFORM_COMMISSION_METHODS_FIELD,
  PLATFORM_COMMISSION_RATE_FIELD,
  PLATFORM_DESCRIPTION_FIELD,
  PLATFORM_IS_ACTIVE_FIELD,
  PLATFORM_NAME_FIELD,
  PLATFORM_OBJECT,
} from 'src/constants/universal-identifiers';

// A provider of entertainment services (ENLINEA, MV PLAY…). Each platform keeps its own customer registry and price list.
export default defineObject({
  universalIdentifier: PLATFORM_OBJECT,
  nameSingular: 'platform',
  namePlural: 'platforms',
  labelSingular: 'Platform',
  labelPlural: 'Platforms',
  description:
    'A provider of entertainment services (ENLINEA, MV PLAY…). Each platform keeps its own customer registry and price list.',
  icon: 'IconBuildingStore',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: PLATFORM_NAME_FIELD,
  fields: [
    {
      universalIdentifier: PLATFORM_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: PLATFORM_CODE_FIELD,
      type: FieldType.TEXT,
      label: 'Code',
      description:
        'Short unique code, e.g. STREAMBOX. Used by the sample seeder and by integrations.',
      icon: 'IconHash',
      name: 'code',
    },
    {
      universalIdentifier: PLATFORM_DESCRIPTION_FIELD,
      type: FieldType.TEXT,
      label: 'Description',
      icon: 'IconFileDescription',
      name: 'description',
    },
    {
      universalIdentifier: PLATFORM_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      icon: 'IconToggleRight',
      name: 'isActive',
      defaultValue: true,
    },
    {
      universalIdentifier: PLATFORM_COMMISSION_RATE_FIELD,
      type: FieldType.NUMBER,
      label: 'Commission rate (%)',
      description:
        'Overrides the workspace default commission rate for sales of this platform. Leave empty to use the default.',
      icon: 'IconPercentage',
      name: 'commissionRate',
      isNullable: true,
      universalSettings: { decimals: 2 },
    },
    {
      universalIdentifier: PLATFORM_COMMISSION_METHODS_FIELD,
      type: FieldType.MULTI_SELECT,
      label: 'Methods that earn a commission',
      description:
        'Payments of these methods earn the commission of this platform; the others earn none. Leave empty to use the default (card and PayPal).',
      icon: 'IconCoins',
      name: 'commissionMethods',
      isNullable: true,
      options: [
        { id: '788ba53d-2bf2-54b2-a77a-1c32ae315595', value: 'PAYPAL', label: 'PayPal', position: 0, color: 'blue' },
        { id: '4f471415-c58d-52b1-b75a-bb8cb78442fc', value: 'ZELLE', label: 'Zelle', position: 1, color: 'purple' },
        { id: 'bc591da7-d434-5978-a9cd-c294deb3cc45', value: 'CARD', label: 'Tarjeta · Card', position: 2, color: 'green' },
        { id: '52ad8fe7-0e57-572b-8e4b-cd4eac5575ca', value: 'CASH', label: 'Efectivo · Cash', position: 3, color: 'yellow' },
        { id: '3eae9f27-820d-51e5-a782-b5a6e96b3485', value: 'TRANSFER', label: 'Transferencia · Bank transfer', position: 4, color: 'turquoise' },
        { id: '1b730c8a-1642-5e94-bef3-16a0b98fb220', value: 'OTHER', label: 'Otro · Other', position: 5, color: 'gray' },
      ],
    },
  ],
});
