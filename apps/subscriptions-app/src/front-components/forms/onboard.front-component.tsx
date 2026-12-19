import { useEffect, useMemo, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { SidePanelPages, enqueueSnackbar, msg, openSidePanelPage, useRecordId, useTranslate } from 'twenty-sdk/front-component';

import { FORM_ONBOARD_FRONT_COMPONENT, FORM_REGISTER_PAYMENT_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { PAYMENT_METHODS } from 'src/logic-functions/handlers/methods';
import { asStage } from 'src/logic-functions/handlers/stages';
import { Field, Hint, HintWarning, Muted, Select, TextInput } from 'src/ui/fields';
import { AmountHint, FormActions, FormFrame, Intro, Refused, SmallButton, finish, leaveForm, useFormRun } from 'src/ui/form-kit';
import {
  type OpenSubscription,
  type PersonBrief,
  SEARCH_LIMIT,
  customerFromRecord,
  formComponentId,
  loadCatalog,
  loadOpenSubscriptions,
  postRoute,
} from 'src/ui/forms-api';
import {
  type Catalog,
  DEFAULT_TIER,
  type OnboardDraft,
  type PackageOption,
  type Problem,
  amountPreview,
  draftFromQuote,
  formatMoney,
  onboardBody,
  onboardProblems,
  openSubscriptionFor,
  otherTier,
  outcomeOf,
  packageLabel,
  packagesFor,
  plansOf,
  servicesOf,
} from 'src/ui/forms-logic';
import { usePeopleSearch } from 'src/ui/people-search';
import { sayBlocked, sayRoute, sayWarnings } from 'src/ui/route-messages';
import { STAGE_LABELS } from 'src/ui/stage-labels';
import { styled } from 'src/ui/styled';
import { T } from 'src/ui/tokens';

// What the routes say, worded in src/ui/route-messages.ts. The SDK's extractor
// reads only the files that define components, not what they import, so they
// are named here too, to reach the catalog; route-messages.test.ts keeps both
// lists equal. This form is where most of them show.
export const ROUTE_WORDS_FOR_THE_CATALOG = [
  msg('Something the form had to send is missing.'),
  msg('The amount cannot be read; it is written like 1.000,50.'),
  msg('{thing} no longer exists; it may have been deleted.'),
  msg('The service «{service}» belongs to another platform.'),
  msg('The service «{service}» has no platform; the owner sets it in the catalog.'),
  msg('The package «{package}» is not one of the chosen plan.'),
  msg('The plan «{plan}» is not one of the service «{service}».'),
  msg('The package «{package}» is of another service than the subscription.'),
  msg('The subscription could not be created.'),
  msg('The payment could not be created.'),
  msg('Only a lead can be marked as lost; this customer is in «{stage}».'),
  msg('There already was a pending subscription to {service} for {customer}; that one was used.'),
  msg('There already is an active subscription to {service} for {customer}; a second one was created.'),
  msg('The package is on the {packageTier} list, but {customer} is on the {customerTier} list.'),
  msg('Only an administrator (with the Applications permission) can do this.'),
  msg('No sale, quote or payment is registered for {customer}: they are in the «Blocked» stage.'),
  msg('The subscription is cancelled: a payment does not bring it back. To sell to them again, it takes a new subscription.'),
  msg('The service'),
  msg('The package'),
  msg('The plan'),
  msg('The customer'),
  msg('The subscription'),
  msg('The platform'),
  msg('Standard'),
  msg('Discount'),
  msg('no stage'),
  msg('the customer'),
  msg('this service'),
];

// "New customer" (⌘K, anywhere) and "New subscription" (a person's button):
// the subscription and, when a package is picked, its first payment, through
// the onboard-customer route — the action the workflow form used to call,
// minus the Workflows permission that running a workflow takes. Opened on a
// record that leads to a person, the form starts with that person; otherwise
// the agent searches. A person who was quoted starts from the quote: its
// service, plan, package and amount. On success it opens the new subscription.
//
// Before saving it says what the route would say after (#225): a subscription
// to the service they already have — pending, it is reused; active, it is a
// second account, created on a second click, with a way to register the
// payment on the one they have — and a package of another price list.
// «Change» starts over from the new person's quote: it used to carry the last
// one's package, amount, reference and credentials into the next sale. The
// cursor cannot be put in the search box for them: `focus()` throws in the
// sandbox (ADR-0001).

const Chosen = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${T.space(2)};
  padding: ${T.space(1, 2)};
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusSm};
  background-color: ${T.background.secondary};
`;

const Hits = styled.div`
  display: flex;
  flex-direction: column;
  margin-top: ${T.space(1)};
  border: 1px solid ${T.border.light};
  border-radius: ${T.border.radiusSm};
  overflow: hidden;
`;

const Hit = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  padding: ${T.space(1, 2)};
  border: none;
  background-color: ${T.background.secondary};
  color: ${T.font.primary};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background-color: ${T.background.tertiary};
  }

  & + & {
    border-top: 1px solid ${T.border.light};
  }
`;

type Draft = Omit<OnboardDraft, 'personId'>;

const EMPTY: Draft = { serviceId: '', planId: '', packageId: '', amount: '', method: '', reference: '', accessUser: '', accessPassword: '' };

const OnboardForm = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [person, setPerson] = useState<PersonBrief | null>(null);
  // Opened from a conversation («New service», pinned there): it goes back
  // there when it is done or cancelled (`leaveForm`), instead of opening the
  // new subscription.
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  // The shared people search (#241): a moment after the last key, the latest answer only, and a failure said as such.
  const search = usePeopleSearch(term, person === null);
  const [allHits, setAllHits] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [open, setOpen] = useState<OpenSubscription[]>([]);
  // An active subscription to the service is a second account: the first press asks.
  const [confirming, setConfirming] = useState(false);
  const { busy, notice, setNotice, run } = useFormRun(t('It was not saved'), draft, person);

  useEffect(() => setConfirming(false), [draft, person]);

  // What they already hold, to say it before saving.
  useEffect(() => {
    let alive = true;

    setOpen([]);
    if (person) {
      loadOpenSubscriptions(person.id)
        .then((rows) => {
          if (alive) setOpen(rows);
        })
        .catch(() => {
          if (alive) setOpen([]);
        });
    }

    return () => {
      alive = false;
    };
  }, [person]);

  useEffect(() => {
    let alive = true;

    Promise.all([loadCatalog(), recordId ? customerFromRecord(recordId).catch(() => null) : null])
      .then(([rows, fromRecord]) => {
        if (!alive) return;
        setCatalog(rows);
        setPerson(fromRecord?.customer ?? null);
        setConversationId(fromRecord?.conversationId ?? null);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });

    return () => {
      alive = false;
    };
  }, [recordId]);

  // A quoted customer starts from their quote, as long as nothing was picked yet.
  useEffect(() => {
    if (!catalog || !person) return;

    const fromQuote = draftFromQuote(catalog, person);

    if (fromQuote) setDraft((current) => (current.serviceId === '' ? { ...current, ...fromQuote } : current));
  }, [catalog, person]);

  const tier = person?.priceTier ?? DEFAULT_TIER;
  const services = useMemo(() => (catalog ? servicesOf(catalog) : []), [catalog]);
  const plans = useMemo(() => (catalog && draft.serviceId ? plansOf(catalog, draft.serviceId) : []), [catalog, draft.serviceId]);
  const packages = useMemo(
    () => (catalog && draft.serviceId ? packagesFor(catalog, { planId: draft.planId || null, serviceId: draft.serviceId }, tier) : []),
    [catalog, draft.serviceId, draft.planId, tier],
  );
  const chosen = packages.find((pkg) => pkg.id === draft.packageId) ?? null;
  const holding = openSubscriptionFor(open, draft.serviceId);
  const foreignTier = otherTier(chosen, person?.priceTier);

  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  const stageName = (stage: string | null) => {
    const known = asStage(stage);

    return known ? t(STAGE_LABELS[known]) : '';
  };
  const tierName = (value: string) => (value === 'DISCOUNT' ? t('Discount') : value === 'STANDARD' ? t('Standard') : value);
  const methodNames: Record<string, string> = {
    PAYPAL: 'PayPal',
    ZELLE: 'Zelle',
    CARD: t('Card'),
    CASH: t('Cash'),
    TRANSFER: t('Bank transfer'),
    OTHER: t('Other'),
  };
  const problemText: Partial<Record<Problem, string>> = {
    person: t('Pick the person.'),
    service: t('Pick the service.'),
    method: t('Pick how they paid.'),
    amount: t('The amount is not a number.'),
  };

  // Another service empties the plan and the package; a service with a single plan picks it.
  const pickService = (serviceId: string) => {
    const only = catalog && serviceId ? plansOf(catalog, serviceId) : [];

    set({ serviceId, planId: only.length === 1 ? only[0].id : '', packageId: '', amount: '' });
  };

  // A renewal done as a new sale was a second subscription: this pays the one they have.
  const payOn = async (subscriptionId: string) => {
    const frontComponentId = await formComponentId(FORM_REGISTER_PAYMENT_FRONT_COMPONENT).catch(() => null);

    if (!frontComponentId) {
      enqueueSnackbar({ message: t('This form is not available: apply the app again.'), variant: 'error' });

      return;
    }

    await openSidePanelPage({
      page: SidePanelPages.ViewFrontComponent,
      frontComponentId,
      pageTitle: t('Register payment'),
      recordId: subscriptionId,
      objectNameSingular: 'subscription',
      resetNavigationStack: true,
    });
  };

  // Across plans two "1 month" read alike: the plan tells them apart.
  const packageText = (pkg: PackageOption) =>
    draft.planId ? packageLabel(pkg) : `${plans.find((plan) => plan.id === pkg.servicePlanId)?.name ?? ''} · ${packageLabel(pkg)}`;

  const submit = () =>
    run(async () => {
      const full: OnboardDraft = { ...draft, personId: person?.id ?? null };
      const problems = onboardProblems(full);

      if (problems.length > 0) {
        setNotice({ tone: 'error', title: t('Check this first'), detail: problems.map((problem) => problemText[problem] ?? problem).join(' ') });

        return;
      }

      if (holding?.status === 'ACTIVE' && !confirming) {
        setConfirming(true);
        setNotice({
          tone: 'warning',
          title: t('Sure?'),
          detail: t('It will be a second subscription to this service. Press again to create it, or register the payment on the one they have.'),
        });

        return;
      }

      const outcome = outcomeOf(await postRoute('onboard-customer', onboardBody(full)));

      if (outcome.kind === 'failed') {
        setNotice({ tone: 'error', title: t('It was not saved'), detail: sayRoute(t, outcome.message, outcome.error) ?? t('Try again, or tell the owner.') });

        return;
      }

      const { subscriptionId, paymentId, reused } = outcome.body;
      const warning = sayWarnings(t, outcome.warnings, outcome.warning);
      const message =
        warning ??
        (reused === true
          ? t('They already had this subscription pending: it was reused, not duplicated.')
          : paymentId
            ? t('Subscription and payment saved: it turns active in a few seconds.')
            : t('Subscription saved: it stays pending until its first payment.'));

      await finish(
        message,
        warning ? 'warning' : 'success',
        conversationId
          ? () => leaveForm(conversationId)
          : typeof subscriptionId === 'string'
            ? () =>
                openSidePanelPage({
                  page: SidePanelPages.ViewRecord,
                  recordId: subscriptionId,
                  objectNameSingular: 'subscription',
                  resetNavigationStack: true,
                })
            : undefined,
      );
    });

  if (failed) return <Muted>{t('The form could not load. Close it and try again.')}</Muted>;
  if (catalog === null) return <Muted>{t('Loading…')}</Muted>;

  const intro = (
    <Intro>{t('The subscription, and its first payment when you pick a package. Without a package it waits, pending, for the payment.')}</Intro>
  );
  const personField = (
    <Field label={t('Person')}>
      {person ? (
        <Chosen>
          <span>
            {person.name || t('No name')}
            {person.contact ? <Muted> · {person.contact}</Muted> : null}
          </span>
          <SmallButton
            title={t('Change')}
            disabled={busy}
            onClick={() => {
              // Everything was for this person: the next one starts from their own quote.
              setPerson(null);
              setTerm('');
              setDraft(EMPTY);
            }}
          />
        </Chosen>
      ) : (
        <>
          <TextInput
            value={term}
            placeholder={t('Search by name, email or phone')}
            disabled={busy}
            onChange={(event) => {
              setTerm(event.target.value);
              setAllHits(false);
            }}
          />
          {search.hits.length > 0 && (
            <Hits>
              {search.hits.slice(0, allHits ? SEARCH_LIMIT : 5).map((hit) => (
                <Hit key={hit.id} type="button" onClick={() => setPerson(hit)}>
                  <span>{hit.name || t('No name')}</span>
                  {/* What tells two of the same name apart (#241). */}
                  <Muted>{[stageName(hit.stage), hit.platform, hit.contact].filter(Boolean).join(' · ')}</Muted>
                </Hit>
              ))}
            </Hits>
          )}
          {!allHits && search.hits.length > 5 ? (
            <SmallButton title={t('See {count} more', { count: search.hits.length - 5 })} onClick={() => setAllHits(true)} />
          ) : null}
          {allHits && search.more ? <Hint>{t('There are more: add a word to narrow it down.')}</Hint> : null}
          {search.status === 'failed' ? <HintWarning>{t('The search did not work. Try again in a moment.')}</HintWarning> : null}
          {search.status === 'done' && search.hits.length === 0 ? <Hint>{t('Nobody found.')}</Hint> : null}
          <Hint>{t('Not there? Create the person in People first.')}</Hint>
        </>
      )}
    </Field>
  );

  // #224: nothing is sold to a blocked customer; the route refuses it as well.
  // «Change» is still there, to pick someone else.
  if (person?.stage === 'BLOCKED') {
    return (
      <>
        {intro}
        {personField}
        <Refused title={t('Blocked customer')} detail={sayBlocked(t, person.name)} />
      </>
    );
  }

  return (
    <>
      {intro}
      {personField}

      <Field label={t('Service')}>
        <Select value={draft.serviceId} disabled={busy} onChange={(event) => pickService(event.target.value)}>
          <option value="">{t('— pick a service —')}</option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.platform?.name ? `${service.platform.name} · ${service.name ?? ''}` : (service.name ?? '')}
            </option>
          ))}
        </Select>
        {holding?.status === 'ACTIVE' ? (
          <>
            <HintWarning>{t('They already have an active subscription to this service. If this is a renewal, register the payment on it.')}</HintWarning>
            <SmallButton title={t('Register the payment on it')} disabled={busy} onClick={() => void payOn(holding.id)} />
          </>
        ) : null}
        {holding?.status === 'PENDING' ? <Hint>{t('They already have this subscription pending: it will be used, not duplicated.')}</Hint> : null}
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
            <option value="">{t('— none yet: no payment —')}</option>
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {packageText(pkg)}
              </option>
            ))}
          </Select>
          {foreignTier && person?.priceTier ? (
            <HintWarning>
              {t('This package is on the {packageTier} list, and they are on the {customerTier} list.', {
                packageTier: tierName(foreignTier),
                customerTier: tierName(person.priceTier),
              })}
            </HintWarning>
          ) : person?.priceTier ? (
            <Hint>{t('Their price list goes first: {tier}.', { tier: tierName(person.priceTier) })}</Hint>
          ) : null}
        </Field>
      )}

      {chosen && (
        <>
          <Field label={t('Amount')}>
            <TextInput
              inputMode="decimal"
              value={draft.amount}
              placeholder={formatMoney(chosen.price)}
              aria-invalid={amountPreview(draft.amount, chosen.price).kind === 'unreadable' ? 'true' : undefined}
              disabled={busy}
              onChange={(event) => set({ amount: event.target.value })}
            />
            <AmountHint
              preview={amountPreview(draft.amount, chosen.price)}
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
        </>
      )}

      <Field label={t('Access user (optional)')}>
        <TextInput value={draft.accessUser} autoComplete="off" disabled={busy} onChange={(event) => set({ accessUser: event.target.value })} />
      </Field>
      <Field label={t('Access password (optional)')}>
        <TextInput value={draft.accessPassword} autoComplete="off" disabled={busy} onChange={(event) => set({ accessPassword: event.target.value })} />
      </Field>

      <FormActions
        submit={busy ? t('Working…') : confirming ? t('Yes, create a second one') : t('Create subscription')}
        cancel={t('Cancel')}
        busy={busy}
        notice={notice}
        danger={confirming}
        onSubmit={submit}
        onCancel={() => void leaveForm(conversationId)}
      />
    </>
  );
};

const OnboardPanel = () => (
  <FormFrame>
    <OnboardForm />
  </FormFrame>
);

export default defineFrontComponent({
  universalIdentifier: FORM_ONBOARD_FRONT_COMPONENT,
  name: 'New subscription form',
  description: 'New customer and New subscription: the subscription and, with a package, its first payment.',
  isHeadless: false,
  component: OnboardPanel,
});
