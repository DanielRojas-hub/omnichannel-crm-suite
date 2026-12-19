import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId, useTranslate } from 'twenty-sdk/front-component';

import { FORM_MARK_LOST_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { Field, Muted, Select } from 'src/ui/fields';
import { FormActions, FormFrame, Intro, Subject, finish, useFormRun } from 'src/ui/form-kit';
import { type CustomerBrief, loadCustomer, postRoute } from 'src/ui/forms-api';
import { LOST_REASONS, lostBody, lostProblems, outcomeOf } from 'src/ui/forms-logic';
import { sayRoute } from 'src/ui/route-messages';

// "Mark lost" on a lead, with the reason, through the funnel-move route. Only a
// lead can be lost: on a customer who buys, the route says so and nothing moves.

const MarkLostForm = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [customer, setCustomer] = useState<CustomerBrief | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');
  const [reason, setReason] = useState('');
  const { busy, notice, setNotice, run } = useFormRun(t('It was not saved'), reason);

  useEffect(() => {
    let alive = true;

    if (recordId) {
      loadCustomer(recordId)
        .then((row) => {
          if (!alive) return;
          setCustomer(row);
          setState(row ? 'ready' : 'missing');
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

  const reasonNames: Record<string, string> = {
    PRICE: t('Price'),
    NO_RESPONSE: t('No response'),
    COMPETITOR: t('Competitor'),
    OTHER: t('Other'),
  };

  const submit = () =>
    run(async () => {
      if (!customer) return;

      if (lostProblems(reason).length > 0) {
        setNotice({ tone: 'error', title: t('Check this first'), detail: t('Pick a reason.') });

        return;
      }

      const outcome = outcomeOf(await postRoute('funnel-move', lostBody(customer.id, reason)));

      if (outcome.kind === 'failed') {
        setNotice({ tone: 'error', title: t('It was not saved'), detail: sayRoute(t, outcome.message, outcome.error) ?? t('Try again, or tell the owner.') });

        return;
      }
      if (outcome.skipped) {
        setNotice({ tone: 'info', title: t('Nothing changed'), detail: sayRoute(t, outcome.skippedMessage, outcome.skipped) ?? outcome.skipped });

        return;
      }

      await finish(t('Lead marked as lost.'));
    });

  if (state === 'loading') return <Muted>{t('Loading…')}</Muted>;
  if (state === 'failed') return <Muted>{t('The form could not load. Close it and try again.')}</Muted>;
  if (!customer) return <Muted>{t('Open it on one customer.')}</Muted>;

  return (
    <>
      <Subject>{customer.name}</Subject>
      <Intro>{t('Closes the lead as lost, with the reason.')}</Intro>

      <Field label={t('Reason')}>
        <Select value={reason} disabled={busy} onChange={(event) => setReason(event.target.value)}>
          <option value="">{t('— why was it lost? —')}</option>
          {LOST_REASONS.map((value) => (
            <option key={value} value={value}>
              {reasonNames[value] ?? value}
            </option>
          ))}
        </Select>
      </Field>

      <FormActions submit={busy ? t('Working…') : t('Mark as lost')} cancel={t('Cancel')} busy={busy} notice={notice} danger onSubmit={submit} />
    </>
  );
};

const MarkLostPanel = () => (
  <FormFrame>
    <MarkLostForm />
  </FormFrame>
);

export default defineFrontComponent({
  universalIdentifier: FORM_MARK_LOST_FRONT_COMPONENT,
  name: 'Mark lost form',
  description: 'Mark lost on a lead, with the reason.',
  isHeadless: false,
  component: MarkLostPanel,
});
