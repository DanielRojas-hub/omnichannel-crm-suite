import type { PaymentRecord, PersonRecord, SubscriptionRecord } from 'src/logic-functions/handlers/records';

import { connection } from './fake-core-api-client';

// Rows the way the loaders return them, with every field present so a change
// in the record types shows up here instead of as an `undefined` at runtime.

export const NOW = '2026-09-10T12:00:00.000Z';

export const usd = (amount: number) => ({ amountMicros: Math.round(amount * 1_000_000), currencyCode: 'USD' });

/** A settled customer: active since June, with a platform. A test that needs it empty says so. */
export const person = (patch: Partial<PersonRecord> = {}): PersonRecord => ({
  id: 'person-1',
  name: { firstName: 'Ana', lastName: 'Pérez' },
  phones: { primaryPhoneNumber: '', primaryPhoneCallingCode: '' },
  customerStatus: 'ACTIVE',
  priceTier: 'STANDARD',
  customerSince: '2026-06-10',
  platformId: 'plat-1',
  stageChangedAt: '2026-06-10T12:00:00.000Z',
  quotedPackageId: null,
  ...patch,
});

export const platform = { id: 'plat-1', name: 'MV PLAY', code: 'STREAMBOX' };

export const subscription = (patch: Partial<SubscriptionRecord> = {}): SubscriptionRecord => ({
  id: 'sub-1',
  name: 'Ana Pérez · MV PLAY · MV PLAY IPTV',
  status: 'ACTIVE',
  startsAt: '2026-06-10T12:00:00.000Z',
  expiresAt: '2026-10-01T00:00:00.000Z',
  reminderSentAt: null,
  isTrial: false,
  personId: 'person-1',
  platformId: 'plat-1',
  serviceId: 'svc-1',
  servicePlanId: 'plan-1',
  externalId: null,
  person: person(),
  platform,
  service: { id: 'svc-1', name: 'MV PLAY IPTV' },
  ...patch,
});

export const payment = (patch: Partial<PaymentRecord> = {}): PaymentRecord => ({
  id: 'pay-1',
  name: null,
  status: 'CONFIRMED',
  method: 'CARD',
  amount: usd(85),
  paidAt: NOW,
  appliedAt: null,
  extendedUntil: null,
  employeeId: null,
  pricePackageId: 'pkg-1',
  subscriptionId: 'sub-1',
  createdByMemberId: 'member-1',
  pricePackage: {
    id: 'pkg-1',
    name: '12 months · $85 + 4 free',
    servicePlanId: 'plan-1',
    duration: 12,
    durationUnit: 'MONTH',
    bonus: 4,
    priceTier: 'STANDARD',
    price: usd(85),
    servicePlan: { id: 'plan-1', name: '3 devices', serviceId: 'svc-1' },
  },
  subscription: subscription(),
  employee: null,
  ...patch,
});

/**
 * The genql nodes `loadPayment` reads, one hop each (money as BigFloat
 * strings): the payment with its package and employee, the subscription with
 * its person, platform and service, the team.
 */
export const paymentNodes = (row: PaymentRecord) => ({
  payments: connection([
    {
      ...row,
      subscription: undefined,
      amount: row.amount ? { amountMicros: String(row.amount.amountMicros), currencyCode: row.amount.currencyCode } : null,
      createdBy: { workspaceMemberId: row.createdByMemberId },
      pricePackage: row.pricePackage
        ? { ...row.pricePackage, price: row.pricePackage.price ? { amountMicros: String(row.pricePackage.price.amountMicros), currencyCode: 'USD' } : null }
        : null,
      employee: row.employee ? { ...row.employee, team: undefined } : null,
    },
  ]),
  subscriptions: row.subscription ? connection([row.subscription]) : connection([]),
  teams: row.employee?.team ? connection([row.employee.team]) : connection([]),
});
