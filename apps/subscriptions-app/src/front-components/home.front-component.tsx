import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, SidePanelPages, enqueueSnackbar, msg, navigate, openSidePanelPage, useLocale, useTranslate } from 'twenty-sdk/front-component';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Callout } from 'twenty-ui/components';
import {
  IconCalendarEvent,
  IconCircleX,
  IconCurrencyDollar,
  IconFileText,
  IconHandClick,
  IconInbox,
  IconLayoutKanban,
  IconRefresh,
  IconUserPlus,
} from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';

import { HOME_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import type { AutomationHealth } from 'src/logic-functions/handlers/automation-health';
import type { SetupPlatform } from 'src/logic-functions/handlers/setup-status';
import type {
  ChatRow,
  EndingRow,
  HomeSummary,
  LeadRow,
  RenewalRow,
  TaskRow,
  TeamTaskRow,
  TeamToPay,
  TrialRow,
} from 'src/logic-functions/handlers/home';
import { CUSTOMER_STAGES, type Stage, asStage } from 'src/logic-functions/handlers/stages';
import { type PersonHit, SEARCH_LIMIT } from 'src/ui/forms-api';
import { automationName } from 'src/ui/automation-names';
import { formatTotals } from 'src/ui/forms-logic';
import {
  type FormKey,
  type HomeTargets,
  NO_TARGETS,
  claimTask,
  createChatLabels,
  loadHome,
  loadTargets,
  runSetup,
  subscriptionToRenewOf,
} from 'src/ui/home-api';
import { type Span, moreThanShown, refreshOnReturn, spanFrom } from 'src/ui/home-logic';
import { usePeopleSearch } from 'src/ui/people-search';
import { STAGE_COLORS, STAGE_HELP, STAGE_LABELS } from 'src/ui/stage-labels';
import { styled } from 'src/ui/styled';
import { ICON_SIZE, T } from 'src/ui/tokens';

// "Home": where an employee's day starts (plan de mejoras, PR10). What waits on
// them — chats, tasks, the team's tasks and chats nobody has, and the leads,
// trials and renewals of their platforms (#312) —, a search and the three
// things they do most, and for the owner the month. Every block is short and
// says where to see all of it; every button opens the form or the record it is
// about, in the side panel, without leaving the page.
//
// The sandbox pays for every node (about 4.5 ms each), so the page stays small:
// five rows a block, the help folded, no timers. Refresh is a button.

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(4)};
  padding: ${T.space(6, 8)};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  overflow-y: auto;
  height: 100%;
  box-sizing: border-box;

  & input {
    color-scheme: inherit;
  }

  /* A phone (#233): 32 px a side left 311 of 375 for cards of at least 320. */
  @media (max-width: 600px) {
    padding: ${T.space(4, 3)};
  }
`;

const Header = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${T.space(3)};
`;

const Greeting = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(1)};

  & > strong {
    font-size: ${T.font.md};
    font-weight: ${T.font.semiBold};
  }

  & > span {
    color: ${T.font.secondary};
    font-size: ${T.font.sm};
  }
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${T.space(2)};
`;

const Chip = styled.button<{ $on: boolean }>`
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusMd};
  background: ${({ $on }) => ($on ? T.background.tertiary : 'transparent')};
  color: ${({ $on }) => ($on ? T.font.primary : T.font.secondary)};
  font-size: ${T.font.sm};
  padding: ${T.space(1, 3)};
  cursor: pointer;
`;

// Never wider than the page: on a phone a 320 px minimum pushed every card out
// on the right, with «ended», «in 8 h» and the buttons cut off (#233).
const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: ${T.space(4)};
`;

const Card = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${T.space(2)};
  border: 1px solid ${T.border.light};
  border-radius: ${T.border.radiusMd};
  background: ${T.background.secondary};
  padding: ${T.space(3, 4)};
  min-width: 0;
`;

const CardHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: ${T.space(2)};

  & > strong {
    font-weight: ${T.font.semiBold};
  }

  & > span {
    color: ${T.font.light};
    font-size: ${T.font.sm};
  }
`;

// When the name, the date and the button do not fit, the date and the button
// go to a second line instead of out of the card (#233).
const Line = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${T.space(1, 2)};
  min-height: 28px;
  border-top: 1px solid ${T.border.light};
  padding-top: ${T.space(1)};
`;

const Name = styled.button`
  flex: 1 1 8rem;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  border: none;
  background: none;
  padding: 0;
  color: ${T.font.primary};
  font-size: ${T.font.md};
  cursor: pointer;
`;

// A name that opens nothing: the same line, without the pointer.
const Label = styled.span`
  flex: 1 1 8rem;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: ${T.font.primary};
  font-size: ${T.font.md};
`;

// A step said in a sentence: it wraps instead of losing its end (#240).
const Phrase = styled.span`
  flex: 1 1 12rem;
  min-width: 0;
  color: ${T.font.primary};
  font-size: ${T.font.md};
`;

const Detail = styled.span<{ $alert?: boolean }>`
  flex-shrink: 0;
  color: ${({ $alert }) => ($alert ? T.font.danger : T.font.secondary)};
  font-size: ${T.font.sm};
`;

const Empty = styled.span`
  color: ${T.font.light};
  font-size: ${T.font.sm};
`;

const More = styled.button`
  align-self: flex-start;
  border: none;
  background: none;
  padding: 0;
  color: ${T.font.secondary};
  font-size: ${T.font.sm};
  cursor: pointer;
`;

const Search = styled.input`
  box-sizing: border-box;
  width: 100%;
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusSm};
  background: ${T.background.primary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  padding: ${T.space(2)};
`;

const Figures = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${T.space(6)};

  & > div {
    display: flex;
    flex-direction: column;
    gap: ${T.space(1)};
  }

  & span {
    color: ${T.font.secondary};
    font-size: ${T.font.sm};
  }

  & strong {
    font-size: ${T.font.md};
    font-weight: ${T.font.semiBold};
  }
`;

// The help, drawn only when open: folded, it costs one button and no nodes.
const Help = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid ${T.border.light};
  border-radius: ${T.border.radiusMd};
  padding: ${T.space(2, 4)};

  & p {
    margin: ${T.space(1, 0)};
    line-height: ${T.lineHeight.lg};
  }
`;

// The names and help of the stages live in src/ui/stage-labels.ts. The SDK's
// extractor reads only the files that define components, not what they import,
// so they are named here too, to reach the catalog; stage-labels.test.ts keeps
// both lists equal.
export const STAGE_WORDS_FOR_THE_CATALOG = [
  msg('Lead'),
  msg('Quoted'),
  msg('On trial'),
  msg('Active'),
  msg('Renewal due'),
  msg('Inactive'),
  msg('Lost'),
  msg('Blocked'),
  msg('Wrote to us; nothing quoted yet.'),
  msg('Got a price: follow up until they decide.'),
  msg('Trying the service for free.'),
  msg('Paid, and their subscription is live.'),
  msg('Their subscription ends soon or just ended: offer the renewal.'),
  msg('Nothing live for a while: win them back when you can.'),
  msg('Said no, or stopped answering. A new conversation brings them back.'),
  msg('Not to be served. Only set by hand.'),
];

type Answer = HomeSummary | { ok: false; error?: string };

const Home = () => {
  const { t } = useTranslate();
  const locale = useLocale();
  const [platformId, setPlatformId] = useState<string | null>(null);
  const [summary, setSummary] = useState<Answer | null>(null);
  const [targets, setTargets] = useState<HomeTargets | null>(null);
  const [term, setTerm] = useState('');
  // Five at first; «See more» shows the rest of what the search brought (#241).
  const [allFound, setAllFound] = useState(false);
  const search = usePeopleSearch(term);
  const [busy, setBusy] = useState(false);
  // The team's task being taken: its buttons wait, so a second click does not say «someone already took it».
  const [claiming, setClaiming] = useState<string | null>(null);
  const [help, setHelp] = useState<'how' | 'stages' | null>(null);
  const [allAutomations, setAllAutomations] = useState(false);
  const [settingUp, setSettingUp] = useState(false);

  // When Home last opened a form, and when it last loaded (refreshOnReturn).
  const formOpenedAt = useRef<number | null>(null);
  const lastRefreshAt = useRef(0);

  const refresh = useCallback(async (platform: string | null) => {
    lastRefreshAt.current = Date.now();
    setBusy(true);
    try {
      setSummary(await loadHome(platform));
    } catch (caught) {
      setSummary({ ok: false, error: caught instanceof Error ? caught.message : String(caught) });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void refresh(null);
    loadTargets()
      .then(setTargets)
      .catch(() => setTargets(NO_TARGETS));
  }, [refresh]);

  const span = (iso: string | null | undefined): string => {
    const value: Span | null = spanFrom(iso, new Date());

    if (!value) return '';

    const unit = value.unit === 'min' ? t('{count} min', { count: value.amount }) : value.unit === 'h' ? t('{count} h', { count: value.amount }) : t('{count} d', { count: value.amount });

    return value.past ? t('{span} ago', { span: unit }) : t('in {span}', { span: unit });
  };

  const openRecord = (objectNameSingular: string, recordId: string) =>
    openSidePanelPage({ page: SidePanelPages.ViewRecord, recordId, objectNameSingular });

  const openForm = (key: FormKey, title: string, record?: { id: string; object: string }) => {
    const frontComponentId = targets?.forms[key];

    if (!frontComponentId) {
      enqueueSnackbar({ message: t('This form is not available: apply the app again.'), variant: 'error' });
      return;
    }

    formOpenedAt.current = Date.now();
    void openSidePanelPage({
      page: SidePanelPages.ViewFrontComponent,
      frontComponentId,
      pageTitle: title,
      ...(record ? { recordId: record.id, objectNameSingular: record.object } : {}),
    });
  };

  const payFor = async (personId: string) => {
    const subscriptionId = await subscriptionToRenewOf(personId).catch(() => null);

    if (!subscriptionId) {
      enqueueSnackbar({ message: t('This customer has nothing to renew: use New customer to sell them a subscription.'), variant: 'info' });
      return;
    }

    openForm('payment', t('Register payment'), { id: subscriptionId, object: 'subscription' });
  };

  const seeView = (objectNamePlural: string, viewId: string | null) =>
    void navigate(AppPath.RecordIndexPage, { objectNamePlural }, viewId ? { viewId } : undefined);

  // Back from a form of the side panel: what it saved shows without pressing Refresh.
  const onReturn = () => {
    if (refreshOnReturn(formOpenedAt.current, lastRefreshAt.current, Date.now())) void refresh(platformId);
  };

  const choosePlatform = (id: string | null) => {
    setPlatformId(id);
    void refresh(id);
  };

  const typeSearch = (value: string) => {
    setTerm(value);
    setAllFound(false);
  };

  // What makes sense for each one found (#241): a customer pays, a prospect or a
  // lost lead is sold a subscription, and nobody serves a blocked one. «Payment»
  // was offered to all, and to a lead it said «nothing to renew».
  const actionFor = (person: PersonHit) => {
    const stage = asStage(person.stage);

    if (stage === 'BLOCKED') return null;
    if (stage && (CUSTOMER_STAGES as readonly string[]).includes(stage)) {
      return (
        <Button size="sm" variant="ghost" startIcon={<IconCurrencyDollar size={ICON_SIZE.sm} />} onClick={() => void payFor(person.id)}>
          {t('Payment')}
        </Button>
      );
    }

    return (
      <Button
        size="sm"
        variant="ghost"
        startIcon={<IconUserPlus size={ICON_SIZE.sm} />}
        onClick={() => openForm('onboard', t('New subscription'), { id: person.id, object: 'person' })}>
        {t('Sell')}
      </Button>
    );
  };

  const stageTag = (stage: string | null) => {
    const known: Stage | null = asStage(stage);

    return known ? (
      <Tag color={STAGE_COLORS[known]} variant="solid" preventShrink>
        {t(STAGE_LABELS[known])}
      </Tag>
    ) : null;
  };

  const today = new Intl.DateTimeFormat(locale ?? undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  if (summary && summary.ok === false) {
    return (
      <Page>
        <Callout variant="error" title={t('Home could not be loaded.')} description={summary.error ?? ''} />
        <Row>
          <Button variant="outline" startIcon={<IconRefresh size={ICON_SIZE.sm} />} onClick={() => void refresh(platformId)}>
            {t('Try again')}
          </Button>
        </Row>
      </Page>
    );
  }

  const data = summary && summary.ok ? summary : null;

  /** «See all 12» when the block shows fewer rows than it counts; otherwise its usual link (#231). */
  const seeAll = (block: { rows: unknown[]; count: number }, fallback: string): string =>
    moreThanShown(block.rows.length, block.count) > 0 ? t('See all {count}', { count: block.count }) : fallback;

  // «I'll take it» on one of the team's tasks (#312): only while nobody has it.
  const claim = async (taskId: string) => {
    if (!data?.memberId || claiming) return;

    setClaiming(taskId);
    const outcome = await claimTask(taskId, data.memberId);

    setClaiming(null);
    await enqueueSnackbar({
      message: outcome === 'taken' ? t('The task is yours now.') : outcome === 'already' ? t('Someone already took it.') : t('The task could not be taken.'),
      variant: outcome === 'taken' ? 'success' : outcome === 'already' ? 'info' : 'error',
    });
    if (outcome !== 'failed') void refresh(platformId);
  };

  const openInbox = () => {
    if (targets?.inboxPageId) void navigate(AppPath.PageLayoutPage, { pageLayoutId: targets.inboxPageId });
  };

  const chatsCard = (home: HomeSummary) =>
    home.chats ? (
      <Card>
        <CardHead>
          <strong>{t('Chats waiting for you')}</strong>
          <span>{home.chats.count}</span>
        </CardHead>
        {home.chats.rows.length === 0 ? <Empty>{t('Nobody is waiting for your reply.')}</Empty> : null}
        {home.chats.rows.map((row: ChatRow) => (
          <Line key={row.id}>
            <Name onClick={() => openRecord('chatConversation', row.id)}>{row.name || t('Conversation')}</Name>
            <Detail $alert>{span(row.waitingSince)}</Detail>
          </Line>
        ))}
        {targets?.inboxPageId ? <More onClick={openInbox}>{seeAll(home.chats, t('Open the inbox'))}</More> : null}
      </Card>
    ) : null;

  // Overdue, today's, and those with no date at the end, which used to show nowhere (#231).
  const tasksCard = (home: HomeSummary) => (
    <Card>
      <CardHead>
        <strong>{t('Your tasks')}</strong>
        <span>{home.tasks.count}</span>
      </CardHead>
      {home.tasks.rows.length === 0 ? <Empty>{t('No open tasks.')}</Empty> : null}
      {home.tasks.rows.map((row: TaskRow) => (
        <Line key={row.id}>
          <Name onClick={() => openRecord('task', row.id)}>{row.title || t('Task')}</Name>
          <Detail $alert={row.overdue}>{row.undated ? t('no date') : row.overdue ? t('overdue') : t('today')}</Detail>
        </Line>
      ))}
      <More onClick={() => seeView('tasks', targets?.myTasksViewId ?? null)}>{seeAll(home.tasks, t('See all your tasks'))}</More>
    </Card>
  );

  // The actions as icons, named on hover: as words they took the row and cut
  // the name down to «AUD Lea…» at 1440 px (#231).
  const leadsCard = (home: HomeSummary) => (
    <Card>
      <CardHead>
        <strong>{t('Leads to follow')}</strong>
        <span>{home.leads.count}</span>
      </CardHead>
      {home.leads.rows.length === 0 ? <Empty>{t('No leads are waiting.')}</Empty> : null}
      {home.leads.rows.map((row: LeadRow) => (
        <Line key={row.id}>
          <Name onClick={() => openRecord('person', row.id)}>{row.name || t('Customer')}</Name>
          {stageTag(row.stage)}
          <Detail>{span(row.since)}</Detail>
          <Button
            size="sm"
            variant="ghost"
            title={t('Quote')}
            aria-label={t('Quote')}
            startIcon={<IconFileText size={ICON_SIZE.sm} />}
            onClick={() => openForm('quote', t('Quote sent'), { id: row.id, object: 'person' })}
          />
          <Button
            size="sm"
            variant="ghost"
            title={t('Follow up')}
            aria-label={t('Follow up')}
            startIcon={<IconCalendarEvent size={ICON_SIZE.sm} />}
            onClick={() => openForm('followUp', t('Follow-up task'), { id: row.id, object: 'person' })}
          />
          <Button
            size="sm"
            variant="ghost"
            color="danger"
            title={t('Lost')}
            aria-label={t('Lost')}
            startIcon={<IconCircleX size={ICON_SIZE.sm} />}
            onClick={() => openForm('lost', t('Mark lost'), { id: row.id, object: 'person' })}
          />
        </Line>
      ))}
      <More onClick={() => seeView('people', targets?.funnelViewId ?? null)}>{seeAll(home.leads, t('See the funnel'))}</More>
    </Card>
  );

  // The team's tasks nobody took (#312): the automatic follow-ups go to nobody
  // now, and whoever is on shift takes one.
  const teamTasksCard = (home: HomeSummary) => (
    <Card>
      <CardHead>
        <strong>{t('Team tasks')}</strong>
        <span>{home.teamTasks.count}</span>
      </CardHead>
      {home.teamTasks.rows.length === 0 ? <Empty>{t('No task is waiting for the team.')}</Empty> : null}
      {home.teamTasks.rows.map((row: TeamTaskRow) => (
        <Line key={row.id}>
          <Name onClick={() => openRecord('task', row.id)}>{row.title || t('Task')}</Name>
          <Detail $alert={row.overdue}>{row.undated ? t('no date') : row.overdue ? t('overdue') : t('today')}</Detail>
          <Button size="sm" variant="ghost" startIcon={<IconHandClick size={ICON_SIZE.sm} />} disabled={claiming !== null} onClick={() => void claim(row.id)}>
            {t("I'll take it")}
          </Button>
        </Line>
      ))}
      <More onClick={() => seeView('tasks', targets?.teamTasksViewId ?? null)}>{seeAll(home.teamTasks, t('See every unassigned task'))}</More>
    </Card>
  );

  // Conversations nobody has, the one waiting longest first: after an employee
  // leaves, or when a customer writes and nobody took the chat (#228, #312).
  const unassignedChatsCard = (home: HomeSummary) =>
    home.unassignedChats ? (
      <Card>
        <CardHead>
          <strong>{t('Unassigned chats')}</strong>
          <span>{home.unassignedChats.count}</span>
        </CardHead>
        {home.unassignedChats.rows.length === 0 ? <Empty>{t('Every open chat has someone.')}</Empty> : null}
        {home.unassignedChats.rows.map((row: ChatRow) => (
          <Line key={row.id}>
            <Name onClick={() => openRecord('chatConversation', row.id)}>{row.name || t('Conversation')}</Name>
            <Detail $alert={!!row.waitingSince}>{row.waitingSince ? span(row.waitingSince) : t('chat')}</Detail>
          </Line>
        ))}
        {targets?.inboxPageId ? <More onClick={openInbox}>{seeAll(home.unassignedChats, t('Open the inbox'))}</More> : null}
      </Card>
    ) : null;

  // What ends today or tomorrow is renewed before the end: the reminder that
  // would move them to «Renewal due» first is in DRAFT (#139, #231).
  const endingCard = (home: HomeSummary) => (
    <Card>
      <CardHead>
        <strong>{t('Ending today or tomorrow')}</strong>
        <span>{home.endingSoon.count}</span>
      </CardHead>
      {home.endingSoon.rows.length === 0 ? <Empty>{t('Nothing ends today or tomorrow.')}</Empty> : null}
      {home.endingSoon.rows.map((row: EndingRow) => (
        <Line key={row.subscriptionId}>
          <Name onClick={() => (row.personId ? openRecord('person', row.personId) : openRecord('subscription', row.subscriptionId))}>
            {row.name || t('Customer')}
          </Name>
          <Detail $alert>{t('ends {span}', { span: span(row.expiresAt) })}</Detail>
          <Button
            size="sm"
            variant="ghost"
            startIcon={<IconCurrencyDollar size={ICON_SIZE.sm} />}
            onClick={() => openForm('payment', t('Register payment'), { id: row.subscriptionId, object: 'subscription' })}>
            {t('Payment')}
          </Button>
        </Line>
      ))}
      <More onClick={() => seeView('subscriptions', targets?.expiringViewId ?? null)}>{seeAll(home.endingSoon, t('See what ends this week'))}</More>
    </Card>
  );

  const renewalsCard = (home: HomeSummary) => (
    <Card>
      <CardHead>
        <strong>{t('Customers up for renewal')}</strong>
        <span>{home.renewals.count}</span>
      </CardHead>
      {home.renewals.rows.length === 0 ? <Empty>{t('Nobody is up for renewal.')}</Empty> : null}
      {home.renewals.rows.map((row: RenewalRow) => (
        <Line key={row.personId}>
          <Name onClick={() => openRecord('person', row.personId)}>{row.name || t('Customer')}</Name>
          <Detail $alert={row.expired}>{row.expiresAt ? (row.expired ? t('ended {span}', { span: span(row.expiresAt) }) : t('ends {span}', { span: span(row.expiresAt) })) : ''}</Detail>
          {row.subscriptionId ? (
            <Button
              size="sm"
              variant="ghost"
              startIcon={<IconCurrencyDollar size={ICON_SIZE.sm} />}
              onClick={() => openForm('payment', t('Register payment'), { id: row.subscriptionId as string, object: 'subscription' })}>
              {t('Payment')}
            </Button>
          ) : null}
        </Line>
      ))}
      <More onClick={() => seeView('people', targets?.funnelViewId ?? null)}>{seeAll(home.renewals, t('See the funnel'))}</More>
    </Card>
  );

  const trialsCard = (home: HomeSummary) => (
    <Card>
      <CardHead>
        <strong>{t('Trials ending within a day')}</strong>
        <span>{home.trials.count}</span>
      </CardHead>
      {home.trials.rows.length === 0 ? <Empty>{t('No trial ends soon.')}</Empty> : null}
      {home.trials.rows.map((row: TrialRow) => (
        <Line key={row.subscriptionId}>
          <Name onClick={() => (row.personId ? openRecord('person', row.personId) : openRecord('subscription', row.subscriptionId))}>
            {row.name || t('Customer')}
          </Name>
          <Detail $alert>{span(row.expiresAt)}</Detail>
          {row.personId ? (
            <Button size="sm" variant="ghost" onClick={() => openForm('quote', t('Quote sent'), { id: row.personId as string, object: 'person' })}>
              {t('Quote')}
            </Button>
          ) : null}
        </Line>
      ))}
      <More onClick={() => seeView('subscriptions', targets?.trialsViewId ?? null)}>{seeAll(home.trials, t('See the trials'))}</More>
    </Card>
  );

  const searchCard = () => (
    <Card>
      <CardHead>
        <strong>{t('Find a customer')}</strong>
      </CardHead>
      <Search value={term} placeholder={t('Name, phone or email')} onChange={(event) => typeSearch(event.target.value)} />
      {search.status === 'failed' ? <Empty>{t('The search did not work. Try again in a moment.')}</Empty> : null}
      {search.status === 'done' && search.hits.length === 0 ? <Empty>{t('Nobody found.')}</Empty> : null}
      {search.hits.slice(0, allFound ? SEARCH_LIMIT : 5).map((person) => (
        <Line key={person.id}>
          <Name onClick={() => openRecord('person', person.id)}>{person.name || t('No name')}</Name>
          {stageTag(person.stage)}
          {/* What tells two of the same name apart (#241). */}
          <Detail>{[person.platform, person.contact].filter(Boolean).join(' · ')}</Detail>
          {actionFor(person)}
        </Line>
      ))}
      {!allFound && search.hits.length > 5 ? (
        <More onClick={() => setAllFound(true)}>{t('See {count} more', { count: search.hits.length - 5 })}</More>
      ) : null}
      {allFound && search.more ? <Empty>{t('There are more: add a word to narrow it down.')}</Empty> : null}
    </Card>
  );

  const monthCard = (home: HomeSummary) =>
    home.month ? (
      <Card>
        <CardHead>
          <strong>{t('This month')}</strong>
          <span>{home.month.payments === 1 ? t('1 payment') : t('{count} payments', { count: home.month.payments })}</span>
        </CardHead>
        <Figures>
          <div>
            <span>{t('Came in')}</span>
            <strong>{formatTotals(home.month.revenue)}</strong>
          </div>
          <div>
            <span>{t('Commissions')}</span>
            <strong>{formatTotals(home.month.commissions)}</strong>
          </div>
          <div>
            <span>{t('Business keeps')}</span>
            <strong>{formatTotals(home.month.business)}</strong>
          </div>
        </Figures>
        {/* A sale nobody got the commission of used to hide in a green workflow run (#226). */}
        {home.month.withoutCommission > 0 ? (
          <Line>
            <Name onClick={() => seeView('payments', targets?.withoutCommissionViewId ?? null)}>{t('Sales without commission to review')}</Name>
            <Detail $alert>{home.month.withoutCommission}</Detail>
          </Line>
        ) : null}
      </Card>
    ) : null;

  // Who has commissions waiting, and how much: the owner's to pay (#231). «Pay»
  // opens the team's own form (#227); the name opens the team.
  const toPayCard = (home: HomeSummary) =>
    home.toPay ? (
      <Card>
        <CardHead>
          <strong>{t('Commissions to pay')}</strong>
          <span>{home.toPay.reduce((sum, team) => sum + team.count, 0)}</span>
        </CardHead>
        {home.toPay.length === 0 ? <Empty>{t('No commission is waiting to be paid.')}</Empty> : null}
        {home.toPay.slice(0, 5).map((team: TeamToPay) => (
          <Line key={team.teamId ?? 'none'}>
            <Name
              onClick={() => (team.teamId ? openRecord('team', team.teamId) : seeView('commissions', targets?.pendingCommissionsViewId ?? null))}>
              {team.teamId ? team.name || t('Team') : t('No team')}
            </Name>
            <Detail>{formatTotals(team.totals)}</Detail>
            {team.teamId ? (
              <Button
                size="sm"
                variant="ghost"
                startIcon={<IconCurrencyDollar size={ICON_SIZE.sm} />}
                onClick={() => openForm('payTeam', t('Pay the team'), { id: team.teamId as string, object: 'team' })}>
                {t('Pay')}
              </Button>
            ) : null}
          </Line>
        ))}
        <More onClick={() => seeView('commissions', targets?.pendingCommissionsViewId ?? null)}>{t('See the pending commissions')}</More>
      </Card>
    ) : null;

  // How the app's workflows are doing (#242): the owner can no longer open them
  // (#279), and their run list was noise. What needs a look comes first — the
  // last run failed, a schedule is late, one is off or no longer used —, and
  // the rest folds into one line until asked for.
  /** What needs a look, in words; null when it is fine. */
  const automationProblem = (row: AutomationHealth): string | null => {
    if (!row.key) return t('No longer used: an admin can delete it');
    if (row.status !== 'active') return t('Off');
    if (row.lastFailedAt && (!row.lastRunAt || row.lastFailedAt >= row.lastRunAt)) return t('Failed {span}', { span: span(row.lastFailedAt) });
    if (row.late) return row.lastRunAt ? t('Late: last ran {span}', { span: span(row.lastRunAt) }) : t('Late: it never ran');

    return null;
  };

  const automationsCard = (home: HomeSummary) => {
    if (!home.automations || home.automations.length === 0) return null;

    const rows = home.automations.map((row) => ({ row, problem: automationProblem(row) }));
    const problems = rows.filter((entry) => entry.problem);
    const shown = allAutomations ? [...problems, ...rows.filter((entry) => !entry.problem)] : problems;

    return (
      <Card>
        <CardHead>
          <strong>{t('Automations')}</strong>
          <span>{problems.length > 0 ? t('{count} to look at', { count: problems.length }) : home.automations.length}</span>
        </CardHead>
        {problems.length === 0 ? <Empty>{t('All {count} are on, and none failed this week.', { count: home.automations.length })}</Empty> : null}
        {shown.map(({ row, problem }) => (
          <Line key={row.name}>
            <Label title={automationName(t, row.key, row.name)}>{automationName(t, row.key, row.name)}</Label>
            <Detail $alert={!!problem}>
              {problem ??
                (row.lastRunAt ? t('Ran {span}', { span: span(row.lastRunAt) }) : t('Has not run yet'))}
            </Detail>
            {!problem && row.lastFailedAt ? <Detail>{t('failed {span}', { span: span(row.lastFailedAt) })}</Detail> : null}
          </Line>
        ))}
        {rows.length > problems.length ? (
          <More onClick={() => setAllAutomations(!allAutomations)}>
            {allAutomations ? t('Only what needs a look') : t('See all {count}', { count: rows.length })}
          </More>
        ) : null}
      </Card>
    );
  };

  // The team and the platforms (#240): what only the admin used to see — who
  // sells and earns nothing, a platform without its views, the commission a
  // platform applies when its fields are empty — with a button for each step
  // that is the owner's. The pending steps first, and the platforms always,
  // with the commission they really apply.
  const methodName = (method: string): string =>
    ({ PAYPAL: 'PayPal', ZELLE: 'Zelle', CARD: t('Card'), CASH: t('Cash'), TRANSFER: t('Bank transfer'), OTHER: t('Other') })[method] ?? method;

  const commissionOf = (platform: SetupPlatform): string => {
    const methods = platform.methods.map(methodName).join(', ');

    return [
      platform.rateIsDefault ? t('{rate} % (default)', { rate: platform.rate }) : t('{rate} %', { rate: platform.rate }),
      platform.methodsAreDefault ? t('{methods} (default)', { methods }) : methods,
    ].join(' · ');
  };

  const setupStep = async (action: 'create-employee' | 'sync-employee-names' | 'platform-views', member?: string) => {
    setSettingUp(true);

    try {
      const answer = await runSetup(action, member);

      if (!answer.ok) {
        await enqueueSnackbar({
          message: answer.code === 'NOT_ALLOWED' ? t('Only the owner or an admin can do this.') : t('It could not be done: {error}', { error: answer.error ?? '' }),
          variant: 'error',
        });

        return;
      }

      if (action === 'create-employee' && answer.employeeId) {
        // Their team is picked on the record: which pool is not for the app to guess.
        openRecord('employee', answer.employeeId);
        await enqueueSnackbar({ message: t('Employee created: pick their team.'), variant: 'success' });
      } else if (action === 'sync-employee-names') {
        await enqueueSnackbar({ message: t('Names updated: {count}.', { count: answer.renamed ?? 0 }), variant: 'success' });
      } else {
        await enqueueSnackbar({
          message: t('Views created: {created}; renamed: {renamed}.', { created: Number(answer.created ?? 0), renamed: answer.renamed ?? 0 }),
          variant: 'success',
        });
      }

      await refresh(platformId);
    } catch {
      await enqueueSnackbar({ message: t('It could not be done. Try again.'), variant: 'error' });
    } finally {
      setSettingUp(false);
    }
  };

  // #282: the admin creates the missing chat labels from here, through the Chat
  // app; then their notes (what each does) are written on them.
  const createLabels = async (labels: { title: string; description: string | null }[]) => {
    setSettingUp(true);

    try {
      const answer = await createChatLabels(labels);

      if (!answer.ok) {
        await enqueueSnackbar({
          message:
            answer.code === 'ADMIN_ONLY'
              ? t('Only an admin (with the Applications permission) can create the chat labels.')
              : answer.code === 'NO_CHAT_ROUTE'
                ? t('The Chat app does not have this yet: update it.')
                : t('It could not be done: {error}', { error: answer.error ?? '' }),
          variant: 'error',
        });

        return;
      }

      // The labels exist by now: a failure writing their notes must not say
      // otherwise. Arrange pages writes them again anyway.
      await runSetup('label-notes').catch(() => undefined);
      await enqueueSnackbar({
        message:
          (answer.failed ?? []).length > 0
            ? t('Labels created: {created}. Chatwoot refused: {failed}.', {
                created: (answer.created ?? []).join(', ') || '—',
                failed: (answer.failed ?? []).map((row) => row.title).join(', '),
              })
            : t('Labels created: {created}.', { created: (answer.created ?? []).join(', ') || '—' }),
        variant: (answer.failed ?? []).length > 0 ? 'error' : 'success',
      });
      await refresh(platformId);
    } catch {
      await enqueueSnackbar({ message: t('It could not be done. Try again.'), variant: 'error' });
    } finally {
      setSettingUp(false);
    }
  };

  const setupCard = (home: HomeSummary) => {
    const setup = home.setup;

    if (!setup) return null;

    const viewsMissing = setup.platforms.some((platform) => platform.viewsMissing);
    // A label named like the platform gives its customers the platform (platform-from-chat.ts).
    // The titles come from the server, as Chatwoot accepts them (#282).
    const toCreate = setup.labelsToCreate ?? [];
    const labels = toCreate.map((label) => label.title);
    const pending =
      setup.membersWithoutEmployee.length +
      setup.employeesWithoutTeam.length +
      (setup.namesOutOfSync.length > 0 ? 1 : 0) +
      (viewsMissing || setup.viewsInEnglish > 0 ? 1 : 0) +
      (labels.length > 0 ? 1 : 0);

    return (
      <Card>
        <CardHead>
          <strong>{t('Team and platforms')}</strong>
          <span>{pending > 0 ? t('{count} to set up', { count: pending }) : null}</span>
        </CardHead>
        {setup.membersWithoutEmployee.map((member) => (
          <Line key={member.id}>
            <Label title={member.name}>{member.name}</Label>
            <Detail $alert>{t('No employee: sells for nothing')}</Detail>
            <Button size="sm" variant="ghost" disabled={settingUp} onClick={() => void setupStep('create-employee', member.id)}>
              {t('Create employee')}
            </Button>
          </Line>
        ))}
        {setup.employeesWithoutTeam.map((employee) => (
          <Line key={employee.id}>
            <Name onClick={() => openRecord('employee', employee.id)}>{employee.name || t('No name')}</Name>
            <Detail $alert>{t('No team')}</Detail>
          </Line>
        ))}
        {setup.namesOutOfSync.length > 0 ? (
          <Line>
            <Phrase>{t('{count} employees named differently from their member', { count: setup.namesOutOfSync.length })}</Phrase>
            <Button size="sm" variant="ghost" disabled={settingUp} onClick={() => void setupStep('sync-employee-names')}>
              {t('Fix the names')}
            </Button>
          </Line>
        ) : null}
        {viewsMissing || setup.viewsInEnglish > 0 ? (
          <Line>
            <Phrase>
              {viewsMissing
                ? t('A platform has no customer list and funnel yet')
                : t('{count} platform views are still named in English', { count: setup.viewsInEnglish })}
            </Phrase>
            <Button size="sm" variant="ghost" disabled={settingUp} onClick={() => void setupStep('platform-views')}>
              {viewsMissing ? t('Create the views') : t('Name them in Spanish')}
            </Button>
          </Line>
        ) : null}
        {setup.platforms.map((platform) => (
          <Line key={platform.id}>
            <Name onClick={() => openRecord('platform', platform.id)}>{platform.code ?? platform.name ?? ''}</Name>
            <Detail>{commissionOf(platform)}</Detail>
          </Line>
        ))}
        {labels.length > 0 ? (
          home.canInstall ? (
            <Line>
              <Phrase>
                {t('Chatwoot has no label {labels}. Tagging a conversation with one moves the customer, or gives them the platform.', {
                  labels: labels.join(', '),
                })}
              </Phrase>
              <Button size="sm" variant="ghost" disabled={settingUp} onClick={() => void createLabels(toCreate)}>
                {t('Create the labels')}
              </Button>
            </Line>
          ) : (
            <Empty>
              {t('Chatwoot has no label {labels}: ask the admin to create them, the button is on their Home. Tagging a conversation with one moves the customer, or gives them the platform.', {
                labels: labels.join(', '),
              })}
            </Empty>
          )
        ) : null}
      </Card>
    );
  };

  /** Every block of theirs empty: an employee's first day, or a quiet one. */
  const nothingYet = (home: HomeSummary): boolean =>
    !home.canSeeMoney &&
    [home.chats?.count ?? 0, home.tasks.count, home.teamTasks.count, home.leads.count, home.trials.count, home.renewals.count, home.endingSoon.count, home.unassignedChats?.count ?? 0].every(
      (count) => count === 0,
    );

  return (
    <Page onMouseEnter={onReturn}>
      <Header>
        <Greeting>
          <strong>{t('Your day')}</strong>
          <span>{today}</span>
        </Greeting>
        <Row>
          {data && data.platforms.length > 1 ? (
            <>
              <Chip $on={platformId === null} onClick={() => choosePlatform(null)}>
                {t('All')}
              </Chip>
              {data.platforms.map((platform) => (
                <Chip key={platform.id} $on={platformId === platform.id} onClick={() => choosePlatform(platform.id)}>
                  {platform.code ?? platform.name}
                </Chip>
              ))}
            </>
          ) : null}
          <Button variant="ghost" size="sm" disabled={busy} startIcon={<IconRefresh size={ICON_SIZE.sm} />} onClick={() => void refresh(platformId)}>
            {busy ? t('Loading…') : t('Refresh')}
          </Button>
        </Row>
      </Header>

      <Row>
        <Button variant="solid" color="accent" startIcon={<IconUserPlus size={ICON_SIZE.sm} />} onClick={() => openForm('onboard', t('New customer'))}>
          {t('New customer')}
        </Button>
        <Button variant="outline" startIcon={<IconLayoutKanban size={ICON_SIZE.sm} />} onClick={() => seeView('people', targets?.funnelViewId ?? null)}>
          {t('Customer funnel')}
        </Button>
        {targets?.inboxPageId ? (
          <Button variant="outline" startIcon={<IconInbox size={ICON_SIZE.sm} />} onClick={() => void navigate(AppPath.PageLayoutPage, { pageLayoutId: targets.inboxPageId as string })}>
            {t('Inbox')}
          </Button>
        ) : null}
      </Row>

      {data ? (
        <>
          {/* The first day: every block at zero, and nothing said why (#231). */}
          {nothingYet(data) ? (
            <Callout
              variant="info"
              title={t('Nothing is waiting for you yet.')}
              description={t('Your chats and tasks, and the customers of your platforms, will show up here. To start: New customer, or answer a chat nobody has in the Inbox.')}
            />
          ) : null}
          <Grid>
            {(data.canSeeMoney
              ? [monthCard(data), toPayCard(data), setupCard(data), automationsCard(data), teamTasksCard(data), unassignedChatsCard(data), chatsCard(data), tasksCard(data), leadsCard(data), endingCard(data), renewalsCard(data), trialsCard(data), searchCard()]
              : [chatsCard(data), tasksCard(data), teamTasksCard(data), unassignedChatsCard(data), leadsCard(data), endingCard(data), renewalsCard(data), trialsCard(data), searchCard()]
            ).map((card, index) => (card ? <Fragment key={index}>{card}</Fragment> : null))}
          </Grid>
        </>
      ) : (
        <Empty>{t('Loading…')}</Empty>
      )}

      <Row>
        <More onClick={() => setHelp(help === 'how' ? null : 'how')}>{t('How do I…?')}</More>
        <More onClick={() => setHelp(help === 'stages' ? null : 'stages')}>{t('What the stages mean')}</More>
      </Row>
      {help === 'how' ? (
        <Help>
          <p>{t('Sell to someone new: New customer, pick the service and the package, and register the first payment.')}</p>
          <p>{t('Renew: Payment on the customer, in Customers up for renewal or after finding them.')}</p>
          <p>{t('Send a price: Quote on the lead. Put the label "cotizado" in the chat and it happens by itself.')}</p>
          <p>{t('Give up on a lead: Lost, with the reason. If they write again, they come back as a lead.')}</p>
          {data?.canSeeMoney ? (
            <p>{t('Someone leaves: ⌘K → Offboard a member, to pass on their tasks and chats; then remove them in Settings → Members.')}</p>
          ) : null}
        </Help>
      ) : null}
      {help === 'stages' ? (
        <Help>
          {(Object.keys(STAGE_LABELS) as Stage[]).map((stage) => (
            <p key={stage}>
              {stageTag(stage)} {t(STAGE_HELP[stage])}
            </p>
          ))}
        </Help>
      ) : null}
    </Page>
  );
};

export default defineFrontComponent({
  universalIdentifier: HOME_FRONT_COMPONENT,
  name: 'Home',
  description: "Where the day starts: chats waiting, tasks due and the team's, the leads, trials and renewals of their platforms, a search, and the month for the owner.",
  isHeadless: false,
  component: Home,
});
