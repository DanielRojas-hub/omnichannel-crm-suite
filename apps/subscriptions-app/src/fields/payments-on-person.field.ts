import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';
import {
  PAYMENTS_ON_PERSON_FIELD,
  PAYMENT_OBJECT,
  PAYMENT_PERSON_FIELD,
} from 'src/constants/universal-identifiers';

// Inverse side of `payment.person`, which the app copies from each payment's
// subscription. It is what the "Payments" tables list: on the person page and
// on every conversation of that person.
export default defineField({
  universalIdentifier: PAYMENTS_ON_PERSON_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'payments',
  label: 'Payments',
  description: 'Every payment of their subscriptions. Kept by the app from each subscription.',
  icon: 'IconReceipt',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: PAYMENT_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: PAYMENT_PERSON_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
