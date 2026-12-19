import { useCallback, useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { enqueueSnackbar, useRecordId, useTranslate } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components';

import { FORM_PAY_TEAM_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { PAYMENT_METHODS } from 'src/logic-functions/handlers/methods';
import { Block, BlockLabel, Field, HintWarning, Muted, Select, TextInput } from 'src/ui/fields';
import { FormActions, FormFrame, Intro, Subject, TextArea, useFormRun } from 'src/ui/form-kit';
import { formatMoney, formatTotals } from 'src/ui/forms-logic';
import { type PayPlan, type PayRefusal, type PayTeamCommissionsResult, pay, previewPay } from 'src/ui/pay-team-api';
import { styled } from 'src/ui/styled';
import { T } from 'src/ui/tokens';

// «Pay the team» (#227), on a team's page: the owner's money job. It used to be
// a manual workflow — Twenty's generic form, no total, no split, and the run's
// diagram at the end. Now: what is pending per currency, how it splits among the
// active employees, which commissions come from a payment that is no longer
// confirmed, a second press to pay, and what was paid to whom. The why, in
// handlers/pay-plan.ts.

const Row = styled.div`
  display: flex;
  justify-content: space-between;
  gap: ${T.space(2)};
  padding: ${T.space(1)} 0;
  border-bottom: 1px solid ${T.border.light};
`;

const Value = styled.span`
  color: ${T.font.primary};
  text-align: right;
`;

const Gap = styled.div`
  margin-bottom: ${T.space(3)};
`;

const Line = ({ label, value }: { label: string; value: string }) => (
  <Row>
    <Muted>{label}</Muted>
    <Value>{value}</Value>
  </Row>
);

type Details = { method: string; reference: string; notes: string };

const PayTeamForm = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [state, setState] = useState<'loading' | 'ready' | 'refused' | 'failed'>('loading');
  const [plan, setPlan] = useState<PayPlan | null>(null);
  const [details, setDetails] = useState<Details>({ method: '', reference: '', notes: '' });
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<PayTeamCommissionsResult | null>(null);
  const { busy, notice, setNotice, run } = useFormRun(t('It was not paid'), details);

  const methodNames: Record<string, string> = {
    PAYPAL: 'PayPal',
    ZELLE: 'Zelle',
    CARD: t('Card'),
    CASH: t('Cash'),
    TRANSFER: t('Bank transfer'),
    OTHER: t('Other'),
  };

  const refusal = (answer: PayRefusal): string => {
    if (answer.code === 'NOT_ALLOWED') return t('Only the owner or an admin can pay the team.');
    if (answer.code === 'NOTHING_PENDING') return t('Nothing is pending for this team.');
    if (answer.code === 'NO_ACTIVE_EMPLOYEES') return t('The team has no active employees to split the pool among.');
    if (answer.code === 'PLAN_CHANGED') return t('What is pending changed since you looked: check the new figures and press again.');
    if (answer.code === 'NOT_FOUND') return t('This team no longer exists.');

    return answer.error ?? t('Try again, or tell the admin.');
  };

  const load = useCallback(async () => {
    if (!recordId) {
      setState('failed');

      return;
    }

    const answer = await previewPay(recordId).catch(() => null);

    if (!answer) {
      setState('failed');
    } else if (answer.ok) {
      setPlan(answer.plan);
      setState('ready');
    } else {
      setNotice({ tone: 'error', title: t('It cannot be done'), detail: refusal(answer) });
      setState('refused');
    }
    // `refusal` and `t` only word the answer.
  }, [recordId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Anything the owner changes asks for the second press again.
  useEffect(() => setConfirming(false), [details]);

  const set = (patch: Partial<Details>) => setDetails((current) => ({ ...current, ...patch }));

  const submit = () =>
    run(async () => {
      if (!plan) return;

      const totals = plan.pools.map((pool) => pool.total);

      if (!confirming) {
        setConfirming(true);
        setNotice({
          tone: 'warning',
          title: t('Sure?'),
          // Singular and plural apart: «1 personas» read wrong (the review of 2026-10-22).
          detail: t('{totals} is paid to {people}, and {commissions}.', {
            totals: formatTotals(totals),
            people: plan.employees.length === 1 ? t('1 person') : t('{count} people', { count: plan.employees.length }),
            commissions:
              plan.commissionIds.length === 1
                ? t('1 commission is marked as paid')
                : t('{count} commissions are marked as paid', { count: plan.commissionIds.length }),
          }),
        });

        return;
      }

      setConfirming(false);

      const answer = await pay(plan, details);

      if (answer.ok === false) {
        const refused = answer as PayRefusal;

        if (refused.plan) setPlan(refused.plan);
        setNotice({ tone: 'error', title: t('It was not paid'), detail: refusal(refused) });

        return;
      }

      const paid = answer as PayTeamCommissionsResult;

      setDone(paid);
      await enqueueSnackbar({ message: t('Paid: {totals}', { totals: formatTotals(paid.totals) }), variant: 'success' });
    });

  if (state === 'loading') return <Muted>{t('Loading…')}</Muted>;
  if (state === 'failed') return <Muted>{t('The form could not load. Close it and try again.')}</Muted>;
  if (state === 'refused' || !plan) {
    return notice ? <Callout variant={notice.tone} title={notice.title} description={notice.detail} /> : null;
  }

  if (done) {
    return (
      <>
        <Subject>{plan.teamName}</Subject>
        <Gap>
          <Callout
            variant="info"
            title={t('Paid')}
            description={t('Batch {batch}. The commissions are marked as paid.', { batch: done.batch ?? '' })}
          />
        </Gap>
        <Block>
          <BlockLabel>{t('What each one got')}</BlockLabel>
          {done.payouts.map((payout) => (
            <Line key={`${payout.employeeId}-${payout.amount.currencyCode}`} label={payout.employeeName || t('No name')} value={formatMoney(payout.amount)} />
          ))}
        </Block>
      </>
    );
  }

  const pending = plan.commissionIds.length > 0;

  return (
    <>
      <Subject>{plan.teamName}</Subject>
      <Intro>{t('What is pending is split equally among the active employees of the team. Nothing is sent to anyone.')}</Intro>

      {!pending ? (
        <Callout variant="info" title={t('Nothing to pay')} description={t('Nothing is pending for this team.')} />
      ) : (
        <>
          {plan.pools.map((pool) => (
            <Block key={pool.currencyCode}>
              <BlockLabel>
                {pool.commissionCount === 1
                  ? t('1 pending commission · {total}', { total: formatMoney(pool.total) })
                  : t('{count} pending commissions · {total}', { count: pool.commissionCount, total: formatMoney(pool.total) })}
              </BlockLabel>
              {pool.shares.map((share) => (
                <Line key={share.employeeId} label={share.employeeName || t('No name')} value={formatMoney(share.amount)} />
              ))}
            </Block>
          ))}

          {plan.doubtful.length > 0 ? (
            <HintWarning>
              {t('{count} of them come from a payment that is no longer confirmed (refunded or cancelled). If they should not be paid, void them before paying.', {
                count: plan.doubtful.length,
              })}
            </HintWarning>
          ) : null}

          {plan.employees.length === 0 ? (
            <Callout
              variant="error"
              title={t('Nobody to pay')}
              description={t('The team has no active employees to split the pool among.')}
            />
          ) : (
            <>
              <Field label={t('Payment method')}>
                <Select value={details.method} disabled={busy} onChange={(event) => set({ method: event.target.value })}>
                  <option value="">{t('— how was it paid? —')}</option>
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {methodNames[method] ?? method}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('Payment reference')}>
                <TextInput value={details.reference} placeholder={t('Transaction id')} disabled={busy} onChange={(event) => set({ reference: event.target.value })} />
              </Field>
              <Field label={t('Notes')}>
                <TextArea value={details.notes} disabled={busy} onChange={(event) => set({ notes: event.target.value })} />
              </Field>
              <FormActions
                submit={
                  busy
                    ? t('Working…')
                    : confirming
                      ? t('Yes, pay')
                      : t('Pay {totals}', { totals: formatTotals(plan.pools.map((pool) => pool.total)) })
                }
                cancel={t('Cancel')}
                busy={busy}
                notice={notice}
                danger={confirming}
                onSubmit={submit}
              />
            </>
          )}
        </>
      )}
    </>
  );
};

const PayTeamPanel = () => (
  <FormFrame>
    <PayTeamForm />
  </FormFrame>
);

export default defineFrontComponent({
  universalIdentifier: FORM_PAY_TEAM_FRONT_COMPONENT,
  name: 'Pay the team form',
  description: 'Pay the team: the pending pool per currency, how it splits among the active employees, and what was paid to whom.',
  isHeadless: false,
  component: PayTeamPanel,
});
