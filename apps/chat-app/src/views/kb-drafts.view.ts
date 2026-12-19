import { ViewFilterOperand, ViewSortDirection, ViewType, defineView } from 'twenty-sdk/define';

import {
  KB_ANSWER_FIELD,
  KB_ARTICLE_OBJECT,
  KB_CONVERSATION_FIELD,
  KB_DRAFTS_VIEW_ITEM_IDS,
  KB_LANGUAGE_FIELD,
  KB_QUESTION_FIELD,
  KB_SOURCE_COUNT_FIELD,
  KB_STATUS_FIELD,
  VIEW_KB_DRAFTS,
} from 'src/constants/universal-identifiers';

// Las respuestas que la IA propuso a partir de las conversaciones y nadie aprobó
// todavía, las más observadas primero. Aprobar es pasar el estado a «Aprobado».
export default defineView({
  universalIdentifier: VIEW_KB_DRAFTS,
  name: 'Drafts to approve',
  objectUniversalIdentifier: KB_ARTICLE_OBJECT,
  type: ViewType.TABLE,
  icon: 'IconBulb',
  position: 1,
  fields: [
    { universalIdentifier: KB_DRAFTS_VIEW_ITEM_IDS[0], fieldMetadataUniversalIdentifier: KB_QUESTION_FIELD, position: 0, isVisible: true, size: 280 },
    { universalIdentifier: KB_DRAFTS_VIEW_ITEM_IDS[1], fieldMetadataUniversalIdentifier: KB_ANSWER_FIELD, position: 1, isVisible: true, size: 320 },
    { universalIdentifier: KB_DRAFTS_VIEW_ITEM_IDS[2], fieldMetadataUniversalIdentifier: KB_SOURCE_COUNT_FIELD, position: 2, isVisible: true, size: 130 },
    { universalIdentifier: KB_DRAFTS_VIEW_ITEM_IDS[3], fieldMetadataUniversalIdentifier: KB_LANGUAGE_FIELD, position: 3, isVisible: true, size: 100 },
    { universalIdentifier: KB_DRAFTS_VIEW_ITEM_IDS[4], fieldMetadataUniversalIdentifier: KB_CONVERSATION_FIELD, position: 4, isVisible: true, size: 200 },
  ],
  filters: [
    { universalIdentifier: KB_DRAFTS_VIEW_ITEM_IDS[5], fieldMetadataUniversalIdentifier: KB_STATUS_FIELD, operand: ViewFilterOperand.IS, value: ['DRAFT'] },
  ],
  sorts: [
    { universalIdentifier: KB_DRAFTS_VIEW_ITEM_IDS[6], fieldMetadataUniversalIdentifier: KB_SOURCE_COUNT_FIELD, direction: ViewSortDirection.DESC },
  ],
});
