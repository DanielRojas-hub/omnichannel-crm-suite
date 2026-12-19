import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { SidePanelPages, enqueueSnackbar, openSidePanelPage, useRecordId, useTranslate } from 'twenty-sdk/front-component';

import { FORM_ONBOARD_FRONT_COMPONENT, FORM_REGISTER_PAYMENT_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { PAYMENT_METHODS } from 'src/logic-functions/handlers/methods';
import { Field, Hint, HintWarning, Muted, Select, TextInput } from 'src/ui/fields';
import { AmountHint, FormActions, FormFrame, Intro, Refused, Subject, TextArea, TextLink, finish, leaveForm, useFormRun } from 'src/ui/form-kit';
import {
  type OpenSubscription,
  type SubscriptionBrief,
  conversationOf,
  formComponentId,
  loadCatalog,
  loadPayableSubscriptions,
  loadSubscription,
  postRoute,
} from 'src/ui/forms-api';
import {
  type Catalog,
  DEFAULT_TIER,
  type PaymentDraft,
  type Problem,
  amountPreview,
  dayOf,
  formatMoney,
  otherTier,
  outcomeOf,
  packageLabel,
  packagesFor,
  paymentBody,
  paymentProblems,
} from 'src/ui/forms-logic';
import { sayBlocked, sayCancelled, sayRoute, sayWarnings } from 'src/ui/route-messages';

// "Register payment" on a subscription: a renewal or any other payment,
// through the register-payment route. The package starts on the one of the
// last payment — a renewal is usually the same — and "Payment received"
// extends the subscription as it does with any payment.
//
// Also «New payment» on a Chat conversation (2026-10-21): only the subscriptions
// of its person that take a payment, the only one already picked, and back to
// the conversation when done (`leaveForm`), as New service does. With none, an
// underlined «Create a new service» opens the New service form on the same
// conversation.

const EMPTY_DRAFT: PaymentDraft = { packageId: '', amount: '', method: '', reference: '', paidOn: '', notes: '' };

/** A fresh draft for the subscription, on the package of its last payment while it is still offered. */
const draftFor = (catalog: Catalog, row: SubscriptionBrief): PaymentDraft => {
  const offered = packagesFor(catalog, { planId: row.servicePlanId, serviceId: row.serviceId }, row.customer?.priceTier ?? DEFAULT_TIER);

  return { ...EMPTY_DRAFT, packageId: offered.some((pkg) => pkg.id === row.lastPackageId) ? (row.lastPackageId ?? '') : '' };
};

const RegisterPaymentForm = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionBrief | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'nothing-to-pay' | 'failed'>('loading');
  const [conversationId, setConversationId] = useState<string | null>(null);
  // Opened on a conversation: the person's subscriptions to pick from.
  const [choices, setChoices] = useState<OpenSubscription[]>([]);
  const [draft, setDraft] = useState<PaymentDraft>(EMPTY_DRAFT);
  const { busy, notice, setNotice, run } = useFormRun(t('It was not saved'), draft);

  useEffect(() => {
    let alive = true;

    const show = (rows: Catalog, row: SubscriptionBrief | null) => {
      setSubscription(row);
      if (row) setDraft(draftFor(rows, row));
      setState(row ? 'ready' : 'missing');
    };

    const load = async (id: string) => {
      const [rows, row] = await Promise.all([loadCatalog(), loadSubscription(id)]);

      if (!alive) return;
      setCatalog(rows);
      if (row) return show(rows, row);

      const conversation = await conversationOf(id);

      if (!alive) return;
      if (!conversation?.personId) return setState('missing');
      setConversationId(id);

      const payable = await loadPayableSubscriptions(conversation.personId);

      if (!alive) return;
      setChoices(payable);
      if (payable.length === 0) return setState('nothing-to-pay');
      if (payable.length > 1) return setState('ready');

      const only = await loadSubscription(payable[0].id);

      if (alive) show(rows, only);
    };

    if (recordId) {
      load(recordId).catch(() => {
        if (alive) setState('failed');
      });
    } else {
      setState('missing');
    }

    return () => {
      alive = false;
    };
  }, [recordId]);

  const choose = (id: string) => {
    setSubscription(null);
    setDraft(EMPTY_DRAFT);
    if (!id || !catalog) return;

    loadSubscription(id)
      .then((row) => {
        setSubscription(row);
        if (row) setDraft(draftFor(catalog, row));
      })
      .catch(() => setState('failed'));
  };

  // The New service form, on the same conversation: it finds the person there and comes back to it.
  const newService = async () => {
    const frontComponentId = await formComponentId(FORM_ONBOARD_FRONT_COMPONENT).catch(() => null);

    if (!frontComponentId || !conversationId) {
      enqueueSnackbar({ message: t('This form is not available: apply the app again.'), variant: 'error' });

      return;
    }

    await openSidePanelPage({
      page: SidePanelPages.ViewFrontComponent,
      frontComponentId,
      pageTitle: t('New service for the customer'),
      recordId: conversationId,
      objectNameSingular: 'chatConversation',
      resetNavigationStack: true,
    });
  };

  const set = (patch: Partial<PaymentDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const methodNames: Record<string, string> = {
    PAYPAL: 'PayPal',
    ZELLE: 'Zelle',
    CARD: t('Card'),
    CASH: t('Cash'),
    TRANSFER: t('Bank transfer'),
    OTHER: t('Other'),
  };
  const problemText: Partial<Record<Problem, string>> = {
    package: t('Pick the package.'),
    method: t('Pick how they paid.'),
    amount: t('The amount is not a number.'),
    date: t('The date is not valid, or it is ahead of today.'),
  };

  const submit = () =>
    run(async () => {
      if (!subscription) return;

      const problems = paymentProblems(draft);

      if (problems.length > 0) {
        setNotice({ tone: 'error', title: t('Check this first'), detail: problems.map((problem) => problemText[problem] ?? problem).join(' ') });

        return;
      }

      const outcome = outcomeOf(await postRoute('register-payment', paymentBody(subscription.id, draft)));

      if (outcome.kind === 'failed') {
        setNotice({ tone: 'error', title: t('It was not saved'), detail: sayRoute(t, outcome.message, outcome.error) ?? t('Try again, or tell the owner.') });

        return;
      }

      const warning = sayWarnings(t, outcome.warnings, outcome.warning);

      await finish(
        warning ?? t('Payment registered: the subscription is extended in a few seconds.'),
        warning ? 'warning' : 'success',
        conversationId ? () => leaveForm(conversationId) : undefined,
      );
    });

  if (state === 'loading') return <Muted>{t('Loading…')}</Muted>;
  if (state === 'failed') return <Muted>{t('The form could not load. Close it and try again.')}</Muted>;
  if (state === 'nothing-to-pay') {
    return (
      <>
        <Muted>{t('They have no subscription to pay yet.')}</Muted>
        <TextLink type="button" onClick={() => void newService()}>
          {t('Create a new service')}
        </TextLink>
      </>
    );
  }

  const statusNames: Record<string, string> = { PENDING: t('Pending'), ACTIVE: t('Active'), EXPIRED: t('Expired') };
  // On a conversation with several to pay, which one is the first question.
  const heading =
    choices.length > 1 ? (
      <Field label={t('Subscription')}>
        <Select value={subscription?.id ?? ''} disabled={busy} onChange={(event) => choose(event.target.value)}>
          <option value="">{t('— pick a subscription —')}</option>
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.status ? `${choice.name} · ${statusNames[choice.status] ?? choice.status}` : choice.name}
            </option>
          ))}
        </Select>
      </Field>
    ) : (
      <Subject>{subscription?.name}</Subject>
    );

  if (!catalog || (!subscription && choices.length < 2)) return <Muted>{t('Open it on one subscription.')}</Muted>;
  if (!subscription) return heading;

  // #224: nothing is charged to a blocked customer, and a payment does not
  // bring a cancelled subscription back. The route refuses both as well.
  const blockedCustomer = subscription.customer?.stage === 'BLOCKED' ? subscription.customer : null;

  if (blockedCustomer || subscription.status === 'CANCELLED') {
    return (
      <>
        {heading}
        {blockedCustomer ? (
          <Refused title={t('Blocked customer')} detail={sayBlocked(t, blockedCustomer.name)} />
        ) : (
          <Refused title={t('Cancelled subscription')} detail={sayCancelled(t)} />
        )}
      </>
    );
  }

  const tier = subscription.customer?.priceTier ?? DEFAULT_TIER;
  const packages = packagesFor(catalog, { planId: subscription.servicePlanId, serviceId: subscription.serviceId }, tier);
  const chosen = packages.find((pkg) => pkg.id === draft.packageId) ?? null;
  const foreignTier = otherTier(chosen, subscription.customer?.priceTier);
  const tierName = (value: string) => (value === 'DISCOUNT' ? t('Discount') : value === 'STANDARD' ? t('Standard') : value);
  const planName = (id: string | null) => catalog.plans.find((plan) => plan.id === id)?.name ?? '';

  return (
    <>
      {heading}
      <Intro>{t('A renewal or any other payment. The subscription is extended a few seconds after you save.')}</Intro>

      <Field label={t('Package')}>
        <Select value={draft.packageId} disabled={busy} onChange={(event) => set({ packageId: event.target.value, amount: '' })}>
          <option value="">{t('— pick a package —')}</option>
          {packages.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>
              {subscription.servicePlanId ? packageLabel(pkg) : `${planName(pkg.servicePlanId)} · ${packageLabel(pkg)}`}
            </option>
          ))}
        </Select>
        {packages.length === 0 ? <Hint>{t('No active package for this service. Check the service and plan of the subscription.')}</Hint> : null}
        {foreignTier && subscription.customer?.priceTier ? (
          <HintWarning>
            {t('This package is on the {packageTier} list, and they are on the {customerTier} list.', {
              packageTier: tierName(foreignTier),
              customerTier: tierName(subscription.customer.priceTier),
            })}
          </HintWarning>
        ) : null}
      </Field>

      <Field label={t('Amount')}>
        <TextInput
          inputMode="decimal"
          value={draft.amount}
          placeholder={formatMoney(chosen?.price)}
          aria-invalid={amountPreview(draft.amount, chosen?.price).kind === 'unreadable' ? 'true' : undefined}
          disabled={busy}
          onChange={(event) => set({ amount: event.target.value })}
        />
        <AmountHint
          preview={amountPreview(draft.amount, chosen?.price)}
          labels={{
            empty: t('Empty: the package price.'),
            unreadable: t('This cannot be read as an amount: write it like 1.000,50.'),
            reads: (amount) => t('Will be registered: {amount}', { amount }),
            far: (price) => t('Far from the package price ({price}): check it before saving.', { price }),
          }}
        />
      </Field>

      <Field label={t('Payment method')}>
        <Select value={draft.method} disabled={busy} onChange={(event) => set({ method: event.target.value })}>
          <option value="">{t('— how did they pay? —')}</option>
          {PAYMENT_METHODS.map((method) => (
            <option key={method} value={method}>
              {methodNames[method] ?? method}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={t('Payment reference')}>
        <TextInput value={draft.reference} placeholder={t('Transaction id')} disabled={busy} onChange={(event) => set({ reference: event.target.value })} />
      </Field>

      <Field label={t('Paid on')}>
        <TextInput type="date" value={draft.paidOn} max={dayOf(new Date())} disabled={busy} onChange={(event) => set({ paidOn: event.target.value })} />
        <Hint>{t('Empty: today.')}</Hint>
      </Field>

      <Field label={t('Notes')}>
        <TextArea value={draft.notes} disabled={busy} onChange={(event) => set({ notes: event.target.value })} />
      </Field>

      <FormActions
        submit={busy ? t('Working…') : t('Register payment')}
        cancel={t('Cancel')}
        busy={busy}
        notice={notice}
        onSubmit={submit}
        onCancel={() => void leaveForm(conversationId)}
      />
    </>
  );
};

const RegisterPaymentPanel = () => (
  <FormFrame>
    <RegisterPaymentForm />
  </FormFrame>
);

export default defineFrontComponent({
  universalIdentifier: FORM_REGISTER_PAYMENT_FRONT_COMPONENT,
  name: 'Register payment form',
  description: 'Register payment on a subscription: a renewal or any other payment.',
  isHeadless: false,
  component: RegisterPaymentPanel,
});
