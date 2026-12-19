import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import opportunityLostReason from 'src/fields/opportunity-lost-reason.field';
import customerStatus from 'src/fields/person-customer-status.field';
import personLostReason from 'src/fields/person-lost-reason.field';
import { LOST_REASONS as HANDLER_REASONS, STAGES } from 'src/logic-functions/handlers/stages';
import { LOST_REASONS } from 'src/ui/forms-logic';

// Las opciones de las etapas y de los motivos de pérdida. Twenty no traduce las
// opciones de un SELECT, así que llevan los dos idiomas, «Cotizado · Quoted»;
// esta prueba las mantiene de acuerdo con el embudo (handlers/stages.ts), con
// lo que ofrece el formulario «Mark lost» y con el catálogo en español.

type Option = { value: string; label: string };

const optionsOf = (field: { config: unknown }): Option[] => (field.config as { options: Option[] }).options;

const catalog = JSON.parse(readFileSync(new URL('../../locales/es-ES.json', import.meta.url), 'utf8')) as Record<string, unknown>;

/** "Cotizado · Quoted"; just "Lead" when both languages say the same. */
const bilingual = (english: string, spanish: string): string => (spanish === english ? english : `${spanish} · ${english}`);

describe('the customer stages', () => {
  test('the field offers exactly the stages of the funnel, in its order', () => {
    assert.deepEqual(
      optionsOf(customerStatus).map((option) => option.value),
      [...STAGES],
    );
  });

  test('each option is named in Spanish and in English, or once when both say the same', () => {
    for (const option of optionsOf(customerStatus)) {
      const halves = option.label.split(' · ');

      assert.ok(halves.length <= 2 && halves.every((half) => half.trim() !== '' && half === half.trim()), `${option.value}: "${option.label}"`);
    }
  });
});

describe('the lost reasons', () => {
  test('a lost person has the reasons the "Mark lost" form offers, the same as an opportunity', () => {
    assert.deepEqual(
      optionsOf(personLostReason).map((option) => option.value),
      [...LOST_REASONS],
    );
    // The functions keep their own copy: the forms do not import from them.
    assert.deepEqual([...HANDLER_REASONS], [...LOST_REASONS]);
    assert.deepEqual(
      optionsOf(personLostReason).map((option) => option.value),
      optionsOf(opportunityLostReason).map((option) => option.value),
    );
  });

  test('each reason says, in both languages, what the form says', () => {
    const opportunity = optionsOf(opportunityLostReason);

    optionsOf(personLostReason).forEach((option, index) => {
      const english = opportunity[index].label;
      const spanish = catalog[english];

      assert.equal(typeof spanish, 'string', `"${english}" has no Spanish name in the catalog`);
      assert.equal(option.label, bilingual(english, spanish as string), option.value);
    });
  });
});
