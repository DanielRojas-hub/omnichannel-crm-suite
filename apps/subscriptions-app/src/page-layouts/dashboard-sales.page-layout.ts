import {
  AggregateOperations,
  ObjectRecordGroupByDateGranularity,
  PageLayoutTabLayoutMode,
  definePageLayout,
} from 'twenty-sdk/define';

import {
  COMMISSION_AMOUNT_FIELD,
  COMMISSION_EARNED_AT_FIELD,
  COMMISSION_EMPLOYEE_FIELD,
  COMMISSION_OBJECT,
  COMMISSION_PLATFORM_FIELD,
  COMMISSION_STATUS_FIELD,
  COMMISSION_TEAM_FIELD,
  LAYOUT_DASHBOARD_SALES,
  PAYMENT_AMOUNT_FIELD,
  PAYMENT_BUSINESS_AMOUNT_FIELD,
  PAYMENT_METHOD_FIELD,
  PAYMENT_NAME_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PACKAGE_FIELD,
  PAYMENT_PAID_AT_FIELD,
  PAYMENT_PLATFORM_FIELD,
  PAYMENT_STATUS_FIELD,
  PAYOUT_AMOUNT_FIELD,
  PAYOUT_EMPLOYEE_FIELD,
  PAYOUT_OBJECT,
  PAYOUT_PAID_AT_FIELD,
} from 'src/constants/universal-identifiers';
import { CARD_SUFFIX, inCardCurrency, splitByCurrency } from 'src/constants/money-widgets';

// The money page, for the owner and the team leads: what came in and through
// which channel and package, what each employee and team earned, and what
// was paid out. Commissions count PENDING and PAID; VOID ones are mistakes —
// and a refund's pending commission is voided (#195). No widget adds two
// currencies together: the cards count the business's, the charts split by
// currency (constants/money-widgets.ts, #230).
//
// WHAT THE BUSINESS KEEPS (2026-09-23)
// The third row of cards and the three last panels: revenue minus commissions,
// by month and by platform (the company, for this business). A widget sums one
// field, so "business keeps" is a field of the payment kept by the app
// (handlers/payment-net.ts), not a subtraction done here.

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
  universalIdentifier: LAYOUT_DASHBOARD_SALES,
  name: 'Subscriptions · Sales & commissions',
  type: 'DASHBOARD',
  tabs: [
    {
      universalIdentifier: '7118d242-f38e-50a9-a3e0-69015ae7597b',
      title: 'Sales & commissions',
      position: 0,
      icon: 'IconCoin',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: '39afb61d-a835-5198-a0fe-eb7aeefd6c0f',
          title: 'Revenue this month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(0, 0),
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
          universalIdentifier: '477fe6ce-9fb3-569a-a03c-9a0ecee3f59d',
          title: 'Revenue last month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(0, 3),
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
                { fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "PAST_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: '7696e0a1-02ca-5552-a132-ff0505eae264',
          title: 'Revenue this year',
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
                { fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_YEAR" },
              ],
            },
          },
        },
        {
          universalIdentifier: '0a7246e9-7894-5db6-942d-234626af6f03',
          title: 'Payments this month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(0, 9),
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
          universalIdentifier: 'aad7c491-b779-5c07-85f7-837119e396be',
          title: 'Commissions earned this month',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: card(2, 0),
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
                { fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: 'IS', value: '["PENDING","PAID"]' },
                { fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: '4d4c5807-2b87-586d-ac95-9b8d9e14204b',
          title: 'Pending commissions',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: card(2, 3),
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
          universalIdentifier: '39d6c9e5-030e-5b99-8e63-6e6bc166f1c7',
          title: 'Paid out this month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYOUT_OBJECT,
          position: card(2, 6),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            displayDataLabel: true,
            suffix: CARD_SUFFIX,
            ...CHART,
            filter: {
              recordFilters: [
                inCardCurrency(PAYOUT_AMOUNT_FIELD),
                { fieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: '80b908bd-4cb0-5097-b1c0-e85c63104d76',
          title: 'Paid out this year',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYOUT_OBJECT,
          position: card(2, 9),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            displayDataLabel: true,
            suffix: CARD_SUFFIX,
            ...CHART,
            filter: {
              recordFilters: [
                inCardCurrency(PAYOUT_AMOUNT_FIELD),
                { fieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_YEAR" },
              ],
            },
          },
        },
        {
          universalIdentifier: 'b9341ede-6680-5f73-87bf-bed25dd36ace',
          title: 'Business keeps this month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(4, 0),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            displayDataLabel: true,
            suffix: CARD_SUFFIX,
            ...CHART,
            filter: {
              recordFilters: [
                inCardCurrency(PAYMENT_BUSINESS_AMOUNT_FIELD),
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
                { fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: 'f5dcae79-6113-52b6-b8bb-bc8473908901',
          title: 'Business kept last month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(4, 3),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            displayDataLabel: true,
            suffix: CARD_SUFFIX,
            ...CHART,
            filter: {
              recordFilters: [
                inCardCurrency(PAYMENT_BUSINESS_AMOUNT_FIELD),
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
                { fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "PAST_1_MONTH" },
              ],
            },
          },
        },
        {
          universalIdentifier: '44ef577e-edcb-541a-a8a9-d29d717c3a27',
          title: 'Business keeps this year',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: card(4, 6),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            displayDataLabel: true,
            suffix: CARD_SUFFIX,
            ...CHART,
            filter: {
              recordFilters: [
                inCardCurrency(PAYMENT_BUSINESS_AMOUNT_FIELD),
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
                { fieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_YEAR" },
              ],
            },
          },
        },
        {
          universalIdentifier: 'a5ab4600-55fd-59ce-97e8-c836cf2d5c13',
          title: 'Commissions this year',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: card(4, 9),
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
                { fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: 'IS', value: '["PENDING","PAID"]' },
                { fieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD, operand: 'IS_RELATIVE', value: "THIS_1_YEAR" },
              ],
            },
          },
        },
        {
          universalIdentifier: '708de592-49eb-5394-b20e-2b56624f0344',
          title: 'Revenue by month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: panel(6, 0),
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
          universalIdentifier: '0eba8daf-d2d9-5d29-a27c-69daddb0eafe',
          title: 'Payments by method',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: panel(6, 6),
          configuration: {
            configurationType: 'PIE_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_NAME_FIELD,
            aggregateOperation: AggregateOperations.COUNT,
            groupByFieldMetadataUniversalIdentifier: PAYMENT_METHOD_FIELD,
            displayLegend: true,
            ...CHART,
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '92a04760-b2f9-5b32-8ac5-b478652f2e4f',
          title: 'Revenue by package',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: panel(11, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: PAYMENT_PACKAGE_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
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
          universalIdentifier: '3e411b2f-db4a-5097-aa6b-e98987159393',
          title: 'Commissions by employee',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: panel(11, 6),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: COMMISSION_EMPLOYEE_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            ...splitByCurrency(COMMISSION_AMOUNT_FIELD),
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: 'IS', value: '["PENDING","PAID"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '962c94d5-4741-5df4-b30d-5b88e19a522d',
          title: 'Commissions by month',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: panel(16, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: COMMISSION_EARNED_AT_FIELD,
            primaryAxisDateGranularity: ObjectRecordGroupByDateGranularity.MONTH,
            primaryAxisOrderBy: 'FIELD_ASC',
            ...BAR,
            ...splitByCurrency(COMMISSION_AMOUNT_FIELD),
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: 'IS', value: '["PENDING","PAID"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: 'b36f99e7-6289-5b15-97f8-d18059bf050b',
          title: 'Payouts by month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYOUT_OBJECT,
          position: panel(16, 6),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: PAYOUT_PAID_AT_FIELD,
            primaryAxisDateGranularity: ObjectRecordGroupByDateGranularity.MONTH,
            primaryAxisOrderBy: 'FIELD_ASC',
            ...BAR,
            ...splitByCurrency(PAYOUT_AMOUNT_FIELD),
          },
        },
        {
          universalIdentifier: '340a3569-7fd8-50b4-af43-2d2d6d3bab40',
          title: 'Pending commissions by team',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: panel(21, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: COMMISSION_TEAM_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            ...splitByCurrency(COMMISSION_AMOUNT_FIELD),
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: 'IS', value: '["PENDING"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '11651e33-9968-5cde-abcf-bc6b79532cb0',
          title: 'Payouts by employee',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYOUT_OBJECT,
          position: panel(21, 6),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYOUT_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: PAYOUT_EMPLOYEE_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            ...splitByCurrency(PAYOUT_AMOUNT_FIELD),
          },
        },
        {
          universalIdentifier: '530dea04-6fc1-5d5a-8f61-4566e59b5b94',
          title: 'Business keeps by month',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: panel(26, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: PAYMENT_PAID_AT_FIELD,
            primaryAxisDateGranularity: ObjectRecordGroupByDateGranularity.MONTH,
            primaryAxisOrderBy: 'FIELD_ASC',
            ...BAR,
            ...splitByCurrency(PAYMENT_BUSINESS_AMOUNT_FIELD),
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: '51ad386f-02a4-51e0-b5a9-6e3f3bc9e7ca',
          title: 'Business keeps by platform',
          type: 'GRAPH',
          objectUniversalIdentifier: PAYMENT_OBJECT,
          position: panel(26, 6),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: PAYMENT_BUSINESS_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: PAYMENT_PLATFORM_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            ...splitByCurrency(PAYMENT_BUSINESS_AMOUNT_FIELD),
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: PAYMENT_STATUS_FIELD, operand: 'IS', value: '["CONFIRMED"]' },
              ],
            },
          },
        },
        {
          universalIdentifier: 'ff9ec66a-2468-57e3-84f9-788448dc84ac',
          title: 'Commissions by platform',
          type: 'GRAPH',
          objectUniversalIdentifier: COMMISSION_OBJECT,
          position: panel(31, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            aggregateFieldMetadataUniversalIdentifier: COMMISSION_AMOUNT_FIELD,
            aggregateOperation: AggregateOperations.SUM,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: COMMISSION_PLATFORM_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            ...splitByCurrency(COMMISSION_AMOUNT_FIELD),
            filter: {
              recordFilters: [
                { fieldMetadataUniversalIdentifier: COMMISSION_STATUS_FIELD, operand: 'IS', value: '["PENDING","PAID"]' },
              ],
            },
          },
        },
      ],
    },
  ],
});
