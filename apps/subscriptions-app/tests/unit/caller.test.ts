import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { OWNER_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { canManageMoneyByRoles } from 'src/logic-functions/handlers/permissions';

// "May this caller see and move money" is "is this caller an Owner or an
// admin" (#216). The rows are what `currentUser.workspaceMember.roles` returns.

const owner = { universalIdentifier: OWNER_ROLE_UNIVERSAL_IDENTIFIER, canUpdateAllSettings: false };
const admin = { universalIdentifier: '20202020-02c2-43f2-b94d-cab1f2b532eb', canUpdateAllSettings: true };
const agent = { universalIdentifier: 'e1f689a2-66a2-5dfd-b7c2-af23b165ad7a', canUpdateAllSettings: false };
// Twenty's default role: it can update every object, payouts included, and
// that is exactly why "may write payouts" was the wrong question.
const member = { universalIdentifier: '91c1081d-22bd-44d4-b6da-49080ad127b0', canUpdateAllSettings: false };

describe('canManageMoneyByRoles', () => {
  test('the Owner and the admin handle money', () => {
    assert.equal(canManageMoneyByRoles([owner]), true);
    assert.equal(canManageMoneyByRoles([admin]), true);
  });

  test('Member, the default role, does not, even though it may write payouts', () => {
    assert.equal(canManageMoneyByRoles([member]), false);
  });

  test('neither does the Agent', () => {
    assert.equal(canManageMoneyByRoles([agent]), false);
  });

  test('one money role among several is enough', () => {
    assert.equal(canManageMoneyByRoles([member, owner]), true);
  });

  test('no roles, or roles without an identifier, say no', () => {
    assert.equal(canManageMoneyByRoles([]), false);
    assert.equal(canManageMoneyByRoles([{ universalIdentifier: null, canUpdateAllSettings: null }]), false);
  });
});
