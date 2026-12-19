import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { EmployeeRecord } from 'src/logic-functions/handlers/records';
import { pickSaleEmployee, soleActiveEmployee } from 'src/logic-functions/handlers/sellers';

// Quién vendió, entre las filas de empleado de un miembro: una por equipo, y un
// equipo por plataforma. La venta va a la bolsa de la plataforma de la suscripción.

const row = (id: string, platformId: string | null, patch: Partial<EmployeeRecord> = {}): EmployeeRecord => ({
  id,
  name: 'Luis',
  teamId: `team-${id}`,
  isActive: true,
  workspaceMemberId: 'member-1',
  team: { id: `team-${id}`, name: `Team ${id}`, platformId },
  ...patch,
});

describe('pickSaleEmployee', () => {
  const enlinea = row('enl', 'plat-enlinea');
  const streambox = row('mvp', 'plat-streambox');
  const all = row('all', null);

  test('the row of the team that sells for the platform', () => {
    assert.equal(pickSaleEmployee([enlinea, streambox], 'plat-streambox')?.id, 'mvp');
    assert.equal(pickSaleEmployee([streambox, enlinea, all], 'plat-enlinea')?.id, 'enl');
  });

  test('else the row of a team that sells for all of them', () => {
    assert.equal(pickSaleEmployee([enlinea, all], 'plat-other')?.id, 'all');
  });

  test('else the only row there is, whatever its platform: they sold it', () => {
    assert.equal(pickSaleEmployee([enlinea], 'plat-streambox')?.id, 'enl');
  });

  test('two teams, none of this platform: nobody is guessed', () => {
    assert.equal(pickSaleEmployee([enlinea, streambox], 'plat-other'), null);
    assert.equal(pickSaleEmployee([], 'plat-other'), null);
  });

  test('a team they left counts only when there is no other', () => {
    const left = row('mvp', 'plat-streambox', { isActive: false });

    assert.equal(pickSaleEmployee([left, enlinea], 'plat-streambox')?.id, 'enl');
    assert.equal(pickSaleEmployee([left], 'plat-streambox')?.id, 'mvp');
  });
});

describe('soleActiveEmployee', () => {
  test('their only active row, or nobody when there are several', () => {
    assert.equal(soleActiveEmployee([{ id: 'a', isActive: true }]), 'a');
    assert.equal(soleActiveEmployee([{ id: 'a', isActive: true }, { id: 'b', isActive: false }]), 'a');
    assert.equal(soleActiveEmployee([{ id: 'a', isActive: true }, { id: 'b', isActive: null }]), null);
    assert.equal(soleActiveEmployee([]), null);
  });
});
