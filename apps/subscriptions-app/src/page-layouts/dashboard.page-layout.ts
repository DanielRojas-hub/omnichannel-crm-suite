import {
  AggregateOperations,
  ObjectRecordGroupByDateGranularity,
  PageLayoutTabLayoutMode,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  definePageLayout,
} from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_STATUS_FIELD,
  LAYOUT_DASHBOARD,
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_STATUS_FIELD,
  PERSON_CUSTOMER_SINCE_FIELD,
  PERSON_CUSTOMER_STATUS_FIELD,
  PERSON_PRICE_TIER_FIELD,
  SUBSCRIPTION_OBJECT,
  SUB_EXPIRES_AT_FIELD,
  SUB_NAME_FIELD,
  SUB_PLATFORM_FIELD,
  SUB_SERVICE_FIELD,
  SUB_STATUS_FIELD,
} from 'src/constants/universal-identifiers';
import { CARD_SUFFIX, inCardCurrency, splitByCurrency } from 'src/constants/money-widgets';

// The owner's daily page: what is live, what is about to lapse, who came in
// and what came in. Eight numbers on top, the shape of the business below.
// The money ones never add two currencies together (constants/money-widgets.ts, #230).

// Chart-config values the SDK does not export as enums go as string literals,
// as Twenty's own real-estate app does. Filter values are the stringified
// forms the chart engine parses: `'["ACTIVE"]'` for a SELECT, `'NEXT_7_DAY'`
// for a relative date.
//
// `type: 'DASHBOARD'` (not STANDALONE_PAGE) so the layout can back a record of
// the standard Dashboard object: the installer creates that record, and the
// page then lives in the Dashboards section next to the ones the owner draws
// by hand, with the same editor. Destroying the layout removes the record.
const CHART = {
  timezone: 'UTC',
  firstDayOfTheWeek: 1,
} as const;

const BAR = {
  ...CHART,
  layout: 'VERTICAL',
  axisNameDisplay: 'NONE',
  color: 'auto',
} as const;

/**
 * «Ends today, or in the coming days»: `NEXT_n_DAY` starts **tomorrow** at
 * midnight, so what ended tonight was in no card (#252). The two go in an OR
 * group, which the chart ANDs with the loose filters
 * (`computeRecordGqlOperationFilter`).
 */
const todayOr = (next: string, groupId: string) =>
  [
    { fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, operand: 'IS_TODAY', value: '', recordFilterGroupId: groupId },
    { fieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD, operand: 'IS_RELATIVE', value: next, recordFilterGroupId: groupId },
  ] as const;

const card = (row: number, column: number) =>
  ({
    layoutMode: PageLayoutTabLayoutMode.GRID,
    row,
    column,
    rowSpan: 2,
    columnSpan: 3,
  }) as const;

const panel = (row: number, column: number) =>
  ({
    layoutMode: PageLayoutTabLayoutMode.GRID,
    row,
    column,
    rowSpan: 5,
    columnSpan: 6,
  }) as const;

export default definePageLayout({
  universalIdentifier: LAYOUT_DASHBOARD,
  name: 'Subscriptions · Overview',
  type: 'DASHBOARD',
  tabs: [
    {
      universalIdentifier: '06c28529-c84f-52be-8eaa-6abda3a33ea3',
      title: 'Overview',
      position: 0,
      icon: 'IconChartBar',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: 'b7e0bb78-b366-549e-b34c-5857dc8c95d6',
          title: 'Active subscriptions',
          type: 'GRAPH',
          objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
          position: card(0, 0),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: 'IS', value: '["ACTIVE"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '9e2cc2ee-f9cf-594c-8c2d-58675887f263',
          title: 'Expiring in 7 days',
          type: 'GRAPH',
          objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
          position: card(0, 3),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            displayDataLabel: true,
            ...CHART,
            // Today or the next seven days (#252): see `todayOr`.
            filter: {
              recordFilterGroups: [{ id: '9c42a95d-9f80-544e-85f7-b3d300bdb11e', logicalOperator: 'OR' }],
              recordFilters: [
                { fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: 'IS', value: '["ACTIVE"]' },
                ...todayOr('NEXT_7_DAY', '9c42a95d-9f80-544e-85f7-b3d300bdb11e'),
              ],
            },
          },
        },
        {
          universalIdentifier: 'e23f3aa9-0818-5c72-9dee-883d726dcd9f',
          title: 'Revenue this month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(0, 6),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            displayDataLabel: true,
            suffix: CARD_SUFFIX,
            ...CHART,
            filter: {
              recordFilters: [
                inCardCurrency(PAYMENT_AMOUNT_FIELD),
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
                { fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: '6f937245-810a-5e5f-82ef-e88235a3a503',
          title: 'Pending commissions',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: card(0, 9),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            displayDataLabel: true,
            suffix: CARD_SUFFIX,
            ...CHART,
            filter: {
              recordFilters: [
                inCardCurrency(COMMISSION_AMOUNT_FIELD),
                { fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: 'IS', value: '["PENDING"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '612394b1-99f9-574d-921a-3cd1516cc29d',
          title: 'Active customers',
          type: 'GRAPH',
          objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
          position: card(2, 0),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_STATUS_FIELD, operand: 'IS', value: '["ACTIVE"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '3f7bb4c6-ee4a-5ebe-a60c-4d3ada4f4f94',
          title: 'New customers this month',
          type: 'GRAPH',
          objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
          position: card(2, 3),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PERSON_CUSTOMER_SINCE_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: PERSON_CUSTOMER_SINCE_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: '1371290e-a814-5dd3-9bb7-1ed5b27ce6b1',
          title: 'Payments this month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(2, 6),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
                { fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: '9a6880e8-21e6-5fe5-a2d5-9f335fd3dc69',
          title: 'Expired subscriptions',
          type: 'GRAPH',
          objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
          position: card(2, 9),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: 'IS', value: '["EXPIRED"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '2794a88f-1c30-5206-bd10-bf5471053c52',
          title: 'Payments by month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: panel(4, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD,
            primaryAxisDateGranularity: ObjectRecordGroupByDateGranularity.MONTH,
            primaryAxisOrderBy: 'FIELD_ASC',
            ...BAR,
            ...splitByCurrency(PAYMENT_AMOUNT_FIELD),
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '44c6cf8a-4bf0-58af-8e61-1962d318061c',
          title: 'Subscriptions by service',
          type: 'GRAPH',
          objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
          position: panel(4, 6),
          configuration: {
            configurationType: 'PIE_CHART',
            aggregateFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            groupByFieldMetadataUniversalIdentifier: SUB_SERVICE_FIELD,
            displayLegend: true,
            ...CHART,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: 'IS', value: '["ACTIVE"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '5fe1249f-7250-5ab5-8962-3835c9be124b',
          title: 'Expiring by week (next 30 days)',
          type: 'GRAPH',
          objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
          position: panel(9, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: SUB_EXPIRES_AT_FIELD,
            primaryAxisDateGranularity: ObjectRecordGroupByDateGranularity.WEEK,
            primaryAxisOrderBy: 'FIELD_ASC',
            ...BAR,
            filter: {
              recordFilterGroups: [{ id: '0e629fc5-3caa-5dbe-8748-089ed0da759e', logicalOperator: 'OR' }],
              recordFilters: [
                { fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: 'IS', value: '["ACTIVE"]' },
                ...todayOr('NEXT_30_DAY', '0e629fc5-3caa-5dbe-8748-089ed0da759e'),
              ],
            },
          },
        },
        {
          universalIdentifier: '12d589e6-107e-5c26-9f78-662b10b38c31',
          title: 'Subscriptions by status',
          type: 'GRAPH',
          objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
          position: panel(9, 6),
          configuration: {
            configurationType: 'PIE_CHART',
            aggregateFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            groupByFieldMetadataUniversalIdentifier: SUB_STATUS_FIELD,
            displayLegend: true,
            ...CHART,
          },
        },
        {
          universalIdentifier: 'b57c2db2-65f3-5c15-904c-819030000c64',
          title: 'Active subscriptions by platform',
          type: 'GRAPH',
          objectUniversalIdentifier: SUBSCRIPTION_OBJECT,
          position: panel(14, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: SUB_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: SUB_PLATFORM_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: SUB_STATUS_FIELD, operand: 'IS', value: '["ACTIVE"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '6e10ead7-8858-52ae-a40c-38a976d5bb2c',
          title: 'Customers by price tier',
          type: 'GRAPH',
          objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
          position: panel(14, 6),
          configuration: {
            configurationType: 'PIE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PERSON_PRICE_TIER_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            groupByFieldMetadataUniversalIdentifier: PERSON_PRICE_TIER_FIELD,
            displayLegend: true,
            ...CHART,
          },
        },
      ],
    },
  ],
});
