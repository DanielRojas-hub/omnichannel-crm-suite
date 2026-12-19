import { useCallback, useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId, useTranslate } from 'twenty-sdk/front-component';
import { IconSparkles } from 'twenty-ui/icon';

import { CMD_LABELS_FC } from 'src/constants/universal-identifiers';
import { callOperation, listLabelCatalog } from 'src/ui/chat-api';
import { styled } from 'src/ui/chat-styled';
import { T } from 'src/ui/chat-tokens';
import type { LabelDefinition } from 'src/ui/chat-types';
import { MenuItem, MenuItemSelect } from 'src/ui/menu-item';
import { labelsForMenu, pendingSuggestions, toggleLabel } from 'src/ui/row-menu';

// «Etiquetas» en la ficha de una conversación (plan de mejoras, PR14): el mismo
// selector que el menú «⋯» de la bandeja, a lo ancho del panel lateral. Solo
// ofrece las del catálogo —una errata ya no crea etiquetas en Chatwoot—, las
// sugeridas por la IA primero, con «Aplicar sugerencias», y al lado de cada una
// lo que otra app hace con ella. Cada marca va a Chatwoot con la lista entera
// (`set-labels` reemplaza, no añade), y el espejo la trae de vuelta.

type ConversationRow = { id: string; chatwootConversationId: number | null; labels: string[] | null; suggestedLabels: string[] | null };

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(1)};
  padding: ${T.space(3, 2, 6)};
  color: ${T.font.primary};
  font-size: ${T.font.md};
`;

const Search = styled.input`
  box-sizing: border-box;
  margin: ${T.space(0, 2, 2)};
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusSm};
  background: ${T.background.primary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  padding: ${T.space(2)};
  color-scheme: inherit;
`;

const Note = styled.div<{ $error?: boolean }>`
  padding: ${T.space(1, 2)};
  color: ${({ $error }) => ($error ? T.font.danger : T.font.light)};
  font-size: ${T.font.sm};
`;

const Dot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
`;

const loadConversation = async (id: string): Promise<ConversationRow | null> => {
  const result = await new CoreApiClient().query({
    chatConversations: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: { id: true, chatwootConversationId: true, labels: true, suggestedLabels: true } },
    },
  });

  return ((result as { chatConversations?: { edges?: { node: ConversationRow }[] } }).chatConversations?.edges ?? [])[0]?.node ?? null;
};

const LabelsPicker = () => {
  const { t } = useTranslate();
  const recordId = useRecordId();
  const [conversation, setConversation] = useState<ConversationRow | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [catalog, setCatalog] = useState<LabelDefinition[] | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!recordId) {
      setState('missing');
      return;
    }

    void loadConversation(recordId)
      .then((row) => {
        setConversation(row);
        setState(row ? 'ready' : 'missing');
      })
      .catch(() => setState('missing'));
    void listLabelCatalog().then(setCatalog).catch(() => setCatalog([]));
  }, [recordId]);

  const apply = useCallback(
    async (labels: string[]) => {
      if (!conversation?.chatwootConversationId) return;
      setBusy(true);
      setError(null);

      const result = await callOperation('set-labels', { conversationId: conversation.chatwootConversationId, labels });

      if (result.ok === false) setError(result.error ?? t('The labels could not be changed.'));
      else setConversation({ ...conversation, labels });

      setBusy(false);
    },
    [conversation, t],
  );

  if (state === 'missing') return <Frame><Note>{t('This is not a conversation.')}</Note></Frame>;
  if (state === 'loading' || !conversation || catalog === null) return <Frame><Note>{t('Loading…')}</Note></Frame>;
  if (!conversation.chatwootConversationId) return <Frame><Note>{t('This conversation is not in Chatwoot yet: its labels cannot be changed.')}</Note></Frame>;

  const shown = labelsForMenu(catalog, conversation.labels, query, conversation.suggestedLabels);
  const pending = pendingSuggestions(catalog, conversation.labels, conversation.suggestedLabels);
  const suggested = new Set(conversation.suggestedLabels ?? []);

  return (
    <Frame>
      <Search value={query} placeholder={t('Search labels')} onChange={(event) => setQuery(event.target.value)} />
      {pending.length > 0 ? (
        <MenuItem
          LeftIcon={IconSparkles}
          text={t('Apply suggestions ({count})', { count: pending.length })}
          onClick={() => void apply([...(conversation.labels ?? []), ...pending])}
        />
      ) : null}
      {catalog.length === 0 ? <Note>{t('The account has no labels')}</Note> : null}
      {catalog.length > 0 && shown.length === 0 ? <Note>{t('None with that name')}</Note> : null}
      {shown.map((label) => (
        <MenuItemSelect
          key={label.id}
          text={label.title}
          LeftComponent={label.color ? <Dot $color={label.color} /> : undefined}
          contextualText={label.automation ?? (suggested.has(label.title) ? t('suggested') : undefined)}
          selected={(conversation.labels ?? []).includes(label.title)}
          disabled={busy}
          onClick={() => void apply(toggleLabel(conversation.labels, label.title))}
        />
      ))}
      {error ? <Note $error>{error}</Note> : null}
    </Frame>
  );
};

export default defineFrontComponent({
  universalIdentifier: CMD_LABELS_FC,
  name: 'labels-picker',
  description: 'Puts or removes a conversation’s labels from the catalog, the suggested ones first.',
  isHeadless: false,
  component: LabelsPicker,
});
