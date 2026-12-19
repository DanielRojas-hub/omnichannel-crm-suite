import { useEffect, useMemo, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId, useTranslate } from 'twenty-sdk/front-component';

import { FORM_QUOTE_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { Field, Muted, Select, TextInput } from 'src/ui/fields';
import { AmountHint, FormActions, FormFrame, Intro, Refused, Subject, finish, leaveForm, useFormRun } from 'src/ui/form-kit';
import { type CustomerBrief, customerFromRecord, loadCatalog, postRoute } from 'src/ui/forms-api';
import {
  type Catalog,
  DEFAULT_TIER,
  type PackageOption,
  type Problem,
  amountPreview,
  formatMoney,
  outcomeOf,
  packageLabel,
  packagesFor,
  pathOfPackage,
  plansOf,
  quoteBody,
  quoteProblems,
  servicesOf,
} from 'src/ui/forms-logic';
import { sayBlocked, sayRoute } from 'src/ui/route-messages';

// "Quote sent" on a customer: what was quoted, through the funnel-move route.
// A lead moves to Quoted; a customer who already buys stays where they are,
// and the quote is kept either way. It starts from the last package quoted.
// Opened from a conversation ("Quote the customer"), it quotes the
// conversation's person and goes back to the conversation (`leaveForm`).

type Draft = { serviceId: string; planId: string; packageId: string; amount: string };

const QuoteForm = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [customer, setCustomer] = useState<CustomerBrief | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');
  const [draft, setDraft] = useState<Draft>({ serviceId: '', planId: '', packageId: '', amount: '' });
  const { busy, notice, setNotice, run } = useFormRun(t('It was not saved'), draft);

  useEffect(() => {
    let alive = true;

    if (recordId) {
      Promise.all([loadCatalog(), customerFromRecord(recordId)])
        .then(([rows, { customer: row, conversationId: fromConversation }]) => {
          if (!alive) return;
          setCatalog(rows);
          setCustomer(row);
          setConversationId(fromConversation);
          setState(row ? 'ready' : 'missing');

          const path = pathOfPackage(rows, row?.quotedPackageId);

          if (path && row?.quotedPackageId) setDraft({ ...path, packageId: row.quotedPackageId, amount: '' });
        })
        .catch(() => {
          if (alive) setState('failed');
        });
    } else {
      setState('missing');
    }

    return () => {
      alive = false;
    };
  }, [recordId]);

  const tier = customer?.priceTier ?? DEFAULT_TIER;
  const services = useMemo(() => (catalog ? servicesOf(catalog) : []), [catalog]);
  const plans = useMemo(() => (catalog && draft.serviceId ? plansOf(catalog, draft.serviceId) : []), [catalog, draft.serviceId]);
  const packages = useMemo(
    () => (catalog && draft.serviceId ? packagesFor(catalog, { planId: draft.planId || null, serviceId: draft.serviceId }, tier) : []),
    [catalog, draft.serviceId, draft.planId, tier],
  );
  const chosen = packages.find((pkg) => pkg.id === draft.packageId) ?? null;

  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  const problemText: Partial<Record<Problem, string>> = {
    package: t('Pick the package.'),
    amount: t('The amount is not a number.'),
  };

  const pickService = (serviceId: string) => {
    const only = catalog && serviceId ? plansOf(catalog, serviceId) : [];

    set({ serviceId, planId: only.length === 1 ? only[0].id : '', packageId: '', amount: '' });
  };

  const packageText = (pkg: PackageOption) =>
    draft.planId ? packageLabel(pkg) : `${plans.find((plan) => plan.id === pkg.servicePlanId)?.name ?? ''} · ${packageLabel(pkg)}`;

  const submit = () =>
    run(async () => {
      if (!customer) return;

      const problems = quoteProblems(draft);

      if (problems.length > 0) {
        setNotice({ tone: 'error', title: t('Check this first'), detail: problems.map((problem) => problemText[problem] ?? problem).join(' ') });

        return;
      }

      const outcome = outcomeOf(await postRoute('funnel-move', quoteBody(customer.id, draft)));

      if (outcome.kind === 'failed') {
        setNotice({ tone: 'error', title: t('It was not saved'), detail: sayRoute(t, outcome.message, outcome.error) ?? t('Try again, or tell the owner.') });

        return;
      }
      if (outcome.skipped) {
        setNotice({ tone: 'info', title: t('Nothing changed'), detail: sayRoute(t, outcome.skippedMessage, outcome.skipped) ?? outcome.skipped });

        return;
      }

      await finish(
        outcome.body.moved === true ? t('Quote saved: the customer is now in Quoted.') : t('Quote saved.'),
        'success',
        () => leaveForm(conversationId),
      );
    });

  if (state === 'loading') return <Muted>{t('Loading…')}</Muted>;
  if (state === 'failed') return <Muted>{t('The form could not load. Close it and try again.')}</Muted>;
  if (!customer || !catalog) return <Muted>{t('Open it on one customer.')}</Muted>;

  // #224: a quote is selling, and nothing is sold to a blocked customer. The route refuses it as well.
  if (customer.stage === 'BLOCKED') {
    return (
      <>
        <Subject>{customer.name}</Subject>
        <Refused title={t('Blocked customer')} detail={sayBlocked(t, customer.name)} />
      </>
    );
  }

  return (
    <>
      <Subject>{customer.name}</Subject>
      {/* A quote moves only a prospect: a customer who buys keeps their stage (#237). */}
      <Intro>
        {customer.stage === 'ACTIVE' || customer.stage === 'RENEWAL' || customer.stage === 'INACTIVE'
          ? t('What you quoted: the package and amount stay on the customer, who keeps their stage.')
          : t('What you quoted. A lead moves to Quoted; the package and amount stay on the customer.')}
      </Intro>

      <Field label={t('Service')}>
        <Select value={draft.serviceId} disabled={busy} onChange={(event) => pickService(event.target.value)}>
          <option value="">{t('— pick a service —')}</option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.platform?.name ? `${service.platform.name} · ${service.name ?? ''}` : (service.name ?? '')}
            </option>
          ))}
        </Select>
      </Field>

      {plans.length > 0 && (
        <Field label={t('Plan')}>
          <Select value={draft.planId} disabled={busy} onChange={(event) => set({ planId: event.target.value, packageId: '', amount: '' })}>
            <option value="">{t('— any plan —')}</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name ?? ''}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {draft.serviceId !== '' && (
        <Field label={t('Package')}>
          <Select value={draft.packageId} disabled={busy} onChange={(event) => set({ packageId: event.target.value, amount: '' })}>
            <option value="">{t('— pick a package —')}</option>
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {packageText(pkg)}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field label={t('Amount')}>
        <TextInput
          inputMode="decimal"
          value={draft.amount}
          placeholder={formatMoney(chosen?.price)}
          disabled={busy}
          onChange={(event) => set({ amount: event.target.value })}
        />
        <AmountHint
          preview={amountPreview(draft.amount, chosen?.price)}
          labels={{
            empty: t('Empty: the package price.'),
            unreadable: t('This cannot be read as an amount: write it like 1.000,50.'),
            reads: (amount) => t('Will be quoted: {amount}', { amount }),
            far: (price) => t('Far from the package price ({price}): check it before saving.', { price }),
          }}
        />
      </Field>

      <FormActions
        submit={busy ? t('Working…') : t('Save quote')}
        cancel={t('Cancel')}
        busy={busy}
        notice={notice}
        onSubmit={submit}
        onCancel={() => void leaveForm(conversationId)}
      />
    </>
  );
};

const QuotePanel = () => (
  <FormFrame>
    <QuoteForm />
  </FormFrame>
);

export default defineFrontComponent({
  universalIdentifier: FORM_QUOTE_FRONT_COMPONENT,
  name: 'Quote sent form',
  description: 'Quote sent on a customer: the package and amount quoted; a lead moves to Quoted.',
  isHeadless: false,
  component: QuotePanel,
});
