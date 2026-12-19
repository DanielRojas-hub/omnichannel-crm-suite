import { FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineField } from 'twenty-sdk/define';
import { PERSON_PRICE_TIER_FIELD } from 'src/constants/universal-identifiers';

// Which price list this person is offered. It is the customer's, not the
// subscription's: the discount list is given to someone who complained, and
// from then on every service they buy is quoted from it.
export default defineField({
  universalIdentifier: PERSON_PRICE_TIER_FIELD,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.SELECT,
  name: 'priceTier',
  label: 'Price tier',
  description: 'Standard first; Discount only if they complained about the price. The actions warn when a package of the other list is charged.',
  icon: 'IconTag',
  defaultValue: "'STANDARD'",
  options: [
        { id: 'bb5c8d4a-4e19-54b9-ad64-c806350a6ad9', value: 'STANDARD', label: 'Estándar · Standard', position: 0, color: 'blue' },
        { id: '20da8fd1-0687-5c71-bc41-998edd992ea6', value: 'DISCOUNT', label: 'Descuento · Discount', position: 1, color: 'orange' },
  ],
});
