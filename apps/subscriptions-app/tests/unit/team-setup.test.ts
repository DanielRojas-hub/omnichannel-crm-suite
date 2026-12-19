import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { membersWithoutEmployee } from 'src/logic-functions/handlers/team-setup';

describe('membersWithoutEmployee', () => {
  test('lists the members no Employee points to, by name, and falls back to the email', () => {
    const result = membersWithoutEmployee(
      [
        { id: 'm1', userEmail: 'luis@example.com', name: { firstName: 'Luis', lastName: 'Pérez' } },
        { id: 'm2', userEmail: 'ana@example.com', name: { firstName: 'Ana', lastName: null } },
        { id: 'm3', userEmail: 'owner@example.com', name: null },
      ],
      [{ workspaceMemberId: 'm2' }, { workspaceMemberId: null }],
    );

    assert.deepEqual(result, [
      { id: 'm1', name: 'Luis Pérez', email: 'luis@example.com' },
      { id: 'm3', name: 'owner@example.com', email: 'owner@example.com' },
    ]);
  });

  test('nobody missing, nothing listed', () => {
    assert.deepEqual(membersWithoutEmployee([{ id: 'm1', userEmail: null, name: null }], [{ workspaceMemberId: 'm1' }]), []);
  });
});
