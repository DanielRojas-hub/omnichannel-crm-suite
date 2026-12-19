# Twenty: escribir `null` en un campo compuesto no lo vacía, y no avisa

## Nota (español)

Encontrado el 2026-09-23 al probar en local el PR5 de las mejoras del cliente (totales del
cliente). Un pago que pasaba de CONFIRMED a REFUNDED tenía que quedarse sin «lo que se
queda el negocio» (`businessAmount`, CURRENCY). La función escribía
`updatePayment(data: { businessAmount: null })`, la API contestaba bien y **el importe
viejo seguía ahí**.

**Qué pasa, comprobado en el código de v2.41.0 y en local:**

- `formatCompositeField` (`engine/twenty-orm/utils/format-data.util.ts`) traduce el valor de
  un campo compuesto a sus columnas (`businessAmountAmountMicros`,
  `businessAmountCurrencyCode`) y solo escribe una subcolumna
  `if (value && value[sub] !== undefined)`.
- Con `value === null` no escribe ninguna: el `null` desaparece y la mutación acaba sin tocar
  el campo. No hay error, ni en la respuesta ni en los logs.
- `{ amountMicros: null, currencyCode: 'USD' }` sí vacía el importe (medido: la columna queda
  en `NULL`).

**Rodeo:** vaciar un campo de moneda con `{ amountMicros: null, currencyCode }`. Lo hace
`moneyWrite` en `apps/subscriptions-app/src/logic-functions/handlers/money.ts`.

**Buscado en `twentyhq/twenty` el 2026-09-23:** no hay un issue igual. El más cercano es
#23024 (cerrado): un update parcial de EMAILS ponía a `null` el `primaryEmail`. Es el caso
contrario, en la misma función.

---

## Issue (English, ready to paste)

**Title:** Updating a composite field to `null` is silently ignored

**Version:** v2.41.0, self-hosted.

**What happens**

On a record with a CURRENCY field that has a value:

```graphql
mutation {
  updatePayment(id: "…", data: { businessAmount: null }) {
    businessAmount { amountMicros currencyCode }
  }
}
```

The mutation succeeds and returns the old amount; the columns are not touched. No error is
raised. Sending the sub-fields explicitly works:

```graphql
data: { businessAmount: { amountMicros: null, currencyCode: "USD" } }
```

**Why**

`formatCompositeField` (`packages/twenty-server/src/engine/twenty-orm/utils/format-data.util.ts`)
only maps a sub-field when `value && value[subFieldKey] !== undefined`. With `value === null`
the loop writes nothing, so the whole field is dropped from the update.

**Expected**

Either clear every sub-field (the natural reading of `null` for a nullable field, and what the
GraphQL input type allows), or reject the input with a validation error. Silently keeping the
old value makes the client believe the field was cleared.

**Impact**

Code that recomputes a stored amount and writes `null` when there is nothing to store (here: a
refunded payment's net amount, a customer's totals once their last payment is refunded)
leaves stale amounts behind without any signal.

**Related:** #23024 (partial EMAILS updates nulling `primaryEmail`), in the same function.
