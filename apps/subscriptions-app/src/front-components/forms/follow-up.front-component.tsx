import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId, useTranslate } from 'twenty-sdk/front-component';

import { FORM_FOLLOW_UP_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { Field, Hint, Muted, TextInput } from 'src/ui/fields';
import { FormActions, FormFrame, Intro, Subject, TextArea, finish, leaveForm, useFormRun } from 'src/ui/form-kit';
import { type CustomerBrief, customerFromRecord, postRoute } from 'src/ui/forms-api';
import { type FollowUpDraft, type Problem, dayOf, followUpBody, followUpProblems, outcomeOf } from 'src/ui/forms-logic';
import { sayRoute } from 'src/ui/route-messages';

// "Follow-up task" on a customer: a task for whoever presses the button,
// linked to the customer, through the create-task route with
// `assignTo: 'caller'` — so it lands in their "My tasks". Due tomorrow unless
// they change it. Opened from a conversation ("Follow up the customer"),
// the task is linked to the conversation too, so it shows in its Tasks tab,
// and the form goes back to the conversation (`leaveForm`).

const tomorrow = () => dayOf(new Date(Date.now() + 24 * 60 * 60 * 1000));

const FollowUpForm = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [customer, setCustomer] = useState<CustomerBrief | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');
  const [draft, setDraft] = useState<FollowUpDraft>({ title: '', dueOn: tomorrow(), details: '' });
  const { busy, notice, setNotice, run } = useFormRun(t('It was not saved'), draft);

  useEffect(() => {
    let alive = true;

    if (recordId) {
      customerFromRecord(recordId)
        .then(({ customer: row, conversationId: fromConversation }) => {
          if (!alive) return;
          setCustomer(row);
          setConversationId(fromConversation);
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

  const set = (patch: Partial<FollowUpDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const problemText: Partial<Record<Problem, string>> = {
    title: t('Write what to do.'),
    date: t('The date is not valid.'),
  };

  const submit = () =>
    run(async () => {
      if (!customer) return;

      const problems = followUpProblems(draft);

      if (problems.length > 0) {
        setNotice({ tone: 'error', title: t('Check this first'), detail: problems.map((problem) => problemText[problem] ?? problem).join(' ') });

        return;
      }

      const outcome = outcomeOf(await postRoute('create-task', followUpBody(customer.id, draft, conversationId)));

      if (outcome.kind === 'failed') {
        setNotice({ tone: 'error', title: t('It was not saved'), detail: sayRoute(t, outcome.message, outcome.error) ?? t('Try again, or tell the owner.') });

        return;
      }

      // create-task does not repeat a task that is still open with the same title.
      const back = () => leaveForm(conversationId);

      await (outcome.body.created === false
        ? finish(t('That task was already open: nothing new was created.'), 'info', back)
        : finish(t('Task created: it is in your tasks.'), 'success', back));
    });

  if (state === 'loading') return <Muted>{t('Loading…')}</Muted>;
  if (state === 'failed') return <Muted>{t('The form could not load. Close it and try again.')}</Muted>;
  if (!customer) return <Muted>{t('Open it on one customer.')}</Muted>;

  return (
    <>
      <Subject>{customer.name}</Subject>
      <Intro>{conversationId ? t('A task for you, linked to this customer and to this conversation.') : t('A task for you, linked to this customer.')}</Intro>

      <Field label={t('What to do')}>
        <TextInput value={draft.title} placeholder={t('Call back about the 12-month package')} disabled={busy} onChange={(event) => set({ title: event.target.value })} />
      </Field>

      <Field label={t('Due on')}>
        <TextInput type="date" value={draft.dueOn} min={dayOf(new Date())} disabled={busy} onChange={(event) => set({ dueOn: event.target.value })} />
        <Hint>{t('Empty: no date.')}</Hint>
      </Field>

      <Field label={t('Details (optional)')}>
        <TextArea value={draft.details} disabled={busy} onChange={(event) => set({ details: event.target.value })} />
      </Field>

      <FormActions
        submit={busy ? t('Working…') : t('Create task')}
        cancel={t('Cancel')}
        busy={busy}
        notice={notice}
        onSubmit={submit}
        onCancel={() => void leaveForm(conversationId)}
      />
    </>
  );
};

const FollowUpPanel = () => (
  <FormFrame>
    <FollowUpForm />
  </FormFrame>
);

export default defineFrontComponent({
  universalIdentifier: FORM_FOLLOW_UP_FRONT_COMPONENT,
  name: 'Follow-up task form',
  description: 'Follow-up task on a customer, for whoever presses the button.',
  isHeadless: false,
  component: FollowUpPanel,
});
