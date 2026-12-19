import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineSettingsFrontComponent } from 'twenty-sdk/define';
import { msg, useTranslate } from 'twenty-sdk/front-component';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Callout, Section } from 'twenty-ui/components';
import { IconDatabase, IconPlayerPlay, IconRefresh, IconRotate } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';

import { SETTINGS_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { Hint, Muted, Select } from 'src/ui/fields';
import { automationName, automationPurpose } from 'src/ui/automation-names';
import { routeMessageOf } from 'src/ui/forms-logic';
import { sayRoute } from 'src/ui/route-messages';
import {
  SettingsActions,
  SettingsColumn,
  SettingsField,
  SettingsFields,
  SettingsList,
  type SettingsRow,
} from 'src/ui/settings-kit';
import { SectionHeader } from 'src/ui/section-header';
import { styled } from 'src/ui/styled';
import { T } from 'src/ui/tokens';

// Settings → Applications → Subscriptions.
//
// Two things an owner does once: install the recommended workflows, and load
// the sample price lists. Both are buttons here because neither can run by
// itself — a workflow needs a person behind the token to be created, and
// sample data is something to ask for, not to receive.
//
// The shape is Twenty's, not ours: a single 760px column of `Section`s, each
// opened by an `H2Title` with its description, lists as `Card` rows, statuses as
// `Tag`s and results as `Callout`s — the same pieces any Settings page of Twenty
// is built from. See src/ui/settings-kit.tsx for the one piece twenty-ui does
// not publish (the list row) and where it was copied from.
//
// Tokens by CSS variable name and styled-components, never inline styles: the
// traps are documented in src/ui/tokens.ts and styled.ts.

type Status = {
  key: string;
  name: string;
  purpose: string;
  /** It writes to the customer: its purpose says so (#237). */
  talks?: boolean;
  status: 'active' | 'draft' | 'inactive' | 'missing' | 'created' | 'failed' | 'removed' | 'kept';
  workflowId: string | null;
  error?: string;
  /** Set when the installer leaves it alone: today, a workflow with a loop (#139). */
  note?: string;
};

// The names and purposes of the workflows live in src/ui/automation-names.ts.
// The SDK's extractor reads only the files that define components, not what
// they import, so they are named here too, to reach the catalog;
// automation-names.test.ts keeps both lists equal.
export const AUTOMATION_WORDS_FOR_THE_CATALOG = [
  msg('Payment received'),
  msg('Subscription expiring soon'),
  msg('Subscription expired'),
  msg('Trial started'),
  msg('Trial ended'),
  msg('Trial ending'),
  msg('Welcome new customer'),
  msg('Lead from chat'),
  msg('Lead from chat (new conversation)'),
  msg('Chat labels move the funnel'),
  msg('Payment moves the funnel'),
  msg('Stale leads'),
  msg('Churn'),
  msg('Commissions to pay'),
  msg('A confirmed payment extends the subscription and earns the team its commission.'),
  msg('It also tells the customer.'),
  msg('Every morning, the customers whose subscription expires in the next few days are put up for renewal.'),
  msg('It also reminds them.'),
  msg('When a paid subscription lapses (the sweep runs every five minutes), its customer stays up for renewal and the team of their platform gets a task to win them back.'),
  msg('It also tells the customer how to come back.'),
  msg('A free trial was activated: tell the customer how long it lasts and how to buy.'),
  msg('When a free trial runs out, offer the customer a package.'),
  msg('Every five minutes, warn the customers whose free trial ends within the next minutes, once.'),
  msg('The first paid payment turns a lead into a customer, and the customer gets a welcome message.'),
  msg('A conversation from someone who is not a customer yet makes them a lead, with the platform the chat names.'),
  msg('The same, for conversations that arrive already linked to a person.'),
  msg('The agent tags the conversation in Chatwoot (cotizado, prueba, perdido) and the customer moves in the funnel without opening the CRM.'),
  msg('An applied payment makes its customer Active, or puts a lead on trial when it was free.'),
  msg('Every morning: a follow-up task for the leads nobody moved, and lost after twice the wait.'),
  msg('Every morning: customers with nothing live past the grace period become inactive.'),
  msg('The first of every month: a task per team with commissions pending.'),
];

type DashboardStatus = {
  key: string;
  title: string;
  purpose: string;
  status: 'present' | 'created' | 'missing' | 'failed' | 'skipped';
  error?: string;
};

type Automations = {
  ok: boolean;
  error?: string;
  chatInstalled?: boolean;
  choices?: { inboxId: string | null; paymentTemplateId: string | null; reminderTemplateId: string | null };
  workflows?: Status[];
  dashboards?: DashboardStatus[];
  /** Members with no Employee record; null when they could not be read. */
  membersWithoutEmployee?: { id: string; name: string; email: string | null }[] | null;
};

type Option = { id: string; label: string };

// El estado de cada automatización, con los colores de `Tag` de Twenty en vez de
// una píldora nuestra: verde lo que está puesto, amarillo lo que necesita
// atención, gris lo que no está.
const TAG_COLOR = { ok: 'green', warn: 'yellow', off: 'gray' } as const;

/** Un aviso al pie de una sección: lo que salió de pulsar el botón. */
const Result = styled.div`
  margin-top: ${T.space(3)};
`;

const toneOf = (status: Status['status'] | DashboardStatus['status']): 'ok' | 'warn' | 'off' =>
  status === 'active' || status === 'created' || status === 'present'
    ? 'ok'
    : status === 'missing' || status === 'removed' || status === 'skipped'
      ? 'off'
      : 'warn';

const rows = <T,>(body: unknown): T[] => {
  const data = (body as { data?: Record<string, unknown> } | undefined)?.data;

  if (!data) return [];

  const first = Object.values(data)[0];

  return Array.isArray(first) ? (first as T[]) : [];
};

const SettingsPanel = () => {
  const { t } = useTranslate();
  const [automations, setAutomations] = useState<Automations | null>(null);
  const [inboxes, setInboxes] = useState<Option[]>([]);
  const [templates, setTemplates] = useState<Option[]>([]);
  const [inboxId, setInboxId] = useState('');
  const [paymentTemplateId, setPaymentTemplateId] = useState('');
  const [reminderTemplateId, setReminderTemplateId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [seed, setSeed] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [confirmReinstall, setConfirmReinstall] = useState(false);
  const [maintenance, setMaintenance] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  // Why a button failed, in the viewer's language when the route sent a code
  // (handlers/messages.ts), else its own text, else what the page says.
  const refusalText = (result: { error?: string; errorMessage?: unknown }, fallback: string): string =>
    sayRoute(t, routeMessageOf(result.errorMessage), result.error ?? null) ?? fallback;

  const client = useCallback(() => new RestApiClient(), []);

  const refresh = useCallback(async () => {
    const result = (await client().post('/s/subscriptions/automations', { action: 'status' })) as Automations;

    setAutomations(result);
    // What the installed workflows send with today, so Install and Reinstall
    // keep it unless the owner changes the selects.
    setInboxId(result.choices?.inboxId ?? '');
    setPaymentTemplateId(result.choices?.paymentTemplateId ?? '');
    setReminderTemplateId(result.choices?.reminderTemplateId ?? '');

    if (result.chatInstalled) {
      // Chat catalogues, by REST: the typed client of this app does not know
      // the Chat objects, and this is the only place that needs them.
      try {
        const [inboxRows, templateRows] = await Promise.all([
          client().get('/rest/chatInboxes?limit=50'),
          client().get('/rest/chatWhatsappTemplates?limit=100'),
        ]);

        setInboxes(
          rows<{ id: string; name: string; channelType: string; isActive: boolean }>(inboxRows)
            .filter((row) => row.isActive !== false)
            .map((row) => ({ id: row.id, label: `${row.name} · ${row.channelType}` })),
        );
        setTemplates(
          rows<{ id: string; name: string; language: string; status: string; variableCount: number | null }>(templateRows)
            .filter((row) => row.status === 'APPROVED')
            .map((row) => ({ id: row.id, label: `${row.name} (${row.language}) · ${row.variableCount ?? 0} var.` })),
        );
      } catch {
        setInboxes([]);
        setTemplates([]);
      }
    }
  }, [client]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const install = async (action: 'install' | 'reinstall' = 'install') => {
    setBusy(true);
    setMessage(null);
    setConfirmReinstall(false);
    try {
      const result = (await client().post('/s/subscriptions/automations', {
        action,
        inboxId: inboxId || null,
        paymentTemplateId: paymentTemplateId || null,
        reminderTemplateId: reminderTemplateId || null,
      })) as Automations;

      if (result.ok === false) {
        setMessage({ kind: 'bad', text: refusalText(result, t('The automations could not be installed.')) });

        return;
      }

      // The install report does not read the team again: keep what the panel
      // knew, or the Team setup card would read "could not be read".
      setAutomations((current) =>
        result.membersWithoutEmployee === undefined ? { ...result, membersWithoutEmployee: current?.membersWithoutEmployee } : result,
      );

      const created = (result.workflows ?? []).filter((row) => row.status === 'created').length;
      const failed = (result.workflows ?? []).filter((row) => row.status === 'failed');

      setMessage(
        failed.length > 0
          ? { kind: 'bad', text: failed.map((row) => `${row.name}: ${row.error ?? ''}`).join(' · ') }
          : {
              kind: 'ok',
              text: t('{count} workflow(s) and {dashboards} dashboard(s) created. Open Workflows or Dashboards to see and edit them.', {
                count: created,
                dashboards: (result.dashboards ?? []).filter((row) => row.status === 'created').length,
              }),
            },
      );
    } finally {
      setBusy(false);
    }
  };

  // Without touching a workflow: the fields on the standard pages, the note on
  // each chat label, and the customer views per platform — named in Spanish
  // whoever presses (#240). After an update that did not change the catalog,
  // Install is disabled (nothing is missing) and Reinstall would rebuild every
  // workflow for nothing.
  const arrange = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = (await client().post('/s/subscriptions/automations', { action: 'arrange' })) as {
        ok?: boolean;
        error?: string;
        layouts?: { moved: number; hidden: number };
        labels?: { noted: number };
        views?: { created: number; skipped: number };
      };
      const changes = (result.layouts?.moved ?? 0) + (result.layouts?.hidden ?? 0) + (result.labels?.noted ?? 0);
      const created = result.views?.created ?? 0;
      const skipped = result.views?.skipped ?? 0;
      const parts = [
        changes + created > 0 ? t('Pages arranged: {count} change(s).', { count: changes + created }) : t('The pages were already in place.'),
        ...(created > 0 ? [t('{count} new view(s) per platform, next to Customers and Customer funnel.', { count: created })] : []),
        ...(skipped > 0 ? [t('{count} view(s) per platform could not be created.', { count: skipped })] : []),
      ];

      setMessage(
        result.ok === false
          ? { kind: 'bad', text: refusalText(result, t('The pages could not be arranged.')) }
          : { kind: skipped > 0 ? 'bad' : 'ok', text: parts.join(' ') },
      );
    } catch {
      setMessage({ kind: 'bad', text: t('The pages could not be arranged.') });
    } finally {
      setBusy(false);
    }
  };

  // Maintenance after an update: fills what older records lack. Idempotent,
  // and never changes a status — the owner decides those.
  const backfillMethods = async () => {
    setBusy(true);
    setMaintenance(null);
    try {
      const result = (await client().post('/s/subscriptions/automations', { action: 'backfill-commission-methods' })) as {
        ok?: boolean;
        error?: string;
        updated?: number;
        withoutMethod?: number;
        remaining?: number;
      };

      setMaintenance(
        result.ok === false
          ? { kind: 'bad', text: refusalText(result, t('The commissions could not be updated.')) }
          : {
              kind: 'ok',
              text: t('{updated} commission(s) now show their payment method; {withoutMethod} come from a payment without a method; {remaining} left for another press.', {
                updated: result.updated ?? 0,
                withoutMethod: result.withoutMethod ?? 0,
                remaining: result.remaining ?? 0,
              }),
            },
      );
    } catch {
      setMaintenance({ kind: 'bad', text: t('The commissions could not be updated.') });
    } finally {
      setBusy(false);
    }
  };

  // Once, after the funnel moved to the customers and before Opportunity is
  // deactivated: what the cards knew goes to their people (handlers/migrate-funnel.ts).
  const migrateFunnelNow = async () => {
    setBusy(true);
    setMaintenance(null);
    try {
      const result = (await client().post('/s/subscriptions/automations', { action: 'migrate-funnel' })) as {
        ok?: boolean;
        error?: string;
        people?: number;
        changed?: number;
        unchanged?: number;
        conflicts?: string[];
      };
      const conflicts = result.conflicts ?? [];

      setMaintenance(
        result.ok === false
          ? { kind: 'bad', text: refusalText(result, t('The funnel could not be moved.')) }
          : {
              kind: 'ok',
              text: [
                t('{changed} customer(s) updated and {unchanged} already in place, out of {people} with opportunities.', {
                  changed: result.changed ?? 0,
                  unchanged: result.unchanged ?? 0,
                  people: result.people ?? 0,
                }),
                conflicts.length > 0 ? t('To look at by hand: {list}.', { list: conflicts.slice(0, 10).join('; ') }) : '',
              ]
                .filter((part) => part !== '')
                .join(' '),
            },
      );
    } catch {
      setMaintenance({ kind: 'bad', text: t('The funnel could not be moved.') });
    } finally {
      setBusy(false);
    }
  };

  // Once after #237: what the app wrote in English before — its open tasks, the
  // packages it named — renamed in Spanish (handlers/translate-data.ts).
  const translateDataNow = async () => {
    setBusy(true);
    setMaintenance(null);
    try {
      const result = (await client().post('/s/subscriptions/automations', { action: 'translate-data' })) as {
        ok?: boolean;
        error?: string;
        tasks?: number;
        packages?: number;
      };

      setMaintenance(
        result.ok === false
          ? { kind: 'bad', text: refusalText(result, t('The older data could not be renamed.')) }
          : {
              kind: 'ok',
              text: t('{tasks} open task(s) and {packages} package(s) renamed in Spanish.', { tasks: result.tasks ?? 0, packages: result.packages ?? 0 }),
            },
      );
    } catch {
      setMaintenance({ kind: 'bad', text: t('The older data could not be renamed.') });
    } finally {
      setBusy(false);
    }
  };

  // Once after #292: the login, password and notes move from each subscription
  // to its own access record, which no workflow run copies (handlers/access.ts).
  const moveAccessNow = async () => {
    setBusy(true);
    setMaintenance(null);
    try {
      const result = (await client().post('/s/subscriptions/automations', { action: 'move-access' })) as {
        ok?: boolean;
        error?: string;
        created?: number;
        filled?: number;
        conflicts?: number;
        inTrash?: number;
        failed?: number;
      };

      setMaintenance(
        result.ok === false
          ? { kind: 'bad', text: refusalText(result, t('The accesses could not be moved.')) }
          : {
              kind: (result.failed ?? 0) > 0 || (result.inTrash ?? 0) > 0 ? 'bad' : 'ok',
              text: t(
                'Accesses moved: {created} created and {filled} completed. Kept the access where it disagreed with the old value: {conflicts}. Left as they were, with their access in the trash: {inTrash}. Not emptied because the access did not read back: {failed}.',
                {
                  created: result.created ?? 0,
                  filled: result.filled ?? 0,
                  conflicts: result.conflicts ?? 0,
                  inTrash: result.inTrash ?? 0,
                  failed: result.failed ?? 0,
                },
              ),
            },
      );
    } catch {
      setMaintenance({ kind: 'bad', text: t('The accesses could not be moved.') });
    } finally {
      setBusy(false);
    }
  };

  const backfillMoneyNow = async () => {
    setBusy(true);
    setMaintenance(null);
    try {
      const result = (await client().post('/s/subscriptions/automations', { action: 'backfill-money' })) as {
        ok?: boolean;
        error?: string;
        payments?: number;
        commissions?: number;
        customers?: number;
        seen?: number;
      };

      setMaintenance(
        result.ok === false
          ? { kind: 'bad', text: refusalText(result, t('The payments could not be updated.')) }
          : {
              kind: 'ok',
              text: t('{payments} payment(s), {commissions} commission(s) and {customers} customer total(s) updated, out of {seen} payment(s) looked at.', {
                payments: result.payments ?? 0,
                commissions: result.commissions ?? 0,
                customers: result.customers ?? 0,
                seen: result.seen ?? 0,
              }),
            },
      );
    } catch {
      setMaintenance({ kind: 'bad', text: t('The payments could not be updated.') });
    } finally {
      setBusy(false);
    }
  };

  const loadSamples = async () => {
    setBusy(true);
    setSeed(null);
    try {
      const result = (await client().post('/s/subscriptions/seed-examples', {})) as {
        ok?: boolean;
        error?: string;
        created?: Record<string, number>;
        found?: Record<string, number>;
      };

      setSeed(
        result.ok === false
          ? { kind: 'bad', text: refusalText(result, t('The sample data could not be loaded.')) }
          : {
              kind: 'ok',
              text: t('Created {platforms} platform(s), {services} service(s), {plans} plan(s), {packages} package(s). Already there: {found}.', {
                platforms: result.created?.platforms ?? 0,
                services: result.created?.services ?? 0,
                plans: result.created?.plans ?? 0,
                packages: result.created?.packages ?? 0,
                found: Object.values(result.found ?? {}).reduce((a, b) => a + b, 0),
              }),
            },
      );
    } finally {
      setBusy(false);
    }
  };

  // What a button did: «Done» or «It did not work» on the title, which Twenty
  // draws on one line and cuts, and what happened under it, where it wraps (#262).
  const resultCallout = (result: { kind: 'ok' | 'bad'; text: string }) => (
    <Callout
      variant={result.kind === 'ok' ? 'success' : 'error'}
      title={result.kind === 'ok' ? t('Done') : t('It did not work')}
      description={result.text}
    />
  );

  const statusLabel = (status: Status['status'] | DashboardStatus['status']): string =>
    ({
      active: t('Active'),
      created: t('Created'),
      present: t('Installed'),
      removed: t('Removed'),
      kept: t('Kept'),
      draft: t('Draft'),
      inactive: t('Inactive'),
      missing: t('Not installed'),
      failed: t('Failed'),
      skipped: t('Needs Chat'),
    })[status];

  const workflows = automations?.workflows ?? [];
  const dashboards = automations?.dashboards ?? [];
  const missing =
    workflows.filter((row) => row.status === 'missing').length + dashboards.filter((row) => row.status === 'missing').length;

  const automationRows: SettingsRow[] = [
    ...workflows.map((row) => {
      // Named and described by their key, in this panel's language (#237): the
      // server's are English data. The note is a fixed English sentence; its
      // meaning is said here too.
      const purpose = automationPurpose(t, row.key, row.talks === true, row.purpose);

      return {
        key: row.key,
        label: automationName(t, row.key, row.name.replace(/^Subscriptions · /, '')),
        description:
          row.error ??
          (row.note
            ? t('{purpose} Install and Reinstall leave it as it is: this version of Twenty cannot rebuild a workflow with a loop (#139).', { purpose })
            : purpose),
        right: <Tag color={TAG_COLOR[toneOf(row.status)]} preventShrink>{statusLabel(row.status)}</Tag>,
      };
    }),
    ...dashboards.map((row) => ({
      key: row.key,
      label: row.title.replace(/^Subscriptions · /, ''),
      description: row.error ?? row.purpose,
      right: <Tag color={TAG_COLOR[toneOf(row.status)]} preventShrink>{statusLabel(row.status)}</Tag>,
    })),
  ];

  const memberRows: SettingsRow[] = (automations?.membersWithoutEmployee ?? []).map((member) => ({
    key: member.id,
    label: member.name,
    description: member.email ?? undefined,
    right: <Tag color="yellow" preventShrink>{t('No employee')}</Tag>,
  }));

  return (
    <SettingsColumn>
      <Section.Root>
        <SectionHeader
          title={t('Automations')}
          description={t(
            'The workflows that run the business: a payment extends the subscription and earns the commission, and the daily sweeps keep the funnel moving. The customer is told only when an inbox or a template is chosen below; without them, the workflows that only tell are not created. The scheduled ones run at their hour in the zone of the Time zone variable. Twenty cannot ship them inside an app, so this button creates them in your workspace. Once created they are yours: open Workflows to change texts, schedules or steps. The same button puts the app dashboards in Dashboards; the attention one needs the Chat app. In the WhatsApp templates below, named variables are filled by meaning and numbered ones in the order they are listed.',
          )}
        />

        {automations === null ? (
          <Muted>{t('Loading…')}</Muted>
        ) : automations.ok === false ? (
          <Callout variant="error" title={t('The automations could not be read')} description={automations.error ?? ''} />
        ) : (
          <SettingsList rows={automationRows} />
        )}

        {automations?.chatInstalled ? (
          <SettingsFields>
            <SettingsField label={t('Inbox for text notifications')} hint={<Hint>{t('Telegram, or WhatsApp inside the 24-hour window.')}</Hint>}>
              <Select value={inboxId} disabled={busy} onChange={(event) => setInboxId(event.target.value)}>
                <option value="">{t('— none: skip text notifications —')}</option>
                {inboxes.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </SettingsField>
            <SettingsField label={t('WhatsApp template: payment received')} hint={<Hint>{t('Variables: customer_name, amount, service_name, paid_until.')}</Hint>}>
              <Select value={paymentTemplateId} disabled={busy} onChange={(event) => setPaymentTemplateId(event.target.value)}>
                <option value="">{t('— none: use a text message —')}</option>
                {templates.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </SettingsField>
            <SettingsField label={t('WhatsApp template: expiry reminder')} hint={<Hint>{t('Variables: customer_name, service_name, paid_until, days_left.')}</Hint>}>
              <Select value={reminderTemplateId} disabled={busy} onChange={(event) => setReminderTemplateId(event.target.value)}>
                <option value="">{t('— none: use a text message —')}</option>
                {templates.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </SettingsField>
          </SettingsFields>
        ) : automations?.ok ? (
          <Callout
            variant="info"
            title={t('The Chat app is not installed')}
            description={t('The workflows will run without notifications. Install it and come back to add them.')}
          />
        ) : null}

        <SettingsActions>
          <Button
            startIcon={<IconPlayerPlay />}
            variant="solid"
            color="accent"
            disabled={busy || automations === null || missing === 0}
            onClick={() => install('install')}>{busy ? t('Working…') : missing > 0 ? t('Install automations') : t('Everything is installed')}</Button>
          <Button
  startIcon={<IconRefresh />}   variant="outline" disabled={busy} onClick={refresh}>{t('Refresh')}</Button>
          <Button  variant="outline" disabled={busy || automations?.ok !== true} onClick={arrange}>{t('Arrange pages')}</Button>
          {confirmReinstall ? (
            <>
              <Button
                startIcon={<IconRotate />}
                variant="solid"
                color="danger"
                disabled={busy}
                onClick={() => install('reinstall')}>{t('Confirm: delete the workflows and their runs, then recreate them')}</Button>
              <Button  variant="outline" disabled={busy} onClick={() => setConfirmReinstall(false)}>{t('Cancel')}</Button>
            </>
          ) : (
            <Button
              startIcon={<IconRotate />}
              variant="outline"
              disabled={busy || automations?.ok !== true}
              onClick={() => setConfirmReinstall(true)}>{t('Reinstall')}</Button>
          )}
        </SettingsActions>

        {confirmReinstall && (
          <Result>
            <Callout
              variant="warning"
              title={t('Reinstall rebuilds the workflows from scratch')}
              description={t(
                'It deletes the workflows of this list and builds them again from the current catalog: edits made in Workflows and the run history are lost. The ones with a loop stay as they are, because this version of Twenty cannot rebuild them (#139). Use it after updating the app.',
              )}
            />
          </Result>
        )}

        {message !== null && (
          <Result>
            {resultCallout(message)}
          </Result>
        )}
      </Section.Root>

      <Section.Root>
        <SectionHeader
          title={t('Team setup')}
          description={t(
            'Every member who sells needs an Employee record with a team: without it their sales earn no commission, and the owner gets a task to fix it. These members have none yet.',
          )}
        />
        {automations === null ? (
          <Muted>{t('Loading…')}</Muted>
        ) : !automations.membersWithoutEmployee ? (
          <Muted>{t('The members could not be read.')}</Muted>
        ) : memberRows.length === 0 ? (
          <Muted>{t('Every member has an Employee record.')}</Muted>
        ) : (
          <SettingsList rows={memberRows} />
        )}
      </Section.Root>

      <Section.Root>
        <SectionHeader
          title={t('Maintenance')}
          description={t(
            'One-off fills after an update. Pressing twice is safe: what is already done is skipped, and no status is changed.',
          )}
        />
        <SettingsActions>
          <Button variant="outline" disabled={busy || automations?.ok !== true} onClick={backfillMethods}>
            {t('Copy the payment method to older commissions')}
          </Button>
          <Button variant="outline" disabled={busy || automations?.ok !== true} onClick={backfillMoneyNow}>
            {t('Fill in older payments and customer totals')}
          </Button>
          <Button variant="outline" disabled={busy || automations?.ok !== true} onClick={migrateFunnelNow}>
            {t('Move the funnel to the customers')}
          </Button>
          <Button variant="outline" disabled={busy || automations?.ok !== true} onClick={translateDataNow}>
            {t('Rename older data in Spanish')}
          </Button>
          <Button variant="outline" disabled={busy || automations?.ok !== true} onClick={moveAccessNow}>
            {t('Move the accesses to their own object')}
          </Button>
        </SettingsActions>
        <Hint>
          {t('Commissions registered before the payment-method rule do not show their method yet: the first button copies it from their payment so "Pending by method" can place them, and voids nothing. The second fills in what each older payment left as commission, what the business kept, its platform and its customer, and the totals of each customer, so the charts, the totals and the payments of each customer start from the whole history.')}
        </Hint>
        <Hint>
          {t('The third one is for once, before deactivating Opportunities: each customer takes the stage, platform and quote of their cards. It only moves leads and customers up for renewal, and fills only what is empty.')}
        </Hint>
        <Hint>
          {t('The fourth renames in Spanish what the app wrote in English before: its open tasks («Follow up: …» → «Seguimiento: …») and the packages it named («1 month · $15» → «1 mes · 15 USD»). What somebody wrote, and what is history — closed tasks, payments, commissions —, stays as it is.')}
        </Hint>
        <Hint>
          {t('The fifth one is for once, after updating: it moves the login, password and notes of each subscription to its «Access», and empties the old fields. Twenty kept a copy of them in every workflow run that a subscription or a payment started. Where an access already has a value, it wins. Pressing it again does nothing.')}
        </Hint>
        {maintenance !== null && (
          <Result>
            {resultCallout(maintenance)}
          </Result>
        )}
      </Section.Root>

      <Section.Root>
        <SectionHeader
          title={t('Sample price lists')}
          description={t(
            'Loads two example platforms with their services, plans and packages (MV PLAY by devices, ENLINEA with a standard and a discount list). Nothing is duplicated if you press it twice; delete what you do not want.',
          )}
        />
        <SettingsActions>
          <Button
            startIcon={<IconDatabase />}
            variant="outline"
            disabled={busy}
            onClick={loadSamples}>{busy ? t('Working…') : t('Load sample price lists')}</Button>
        </SettingsActions>
        {seed !== null && (
          <Result>
            {resultCallout(seed)}
          </Result>
        )}
      </Section.Root>
    </SettingsColumn>
  );
};

// WHY THERE IS NO `ThemeProvider` HERE ANY MORE
//
// Because it was not needed and it did harm. Measured on 2026-09-11 with the
// phase 0 probe, with twenty-ui's stylesheet loaded: `Button` comes out
// **identical with and without** the provider — the colour comes from the CSS
// variables the host defines on `:root`, which our sheets reach anyway. The one
// thing the provider changed was the size of icons a component sizes from
// `theme.icon.size.*`: **179px instead of 14**. See
// docs/front-sonda-componentes.md §2.
const SettingsWithStylesheet = () => (
  <>
    <SettingsPanel />
  </>
);

export default defineSettingsFrontComponent({
  universalIdentifier: SETTINGS_FRONT_COMPONENT,
  name: 'Subscriptions settings',
  description: 'Install the recommended workflows and load sample price lists.',
  component: SettingsWithStylesheet,
});
