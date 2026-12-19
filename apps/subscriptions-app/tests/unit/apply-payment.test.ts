import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { applyPayment } from 'src/logic-functions/handlers/apply-payment';

import { FakeCoreApiClient } from './fake-core-api-client';
import { NOW, payment, paymentNodes, person, subscription } from './fixtures';

describe('applyPayment', () => {
  test('extends a live subscription from its expiry and marks the payment applied', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment()) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, true);
    assert.equal(result.applied, true);
    // 12 + 4 months from 2026-10-01
    assert.equal(result.expiresAt, '2028-02-01T00:00:00.000Z');
    assert.equal(result.expiresOn, '2028-02-01', 'a date the customer can read');
    assert.equal(result.amount, '85', 'number alone for templates');
    assert.equal(result.amountFormatted, '85 USD');
    assert.equal(result.monthsAdded, 16);
    assert.equal(result.durationText, '16 meses');
    assert.equal(result.isTrial, false);
    assert.equal(result.extendedFromCurrent, true);
    assert.equal(result.personId, 'person-1');
    assert.equal(result.customerName, 'Ana Pérez');
    assert.equal(result.platformName, 'MV PLAY');
    assert.equal(result.becameCustomer, false, 'already ACTIVE');
    assert.equal(client.mutationsNamed('updatePerson').length, 0);

    const [sub] = client.mutationsNamed('updateSubscription');
    const data = sub.args.data as Record<string, unknown>;

    assert.equal(data.status, 'ACTIVE');
    assert.equal(data.expiresAt, '2028-02-01T00:00:00.000Z');
    assert.equal(data.reminderSentAt, null);
    assert.equal('startsAt' in data, false, 'an existing start date is kept');

    const [pay] = client.mutationsNamed('updatePayments');
    const payData = pay.args.data as Record<string, unknown>;

    assert.equal(payData.appliedAt, NOW);
    assert.equal(payData.extendedUntil, '2028-02-01T00:00:00.000Z');
    assert.equal(payData.name, '12 months · $85 + 4 free · 85 USD · 2026-09-10');
    assert.deepEqual(pay.args.filter, { id: { eq: 'pay-1' }, appliedAt: { is: 'NULL' } }, 'solo si nadie lo aplicó antes');
    assert.deepEqual(
      client.mutations.map((entry) => entry.name),
      ['updatePayments', 'updateSubscription'],
      'primero se reclama el pago y después se alarga la suscripción',
    );
  });

  test('un pago que otra ejecución reclamó antes no se aplica dos veces', async () => {
    // El servidor no devuelve ninguna fila: el filtro `appliedAt IS NULL` no
    // casó, o sea que alguien lo aplicó entre la lectura y la escritura.
    const client = new FakeCoreApiClient({ ...paymentNodes(payment()), updatePayments: [] });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, true);
    assert.equal(result.applied, false);
    assert.equal(result.alreadyApplied, true);
    assert.equal(client.mutationsNamed('updateSubscription').length, 0, 'la suscripción no se alarga dos veces');
    assert.equal(client.mutationsNamed('updatePerson').length, 0);
  });

  test('the first paid payment turns a lead into a customer, dated today', async () => {
    const first = payment({ subscription: subscription({ person: person({ customerStatus: 'LEAD', customerSince: null }) }) });
    const client = new FakeCoreApiClient({ ...paymentNodes(first) });
    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.becameCustomer, true);
    assert.deepEqual(client.mutationsNamed('updatePerson')[0].args, {
      id: 'person-1',
      data: { customerStatus: 'ACTIVE', stageChangedAt: NOW, customerSince: '2026-09-10' },
    });
  });

  // The funnel's rule (handlers/stages.ts): whoever pays is a customer, from any
  // stage; the platform is filled only when still empty. The seller does not
  // become the customer's owner: nobody owns one, the platform's team does
  // (#312), and the commission follows «Registered by» on its own.
  test('a lead gets the subscription’s platform, and no owner: not even the seller', async () => {
    const first = payment({
      subscription: subscription({ person: person({ customerStatus: 'QUOTED', customerSince: null, platformId: null }) }),
    });
    const client = new FakeCoreApiClient({ ...paymentNodes(first) });

    await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.deepEqual(client.mutationsNamed('updatePerson')[0].args.data, {
      platformId: 'plat-1',
      customerSince: '2026-09-10',
      customerStatus: 'ACTIVE',
      stageChangedAt: NOW,
    });
  });

  test('a returning inactive customer becomes active again and keeps the original date', async () => {
    const back = payment({ subscription: subscription({ person: person({ customerStatus: 'INACTIVE', customerSince: '2025-01-05' }) }) });
    const client = new FakeCoreApiClient({ ...paymentNodes(back) });
    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.becameCustomer, true);
    assert.deepEqual(client.mutationsNamed('updatePerson')[0].args.data, { customerStatus: 'ACTIVE', stageChangedAt: NOW });
  });

  test('a free two-hour trial adds two hours from now, marks the trial and puts the lead on trial, not as a customer', async () => {
    const free = payment({
      amount: { amountMicros: 0, currencyCode: 'USD' },
      pricePackage: { id: 'pkg-trial', name: '2 hours · Trial', servicePlanId: 'plan-1', duration: 2, durationUnit: 'HOUR', bonus: 0, priceTier: 'STANDARD', price: { amountMicros: 0, currencyCode: 'USD' }, servicePlan: null },
      subscription: subscription({ status: 'PENDING', expiresAt: null, startsAt: null, person: person({ customerStatus: 'LEAD', customerSince: null }) }),
    });
    const client = new FakeCoreApiClient({ ...paymentNodes(free) });
    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.applied, true);
    assert.equal(result.expiresAt, '2026-09-10T14:00:00.000Z');
    assert.equal(result.durationText, '2 horas');
    assert.equal(result.monthsAdded, 0, 'not months');
    assert.equal(result.isTrial, true);
    assert.equal(result.becameCustomer, false);
    assert.deepEqual(client.mutationsNamed('updatePerson')[0].args.data, { customerStatus: 'TRIAL', stageChangedAt: NOW });

    const data = client.mutationsNamed('updateSubscription')[0].args.data as Record<string, unknown>;

    assert.equal(data.isTrial, true);
    assert.equal(data.status, 'ACTIVE');
  });

  test('a package with no duration fails loudly', async () => {
    const empty = payment();
    empty.pricePackage!.duration = 0;
    empty.pricePackage!.bonus = 0;
    const client = new FakeCoreApiClient({ ...paymentNodes(empty) });
    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /has no duration/);
  });

  test('a lapsed subscription starts today', async () => {
    const lapsed = payment({ subscription: subscription({ status: 'EXPIRED', expiresAt: '2026-08-01T00:00:00.000Z', startsAt: null }) });
    const client = new FakeCoreApiClient({ ...paymentNodes(lapsed) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.expiresAt, '2028-01-10T12:00:00.000Z');
    assert.equal(result.extendedFromCurrent, false);

    const data = client.mutationsNamed('updateSubscription')[0].args.data as Record<string, unknown>;

    assert.equal(data.startsAt, NOW, 'a subscription without a start gets one');
  });

  test('is idempotent: an applied payment changes nothing', async () => {
    const applied = payment({ appliedAt: '2026-09-10T11:00:00.000Z', extendedUntil: '2028-02-01T00:00:00.000Z' });
    const client = new FakeCoreApiClient({ ...paymentNodes(applied) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, true);
    assert.equal(result.alreadyApplied, true);
    assert.equal(result.expiresAt, '2028-02-01T00:00:00.000Z');
    assert.equal(client.mutations.length, 0);
  });

  test('a pending payment is skipped, not failed', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ status: 'PENDING' })) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, true);
    assert.equal(result.applied, false);
    assert.match(result.skipped ?? '', /PENDING/);
    assert.equal(client.mutations.length, 0);
  });

  test('warns when the package tier is not the customer tier', async () => {
    const discount = payment();
    discount.pricePackage!.priceTier = 'DISCOUNT';
    const client = new FakeCoreApiClient({ ...paymentNodes(discount) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.match(result.warning ?? '', /DISCOUNT.*STANDARD/);
  });

  test('fails loudly when the payment does not exist', async () => {
    const client = new FakeCoreApiClient();

    const result = await applyPayment(client.asClient(), { paymentId: 'nope', now: NOW });

    assert.equal(result.ok, false);
    assert.match(result.error ?? '', /not found/);
    // El filtro del aviso mira este campo: si un fallo dijera `applied: true`,
    // el cliente recibiría el mensaje con todo en blanco (#84).
    assert.equal(result.applied, false);
    assert.equal(result.isTrial, false, 'un fallo no sabe si era prueba, y por eso el filtro no puede mirar solo eso');
  });

  // #224: «Registrar pago» sobre una suscripción cancelada la volvía ACTIVE, y
  // la de un cliente bloqueado se alargaba un mes. Los formularios ya no lo
  // ofrecen y las rutas lo rechazan; esto es para un pago que entra por otro
  // lado (la tabla de pagos, la API).
  test('una suscripción cancelada no vuelve con un pago: se salta, sin tocar nada', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ subscription: subscription({ status: 'CANCELLED' }) })) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, true, 'un salto, no un fallo: la ejecución sigue verde');
    assert.equal(result.applied, false);
    assert.match(result.skipped ?? '', /cancelled/);
    assert.equal(client.mutations.length, 0, 'ni se reclama el pago ni se toca la suscripción');
  });

  test('a un cliente bloqueado no se le alarga el servicio', async () => {
    const blocked = subscription({ person: person({ customerStatus: 'BLOCKED' }) });
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ subscription: blocked })) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, true);
    assert.equal(result.applied, false);
    assert.match(result.skipped ?? '', /blocked/);
    assert.equal(client.mutations.length, 0);
  });

  test('una vencida sí se renueva: solo la cancelada se queda fuera', async () => {
    const client = new FakeCoreApiClient({ ...paymentNodes(payment({ subscription: subscription({ status: 'EXPIRED' }) })) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.applied, true);
    assert.equal((client.mutationsNamed('updateSubscription')[0].args.data as Record<string, unknown>).status, 'ACTIVE');
  });

  test('un pago sin paquete falla y no dice que se aplicó', async () => {
    const sinPaquete = payment({ pricePackage: null });
    const client = new FakeCoreApiClient({ ...paymentNodes(sinPaquete) });

    const result = await applyPayment(client.asClient(), { paymentId: 'pay-1', now: NOW });

    assert.equal(result.ok, false);
    assert.equal(result.applied, false);
    assert.equal(client.mutationsNamed('updatePayments').length, 0, 'no se reclama lo que no se puede aplicar');
  });
});
