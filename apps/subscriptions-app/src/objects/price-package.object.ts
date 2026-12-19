import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  PACKAGES_ON_PLAN_FIELD,
  PACKAGE_BONUS_FIELD,
  PACKAGE_DURATION_FIELD,
  PACKAGE_IS_ACTIVE_FIELD,
  PACKAGE_NAME_FIELD,
  PACKAGE_PLAN_FIELD,
  PACKAGE_DURATION_UNIT_FIELD,
  PACKAGE_PRICE_FIELD,
  PACKAGE_PRICE_TIER_FIELD,
  PACKAGE_SORT_ORDER_FIELD,
  PRICE_PACKAGE_OBJECT,
  SERVICE_PLAN_OBJECT,
} from 'src/constants/universal-identifiers';

// A duration with a price inside a plan: "12 months — $85 + 4 months free". The name carries the tier so it can be told apart in any picker.
export default defineObject({
  universalIdentifier: PRICE_PACKAGE_OBJECT,
  nameSingular: 'pricePackage',
  namePlural: 'pricePackages',
  labelSingular: 'Package',
  labelPlural: 'Packages',
  description:
    'A duration with a price inside a plan: "12 months — $85 + 4 months free". The name carries the tier so it can be told apart in any picker.',
  icon: 'IconPackage',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: PACKAGE_NAME_FIELD,
  fields: [
    {
      universalIdentifier: PACKAGE_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: PACKAGE_PLAN_FIELD,
      type: FieldType.RELATION,
      label: 'Plan',
      icon: 'IconDevices',
      name: 'servicePlan',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        SERVICE_PLAN_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        PACKAGES_ON_PLAN_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'servicePlanId',
      },
    },
    {
      universalIdentifier: PACKAGE_DURATION_FIELD,
      type: FieldType.NUMBER,
      label: 'Duration',
      description:
        'How much time the package adds, in the unit below. 12 with MONTH is a year; 2 with HOUR is a two-hour trial.',
      icon: 'IconCalendarStats',
      name: 'duration',
      defaultValue: 1,
    },
    {
      universalIdentifier: PACKAGE_DURATION_UNIT_FIELD,
      type: FieldType.SELECT,
      label: 'Unit',
      description:
        'Months for anything sold; minutes, hours or days for trials.',
      icon: 'IconClock',
      name: 'durationUnit',
      defaultValue: "'MONTH'",
      options: [
        { id: '7022e4c5-063b-5e42-b636-8e44f6e3b169', value: 'MONTH', label: 'Meses · Months', position: 0, color: 'blue' },
        { id: 'c02254ad-2338-5413-b767-c791a869fc33', value: 'DAY', label: 'Días · Days', position: 1, color: 'sky' },
        { id: 'd0e502ec-2632-5c7f-bc25-2366b4f4c57c', value: 'HOUR', label: 'Horas · Hours', position: 2, color: 'turquoise' },
        { id: 'b83a86db-e649-5856-89af-bad86a23ad92', value: 'MINUTE', label: 'Minutos · Minutes', position: 3, color: 'gray' },
      ],
    },
    {
      universalIdentifier: PACKAGE_BONUS_FIELD,
      type: FieldType.NUMBER,
      label: 'Bonus',
      description:
        'Free time added on top of the paid duration, in the same unit.',
      icon: 'IconGift',
      name: 'bonus',
      defaultValue: 0,
    },
    {
      universalIdentifier: PACKAGE_PRICE_FIELD,
      type: FieldType.CURRENCY,
      label: 'Price',
      icon: 'IconCurrencyDollar',
      name: 'price',
      isNullable: true,
    },
    {
      universalIdentifier: PACKAGE_PRICE_TIER_FIELD,
      type: FieldType.SELECT,
      label: 'Price tier',
      description:
        'Standard is offered first; Discount is the fallback list for customers who complain about the price.',
      icon: 'IconTag',
      name: 'priceTier',
      defaultValue: "'STANDARD'",
      options: [
        { id: '969bf50a-2808-53f0-8481-11e77af48b97', value: 'STANDARD', label: 'Estándar · Standard', position: 0, color: 'blue' },
        { id: '3f3c21b6-5fcf-53b8-8659-d986f3d7f2f7', value: 'DISCOUNT', label: 'Descuento · Discount', position: 1, color: 'orange' },
      ],
    },
    {
      universalIdentifier: PACKAGE_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      icon: 'IconToggleRight',
      name: 'isActive',
      defaultValue: true,
    },
    {
      universalIdentifier: PACKAGE_SORT_ORDER_FIELD,
      type: FieldType.NUMBER,
      label: 'Sort order',
      icon: 'IconSortAscending',
      name: 'sortOrder',
      isNullable: true,
    },
  ],
});
