// MONEY NEVER ADDS UP ACROSS CURRENCIES (#230)
//
// A widget that sums a currency field adds every currency as if it were one:
// 418.50 USD and 14 EUR came out as 432.5, with no currency at all. Decided on
// 2026-09-24: a total per currency, nothing converted.
//
//   · A card is one big number, and a number has one currency: the cards count
//     the business's currency and say so. A per-currency bar chart was tried in
//     the card and could not be read at that size.
//   · A chart splits each bar by currency, with the legend naming them: that is
//     where another currency shows up on the dashboards. Home adds up every
//     currency apart ("377 USD · 14 EUR").
//
// The business's currency is written here and not read from CURRENCY_CODE: a
// layout is a manifest, with no workspace variable to read. A business in
// another currency changes this line.
export const CARD_CURRENCY = 'USD';

/** The filter that keeps a card to the business's currency. */
export const inCardCurrency = (moneyField: string) =>
  ({ fieldMetadataUniversalIdentifier: moneyField, subFieldName: 'currencyCode', operand: 'IS', value: JSON.stringify([CARD_CURRENCY]) }) as const;

/** The currency after the number, since a chart shows none of its own. */
export const CARD_SUFFIX = ` ${CARD_CURRENCY}`;

/** Each bar of a money chart, split by currency. */
export const splitByCurrency = (moneyField: string) =>
  ({
    secondaryAxisGroupByFieldMetadataUniversalIdentifier: moneyField,
    secondaryAxisGroupBySubFieldName: 'currencyCode',
    groupMode: 'GROUPED',
    displayLegend: true,
  }) as const;
