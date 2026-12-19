import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { SidePanelPages, type SnackBarVariant, closeSidePanel, enqueueSnackbar, openSidePanelPage, useColorScheme } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components';
import { Button } from 'twenty-ui/primitives/input';

import { Hint, HintWarning } from 'src/ui/fields';
import { type AmountPreview } from 'src/ui/forms-logic';
import { styled } from 'src/ui/styled';
import { T } from 'src/ui/tokens';

// What every agent form shares: the side-panel column, the notice line, the
// buttons and the one way a form ends. Controls come from fields.tsx and the
// rules from forms-logic.ts. Labels come in as props, so every string of a
// form lives in its own file.
//
// The buttons are twenty-ui's `Button` again. They used to be ours because the
// component «showed up as bare text inside the side panel» — which it did, and
// the phase 0 probe found out why: the app was built against a twenty-ui the
// host did not have, so the classes it painted matched no rule at all. Both now
// run the same version (tests/unit/twenty-ui-del-host.test.ts), the rules come
// from the host's own sheet, and these forms press the same button as the rest
// of Twenty.
//
// Plain elements and click handlers, no <form>: the host renders the
// elements, and a native submit would act on the host page.

// Twenty's own side-panel padding, from the `isInSidePanel` branch of
// `SettingsPageContainer.tsx`: spacing[4] around, spacing[8] at the bottom so
// the last control is not flush against the edge. It was 3 and 4 here.
const Frame = styled.div<{ $scheme: 'dark' | 'light' }>`
  display: flex;
  flex-direction: column;
  padding: ${T.space(4, 4, 8)};
  color: ${T.font.primary};
  font-size: ${T.font.md};

  /* Native pickers — select lists, the date calendar — follow the theme. */
  & input,
  & select,
  & textarea {
    box-sizing: border-box;
    color-scheme: ${({ $scheme }) => $scheme};
  }
`;

/**
 * The form in the side-panel column, with the native pickers in the viewer's
 * theme.
 *
 * It goes here and not in each of the five forms because this is the one thing
 * they all mount.
 */
export const FormFrame = ({ children }: { children: ReactNode }) => {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  return (
    <Frame $scheme={scheme}>
      {children}
    </Frame>
  );
};

export const Intro = styled.p`
  margin: 0 0 ${T.space(3)};
  color: ${T.font.light};
  font-size: ${T.font.md};
  line-height: ${T.lineHeight.lg};
`;

/** The record the form acts on, named at the top. */
export const Subject = styled.div`
  margin-bottom: ${T.space(2)};
  font-weight: ${T.font.semiBold};
`;

export const TextArea = styled.textarea`
  width: 100%;
  min-height: 72px;
  resize: vertical;
  padding: ${T.space(1, 2)};
  border-radius: ${T.border.radiusSm};
  border: 1px solid ${T.border.medium};
  background-color: ${T.background.primary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-family: inherit;
`;

/** A way out of a form as a line of underlined text ("Create a new service"), not a button. */
export const TextLink = styled.button`
  display: block;
  border: none;
  background: none;
  padding: 0;
  margin: ${T.space(2)} 0 0;
  text-align: left;
  color: ${T.font.primary};
  font-family: inherit;
  font-size: ${T.font.md};
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
`;

/** A small neutral button inside a row ("Change"). */
export const SmallButton = ({
  title,
  disabled,
  onClick,
}: {
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) => <Button  size="sm" variant="outline" disabled={disabled} onClick={onClick}>{title}</Button>;

/**
 * What a form says above its buttons: a short `title` and the whole message in
 * `detail`, under it. Twenty draws a Callout's title on one line and cuts it
 * with an ellipsis, about forty characters in the side panel, so the message
 * goes where it wraps. Both are required, so that a long message cannot end up
 * in the title again (#262).
 */
export type Notice = { tone: 'error' | 'warning' | 'info'; title: string; detail: string };

// `Callout` from twenty-ui, which is how Twenty says this. It was a box of ours
// with a coloured left edge — the shape Twenty uses nowhere.
const NoticeBox = styled.div`
  margin-bottom: ${T.space(3)};
`;

const NoticeLine = ({ notice }: { notice: Notice | null }) =>
  notice ? (
    <NoticeBox>
      <Callout variant={notice.tone} title={notice.title} description={notice.detail} />
    </NoticeBox>
  ) : null;

/**
 * A form that cannot act on this record, and why: the reason where the fields
 * would go, and no button the route would only refuse (#224). The title is
 * short, as in any notice.
 */
export const Refused = ({ title, detail }: { title: string; detail: string }) => (
  <NoticeBox>
    <Callout variant="error" title={title} description={detail} />
  </NoticeBox>
);

const ActionsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${T.space(2)};
  margin-top: ${T.space(1)};
`;

export const FormActions = ({
  submit,
  cancel,
  busy,
  notice,
  danger = false,
  onSubmit,
  onCancel,
}: {
  submit: string;
  cancel: string;
  busy: boolean;
  /** Right above the buttons: after pressing one, that is where the agent is looking. */
  notice: Notice | null;
  danger?: boolean;
  onSubmit: () => void;
  /** Where Cancel goes: by default the side panel closes (see `leaveForm`). */
  onCancel?: () => void;
}) => (
  <>
    <NoticeLine notice={notice} />
    <ActionsRow>
      <Button
        type="button"
        variant="solid"
        color={danger ? 'danger' : 'accent'}
        disabled={busy}
        onClick={onSubmit}>{submit}</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => (onCancel ? onCancel() : void closeSidePanel())}>{cancel}</Button>
    </ActionsRow>
  </>
);

/**
 * Under an amount field: what will be saved, read the Spanish way, before
 * saving — and a second line when it is far from the package price or cannot
 * be read at all (#220). "1.000" used to be saved as one dollar without a
 * word; now the agent sees "1.000,00 USD" as they type.
 */
export const AmountHint = ({
  preview,
  labels,
}: {
  preview: AmountPreview;
  labels: {
    empty: string;
    unreadable: string;
    reads: (amount: string) => string;
    far: (price: string) => string;
  };
}) => {
  if (preview.kind === 'empty') return <Hint>{labels.empty}</Hint>;
  if (preview.kind === 'unreadable') return <HintWarning>{labels.unreadable}</HintWarning>;

  return (
    <>
      <Hint>{labels.reads(preview.text)}</Hint>
      {preview.far && preview.price !== '' ? <HintWarning>{labels.far(preview.price)}</HintWarning> : null}
    </>
  );
};

/**
 * The busy flag and the notice line. A task that throws leaves its message
 * there under `failedTitle`, and the notice goes as soon as the agent changes
 * what it is about (`watch`: the draft, or whatever the form validates).
 */
export const useFormRun = (failedTitle: string, ...watch: unknown[]) => {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => setNotice(null), watch);

  const run = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await task();
    } catch (caught) {
      setNotice({ tone: 'error', title: failedTitle, detail: caught instanceof Error ? caught.message : String(caught) });
    } finally {
      setBusy(false);
    }
  }, [failedTitle]);

  return { busy, notice, setNotice, run };
};

/** How a form ends: a snackbar, then the panel closed — or whatever `next` opens instead. */
export const finish = async (message: string, variant: SnackBarVariant = 'success', next?: () => Promise<void>) => {
  await enqueueSnackbar({ message, variant });
  await (next ? next() : closeSidePanel());
};

/**
 * Where a form goes when it is done or cancelled (2026-09-26). Opened from a
 * conversation —its commands Quote, Follow up, New service and New payment—, back to that
 * conversation, on its own: the side panel is the agent's workspace, and
 * closing it would drop them out of the chat. Opened anywhere else, the side
 * panel closes, as before.
 */
export const leaveForm = (conversationId: string | null): Promise<void> =>
  conversationId
    ? openSidePanelPage({
        page: SidePanelPages.ViewRecord,
        objectNameSingular: 'chatConversation',
        recordId: conversationId,
        resetNavigationStack: true,
      })
    : closeSidePanel();
