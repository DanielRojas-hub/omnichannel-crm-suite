import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { AGENT_MODEL_ID } from 'src/constants/agent-model';

// UN AGENTE SIN MODELO CAMBIA DE MODELO SOLO
//
// `modelId` es opcional en `defineAgent`, y sin él el agente sigue el nivel de
// agentes del workspace, que Twenty puede cambiar en una subida: pasó en la 2.40,
// cuando los cuatro agentes bajaron a `fast` sin que nadie lo decidiera (#138).
// Nada avisa: el `apply` pasa y el agente sigue respondiendo, solo que con otro
// modelo. Esta prueba lo ve en cuanto alguien añade un agente sin fijarlo.
const AGENTS = join(import.meta.dirname, '..', '..', 'src', 'agents');

const agentFiles = readdirSync(AGENTS).filter((name) => name.endsWith('.agent.ts'));

describe('modelo de los agentes', () => {
  test('el modelo fijado es el nivel smart de Twenty', () => {
    // El valor de `AUTO_SELECT_MODEL_ID_BY_TIER.smart` en `twenty-shared`.
    assert.equal(AGENT_MODEL_ID, 'default-smart-model');
  });

  test('hay agentes que comprobar', () => {
    assert.ok(agentFiles.length > 0, `no hay ningún *.agent.ts en ${AGENTS}`);
  });

  for (const file of agentFiles) {
    test(`${file} fija su modelo con AGENT_MODEL_ID`, () => {
      const source = readFileSync(join(AGENTS, file), 'utf8');

      assert.match(source, /^\s*modelId: AGENT_MODEL_ID,$/m);
    });
  }
});
