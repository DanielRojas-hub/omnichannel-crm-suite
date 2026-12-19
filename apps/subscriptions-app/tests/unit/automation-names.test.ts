import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { buildCatalog } from 'src/logic-functions/handlers/automations/catalog';
import { AUTOMATION_NAMES, AUTOMATION_PURPOSES, AUTOMATION_WORDS, automationName, automationPurpose } from 'src/ui/automation-names';

// Los workflows de la app, por su clave, en el idioma de quien mira (#237): el
// nombre y el propósito que manda el servidor son datos en inglés. Lo que se
// prueba: que dicen lo mismo que el catálogo, que tienen español, y que llegan
// al catálogo de traducciones.

const catalog = JSON.parse(readFileSync(new URL('../../locales/es-ES.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const t = ((descriptor: string | { message: string }) => (typeof descriptor === 'string' ? descriptor : descriptor.message)) as Parameters<
  typeof automationName
>[0];
const everyWorkflow = buildCatalog({ chat: { inboxId: 'inbox-1', paymentTemplate: null, reminderTemplate: null } });

describe('the words of the workflows', () => {
  test('each workflow of the catalog has its name and its purpose, the same as the server says them', () => {
    for (const spec of everyWorkflow) {
      assert.equal(AUTOMATION_NAMES[spec.key]?.message, spec.name.replace(/^Subscriptions · /, ''), `${spec.key}: name`);

      const purpose = AUTOMATION_PURPOSES[spec.key];

      assert.ok(purpose, `${spec.key}: no purpose`);
      assert.equal(automationPurpose(t, spec.key, true, ''), spec.purpose, `${spec.key}: purpose, with the notice it gives`);
      assert.equal(purpose.tells?.message, spec.tells, `${spec.key}: the notice`);
    }

    assert.equal(Object.keys(AUTOMATION_NAMES).length, everyWorkflow.length, 'a name for a workflow the catalog does not have');
  });

  test('without a notice, the purpose promises none; one the catalog no longer has keeps the server’s words', () => {
    assert.equal(automationPurpose(t, 'payment-received', false, ''), 'A confirmed payment extends the subscription and earns the team its commission.');
    assert.equal(automationPurpose(t, 'removed:abc', false, 'Not in the current catalog: removed.'), 'Not in the current catalog: removed.');
    assert.equal(automationName(t, null, 'Pay team commissions'), 'Pay team commissions');
  });

  test('every word has its Spanish, and the settings panel names them all: the extractor reads only components', () => {
    const panel = readFileSync(new URL('../../src/front-components/settings.front-component.tsx', import.meta.url), 'utf8');
    const named = new Set([...panel.matchAll(/msg\('((?:[^'\\]|\\.)*)'\)/g)].map((match) => match[1]));

    for (const word of AUTOMATION_WORDS) {
      const spanish = catalog[word.message];

      assert.ok(typeof spanish === 'string' && spanish.trim() !== '', `«${word.message}» sin español`);
      assert.ok(named.has(word.message), `falta «${word.message}» en el panel`);
    }
  });
});
