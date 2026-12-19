import {
  AggregateOperations,
  ObjectRecordGroupByDateGranularity,
  PageLayoutTabLayoutMode,
  definePageLayout,
} from 'twenty-sdk/define';

import {
  CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
  CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  CONV_ASSIGNEE_MEMBER_FIELD,
  CONV_CREATED_AT_FIELD,
  CONV_INBOX_FIELD,
  CONV_SLA_STATE_FIELD,
  CONV_STATUS_SELECT_FIELD,
  DASHBOARD_ATTENTION_TAB,
  DASHBOARD_ATTENTION_WIDGETS,
  LAYOUT_DASHBOARD_ATTENTION,
} from 'src/constants/universal-identifiers';

// La página del dueño para la atención: cuántas conversaciones hay abiertas,
// cuántas sin nadie, cuáles van tarde con el SLA y cómo se reparten por agente
// y por bandeja. Es la supervisión que Chatwoot da en sus informes, pero sobre
// el espejo, al lado de los dashboards de ventas.
//
// Type DASHBOARD, como los de Subscriptions: su instalador crea el registro de
// Dashboard que lo muestra en la sección Dashboards. El Agent no la ve, porque
// su rol no lee dashboards.
//
// «Open» es `status` IS OPEN, desde que el estado es SELECT (#72). Los
// valores de filtro van como los lee el motor de gráficos:
// `'["BREACHED"]'` para un SELECT, `'PAST_30_DAY'` para una fecha relativa.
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

const OPEN = { fieldMetadataUniversalIdentifier: CONV_STATUS_SELECT_FIELD, operand: 'IS', value: '["OPEN"]' } as const;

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

const count = {
  aggregateFieldMetadataUniversalIdentifier: CHAT_CONVERSATION_TITLE_FIELD_UNIVERSAL_IDENTIFIER,
  aggregateOperation: AggregateOperations.COUNT,
} as const;

export default definePageLayout({
  universalIdentifier: LAYOUT_DASHBOARD_ATTENTION,
  name: 'Chat · Attention',
  type: 'DASHBOARD',
  tabs: [
    {
      universalIdentifier: DASHBOARD_ATTENTION_TAB,
      title: 'Attention',
      position: 0,
      icon: 'IconMessages',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.open,
          title: 'Open',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: card(0, 0),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            ...count,
            displayDataLabel: true,
            ...CHART,
            filter: { recordFilters: [OPEN] },
          },
        },
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.unassigned,
          title: 'Unassigned',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: card(0, 3),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            ...count,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [OPEN, { fieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD, operand: 'IS_EMPTY', value: '' }],
            },
          },
        },
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.breached,
          title: 'SLA breached',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: card(0, 6),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            ...count,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [OPEN, { fieldMetadataUniversalIdentifier: CONV_SLA_STATE_FIELD, operand: 'IS', value: '["BREACHED"]' }],
            },
          },
        },
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.dueSoon,
          title: 'SLA about to breach',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: card(0, 9),
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            ...count,
            displayDataLabel: true,
            ...CHART,
            filter: {
              recordFilters: [OPEN, { fieldMetadataUniversalIdentifier: CONV_SLA_STATE_FIELD, operand: 'IS', value: '["DUE_SOON"]' }],
            },
          },
        },
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.byAgent,
          title: 'Open by agent',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: panel(2, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            ...count,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: CONV_ASSIGNEE_MEMBER_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            filter: { recordFilters: [OPEN] },
          },
        },
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.bySla,
          title: 'SLA of the open ones',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: panel(2, 6),
          configuration: {
            configurationType: 'PIE_CHART',
            ...count,
            groupByFieldMetadataUniversalIdentifier: CONV_SLA_STATE_FIELD,
            displayLegend: true,
            ...CHART,
            filter: { recordFilters: [OPEN] },
          },
        },
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.byInbox,
          title: 'Open by inbox',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: panel(7, 0),
          configuration: {
            configurationType: 'BAR_CHART',
            ...count,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: CONV_INBOX_FIELD,
            primaryAxisOrderBy: 'VALUE_DESC',
            ...BAR,
            filter: { recordFilters: [OPEN] },
          },
        },
        {
          universalIdentifier: DASHBOARD_ATTENTION_WIDGETS.byDay,
          title: 'New per day (30 days)',
          type: 'GRAPH',
          objectUniversalIdentifier: CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER,
          position: panel(7, 6),
          configuration: {
            configurationType: 'BAR_CHART',
            ...count,
            primaryAxisGroupByFieldMetadataUniversalIdentifier: CONV_CREATED_AT_FIELD,
            primaryAxisDateGranularity: ObjectRecordGroupByDateGranularity.DAY,
            primaryAxisOrderBy: 'FIELD_ASC',
            ...BAR,
            filter: {
              recordFilters: [{ fieldMetadataUniversalIdentifier: CONV_CREATED_AT_FIELD, operand: 'IS_RELATIVE', value: 'PAST_30_DAY' }],
            },
          },
        },
      ],
    },
  ],
});
