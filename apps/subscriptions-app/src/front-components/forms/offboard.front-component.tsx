import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, enqueueSnackbar, navigate, useRecordId, useTranslate } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components';

import { FORM_OFFBOARD_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { Block, BlockLabel, Field, Hint, HintWarning, Muted, Select } from 'src/ui/fields';
import { FormActions, FormFrame, Intro, Subject, useFormRun } from 'src/ui/form-kit';
import { formatTotals } from 'src/ui/forms-logic';
import {
  type MemberOption,
  type OffboardInventory,
  type OffboardRefusal,
  type OffboardResult,
  applyOffboard,
  leavesSomething,
  previewOffboard,
} from 'src/ui/offboard-api';
import { styled } from 'src/ui/styled';
import { T } from 'src/ui/tokens';

// "Offboard a member" (#228): the owner's step before Settings → Members →
// Remove. It shows what the person leaves behind, passes it to someone else or
// to nobody, and deactivates their employee rows. Removing is still Twenty's,
// and still the owner's: it cannot be undone. The why, in handlers/offboard.ts.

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
  margin-top: ${T.space(3)};
`;

const Line = ({ label, value }: { label: string; value: string }) => (
  <Row>
    <Muted>{label}</Muted>
    <Value>{value}</Value>
  </Row>
);

const OffboardForm = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [state, setState] = useState<'loading' | 'ready' | 'refused' | 'failed'>('loading');
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [memberId, setMemberId] = useState('');
  const [inventory, setInventory] = useState<OffboardInventory | null>(null);
  const [reading, setReading] = useState(false);
  const [passTo, setPassTo] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<OffboardResult | null>(null);
  const { busy, notice, setNotice, run } = useFormRun(t('It cannot be done'), memberId, passTo);

  const refusal = (answer: OffboardRefusal): string => {
    if (answer.code === 'NOT_ALLOWED') return t('Only the owner or an admin can offboard a member.');
    if (answer.code === 'SELF') return t('You cannot offboard yourself.');
    if (answer.code === 'BAD_TARGET') return t('Pass it to another member, or to nobody.');

    return answer.error ?? t('It could not be done. Try again.');
  };

  // The members, and the one behind the record the form was opened on, if any.
  useEffect(() => {
    let alive = true;

    previewOffboard({ record: recordId ?? null })
      .then((answer) => {
        if (!alive) return;

        if (answer.ok === false) {
          setNotice({ tone: 'error', title: t('It cannot be done'), detail: refusal(answer) });
          setState(answer.code === 'NOT_ALLOWED' ? 'refused' : 'failed');

          return;
        }

        setMembers(answer.members);
        setInventory(answer.inventory);
        setMemberId(answer.inventory?.member.id ?? '');
        setState('ready');
      })
      .catch(() => {
        if (alive) setState('failed');
      });

    return () => {
      alive = false;
    };
  }, [recordId]);

  useEffect(() => setConfirming(false), [memberId, passTo]);

  const choose = async (id: string) => {
    setMemberId(id);
    setInventory(null);
    setPassTo('');
    setDone(null);

    if (!id) return;

    setReading(true);

    try {
      const answer = await previewOffboard({ member: id });

      if (answer.ok === false) {
        setNotice({ tone: 'error', title: t('It cannot be done'), detail: refusal(answer) });

        return;
      }

      setInventory(answer.inventory);
    } finally {
      setReading(false);
    }
  };

  const target = members.find((member) => member.id === passTo) ?? null;

  const submit = () =>
    run(async () => {
      if (!inventory) return;

      // A second look first: it moves another person's tasks and conversations,
      // and moving them back is by hand, one by one.
      if (!confirming) {
        setConfirming(true);
        setNotice({
          tone: 'warning',
          title: t('Sure?'),
          detail: target
            ? t('Everything above goes to {name}.', { name: target.name })
            : t('Everything above is left unassigned: the team sees it on their Home.'),
        });

        return;
      }

      const answer = await applyOffboard(inventory.member.id, target?.id ?? null);

      if (answer.ok === false) {
        setNotice({ tone: 'error', title: t('It cannot be done'), detail: refusal(answer) });
        setConfirming(false);

        return;
      }

      setDone(answer);
      setConfirming(false);
      await enqueueSnackbar({ message: t('Done. Now remove them in Settings → Members.'), variant: 'success' });
    });

  if (state === 'loading') return <Muted>{t('Loading…')}</Muted>;
  if (state === 'refused') return <Muted>{t('Only the owner or an admin can offboard a member.')}</Muted>;
  if (state === 'failed') return <Muted>{notice?.detail ?? t('The form could not load. Close it and try again.')}</Muted>;

  // The Callout's title is one line; the rest, and the button, go under it.
  const nextStep = (
    <Gap>
      <Callout
        variant="info"
        title={t('One step left')}
        description={t('Remove them in Settings → Members. That cannot be undone; Chat then takes them out of Chatwoot and unassigns whatever they still had there.')}
        action={{ label: t('Open Settings → Members'), onClick: () => void navigate(AppPath.SettingsCatchAll, { '*': 'members' }) }}
      />
    </Gap>
  );

  if (done) {
    return (
      <>
        <Subject>{inventory?.member.name ?? ''}</Subject>
        <Block>
          <BlockLabel>{done.passedTo ? t('Passed to {name}', { name: done.passedTo.name }) : t('Left unassigned')}</BlockLabel>
          <Line label={t('Open tasks')} value={String(done.tasks)} />
          {done.conversations !== null ? <Line label={t('Open conversations')} value={String(done.conversations)} /> : null}
          <Line label={t('Employee rows deactivated')} value={String(done.employees)} />
        </Block>
        {done.conversationsLeft > 0 ? (
          <HintWarning>{t('{count} more conversations stay with them until you remove them; then they are unassigned.', { count: done.conversationsLeft })}</HintWarning>
        ) : null}
        {nextStep}
      </>
    );
  }

  return (
    <>
      <Subject>{t('Offboard a member')}</Subject>
      <Intro>{t('Before removing someone in Settings → Members: see what they leave behind and pass it to someone else. Nothing is sent to anyone.')}</Intro>

      <Field label={t('Who is leaving')}>
        <Select value={memberId} disabled={busy || reading} onChange={(event) => void choose(event.target.value)}>
          <option value="">{t('— pick a member —')}</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.email && member.email !== member.name ? `${member.name} · ${member.email}` : member.name}
            </option>
          ))}
        </Select>
      </Field>

      {reading ? <Muted>{t('Loading…')}</Muted> : null}

      {inventory ? (
        <>
          <Block>
            <BlockLabel>{t('What they leave behind')}</BlockLabel>
            <Line label={t('Open tasks')} value={String(inventory.openTasks)} />
            {inventory.openConversations !== null ? <Line label={t('Open conversations')} value={String(inventory.openConversations)} /> : null}
            <Line
              label={t('Employee in')}
              value={inventory.employees.length > 0 ? inventory.employees.map((row) => row.teamName || t('no team')).join(', ') : t('no team')}
            />
          </Block>

          {inventory.pools.length > 0 ? (
            <Block>
              <BlockLabel>{t('Pending commissions of their teams')}</BlockLabel>
              {inventory.pools.map((pool) => (
                <Line
                  key={pool.teamId ?? ''}
                  label={pool.name}
                  value={t('{count} pending · {totals} · {active} active', { count: pool.count, totals: formatTotals(pool.totals), active: pool.activeEmployees })}
                />
              ))}
              <HintWarning>
                {t('Pay the team splits what is pending among the employees active when it runs. If they should get their share, pay their team before offboarding them.')}
              </HintWarning>
            </Block>
          ) : null}

          {leavesSomething(inventory) ? (
            <>
              <Field label={t('Pass it all to')}>
                <Select value={passTo} disabled={busy} onChange={(event) => setPassTo(event.target.value)}>
                  <option value="">{t('Nobody: the team sees it on their Home')}</option>
                  {members
                    .filter((member) => member.id !== inventory.member.id)
                    .map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name}
                      </option>
                    ))}
                </Select>
                <Hint>
                  {t('Their open tasks and open conversations. The conversations go to Chatwoot signed by you; if that person has never opened the Inbox, they end up unassigned. Customers stay as they are: they belong to their platform.')}
                </Hint>
                <Hint>{t('Their employee rows are deactivated, not deleted: their commissions point to them.')}</Hint>
              </Field>

              <FormActions
                submit={busy ? t('Working…') : confirming ? t('Yes, go ahead') : t('Pass on and deactivate')}
                cancel={t('Cancel')}
                busy={busy}
                notice={notice}
                danger={confirming}
                onSubmit={submit}
              />
            </>
          ) : (
            <>
              <Muted>{t('They leave nothing behind.')}</Muted>
              {nextStep}
            </>
          )}
        </>
      ) : notice ? (
        // A refusal with nobody chosen to act on: the reason, and no buttons that do nothing.
        <Callout variant={notice.tone} title={notice.title} description={notice.detail} />
      ) : null}
    </>
  );
};

const OffboardPanel = () => (
  <FormFrame>
    <OffboardForm />
  </FormFrame>
);

export default defineFrontComponent({
  universalIdentifier: FORM_OFFBOARD_FRONT_COMPONENT,
  name: 'Offboard a member form',
  description: 'Before removing a member: what they leave behind, passed to someone else or to nobody.',
  isHeadless: false,
  component: OffboardPanel,
});
