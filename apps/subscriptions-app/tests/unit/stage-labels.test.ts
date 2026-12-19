import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import customerStatus from 'src/fields/person-customer-status.field';
import { STAGES } from 'src/logic-functions/handlers/stages';
import { STAGE_COLORS, STAGE_HELP, STAGE_LABELS } from 'src/ui/stage-labels';

// Las etapas en las páginas de la app, en un idioma, frente a las opciones del
// campo, que llevan los dos («Cotizado · Quoted»): la misma palabra en inglés,
// la misma en español según el catálogo, y el mismo color.

type Option = { value: string; label: string; color: string };

const options = (customerStatus.config as unknown as { options: Option[] }).options;
const catalog = JSON.parse(readFileSync(new URL('../../locales/es-ES.json', import.meta.url), 'utf8')) as Record<string, unknown>;
/** The components' strings sit at the top of the catalog; the sections are the manifest's (view names and such). */
const spanishOf = (english: string): string | undefined => (typeof catalog[english] === 'string' ? (catalog[english] as string) : undefined);

describe('the stage labels of the app’s pages', () => {
  test('each stage has a label, a help line and a colour', () => {
    for (const stage of STAGES) {
      assert.ok(STAGE_LABELS[stage].message, stage);
      assert.ok(STAGE_HELP[stage].message, stage);
      assert.ok(STAGE_COLORS[stage], stage);
    }
  });

  test('they say what the field’s options say, in each language, with their colour', () => {
    for (const option of options) {
      const stage = option.value as (typeof STAGES)[number];
      const english = STAGE_LABELS[stage].message as string;
      const halves = option.label.split(' · ');
      const spanish = spanishOf(english);

      assert.equal(halves[halves.length - 1], english, option.value);
      assert.equal(typeof spanish, 'string', `"${english}" has no Spanish in the catalog`);
      assert.equal(halves[0], spanish === english ? english : spanish, option.value);
      assert.equal(STAGE_COLORS[stage], option.color, option.value);
    }
  });
});

describe('the catalog', () => {
  // The extractor reads only the files that define components: the words of
  // stage-labels.ts reach the catalog because Home names them too.
  test('Home names every stage word, so each one is translated', () => {
    const home = readFileSync(new URL('../../src/front-components/home.front-component.tsx', import.meta.url), 'utf8');
    const named = new Set([...home.matchAll(/msg\('([^']*)'\)/g)].map((match) => match[1]));

    for (const stage of STAGES) {
      assert.ok(named.has(STAGE_LABELS[stage].message as string), `${stage}: ${STAGE_LABELS[stage].message}`);
      assert.ok(named.has(STAGE_HELP[stage].message as string), `${stage}: ${STAGE_HELP[stage].message}`);
    }
  });
});
