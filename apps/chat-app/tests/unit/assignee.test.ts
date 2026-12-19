import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  type ChatwootAgent,
  isUuid,
  matchAgentToWorkspaceMember,
} from 'src/logic-functions/handlers/chatwoot/assignee';

// Traduce el id numérico del agente de Chatwoot a algo con lo que buscar el
// `WorkspaceMember` de Twenty. Está exportada aparte **con un comentario que
// dice que es para poder probarla sin red**, y hasta ahora no tenía prueba.

const agente = (parciales: Partial<ChatwootAgent> = {}): ChatwootAgent => ({
  id: 1,
  name: 'Agente Demo',
  email: 'agente@ejemplo.com',
  ...parciales,
});

describe('matchAgentToWorkspaceMember', () => {
  test('devuelve la correlación que escribió el aprovisionamiento', () => {
    const agentes = [agente({ custom_attributes: { twenty_member_id: 'uuid-1' } })];

    assert.deepEqual(matchAgentToWorkspaceMember(agentes, 1), {
      candidateId: 'uuid-1',
      email: 'agente@ejemplo.com',
    });
  });

  test('sin correlación, queda el email como plan B', () => {
    assert.deepEqual(matchAgentToWorkspaceMember([agente()], 1), {
      candidateId: undefined,
      email: 'agente@ejemplo.com',
    });
  });

  test('el email se normaliza, porque con él se va a comparar', () => {
    const agentes = [agente({ email: '  Agente@Ejemplo.COM  ' })];

    assert.equal(matchAgentToWorkspaceMember(agentes, 1)?.email, 'agente@ejemplo.com');
  });

  test('un agente que no está en la lista da null, no una excepción', () => {
    // Pasa de verdad: un agente borrado en Chatwoot cuyo id sigue en una
    // conversación vieja del espejo.
    assert.equal(matchAgentToWorkspaceMember([agente()], 999), null);
  });

  test('sin correlación y sin email no hay nada que buscar', () => {
    assert.equal(matchAgentToWorkspaceMember([agente({ email: '' })], 1), null);
  });

  test('elige por id, no por posición', () => {
    const agentes = [
      agente({ id: 7, email: 'siete@ejemplo.com' }),
      agente({ id: 3, email: 'tres@ejemplo.com' }),
    ];

    assert.equal(matchAgentToWorkspaceMember(agentes, 3)?.email, 'tres@ejemplo.com');
  });
});

describe('isUuid — lo que separa un campo editado a mano de una excepción', () => {
  test('un id de Twenty pasa', () => {
    assert.equal(isUuid('b8b798be-15fe-40b8-abae-3cc24790851e'), true);
  });

  test('en mayúsculas también: Chatwoot guarda lo que le escriban', () => {
    assert.equal(isUuid('B8B798BE-15FE-40B8-ABAE-3CC24790851E'), true);
  });

  test('«demo» no, y no es un caso inventado', () => {
    // El agente de la instancia de desarrollo lleva exactamente esto en
    // `custom_attributes.twenty_member_id`. Sin este filtro, la API rechaza el
    // filtro con un error de GraphQL y `CoreApiClient` lo lanza en mitad del
    // espejado de la conversación.
    assert.equal(isUuid('demo'), false);
  });

  test('ni algo con la pinta pero mal medido', () => {
    assert.equal(isUuid('b8b798be-15fe-40b8-abae-3cc24790851'), false);
    assert.equal(isUuid('b8b798be15fe40b8abae3cc24790851e'), false);
    assert.equal(isUuid(''), false);
  });

  test('ni un uuid con basura pegada delante o detrás', () => {
    // Sin los anclajes del patrón esto pasaría, y el filtro volvería a explotar.
    assert.equal(isUuid(' b8b798be-15fe-40b8-abae-3cc24790851e'), false);
    assert.equal(isUuid('b8b798be-15fe-40b8-abae-3cc24790851e;drop'), false);
  });
});
