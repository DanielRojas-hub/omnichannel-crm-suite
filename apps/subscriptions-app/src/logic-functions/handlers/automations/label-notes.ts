// What each chat label does here, written on the label itself (Chat's
// `chatLabel.automation`, shown in its "Available" list), so whoever tags a
// conversation knows what will happen: "cotizado" moves the customer to
// Quoted, "enlinea" gives them the platform ENLINEA (funnel.ts,
// platform-from-chat.ts).
//
// Two languages, like the stages themselves: it is data, which Twenty does
// not translate. Only notes of this app are rewritten or cleared — the ones
// that start with its prefixes —; anything else on a label is left alone.

import { LABEL_EVENTS } from '../funnel';
import { type PlatformRef, matchPlatform } from '../platform-from-chat';

type Gql = <T = unknown>(query: string, variables?: Record<string, unknown>, endpoint?: 'graphql' | 'metadata') => Promise<T>;

const STAGE_PREFIX = 'Etapa · Stage';
const PLATFORM_PREFIX = 'Plataforma · Platform';

/** The stages a label moves a prospect to, as the customer's stage field shows them (stage-options.test.ts keeps them equal). */
export const LABEL_STAGE_TEXT = {
  quote: 'Cotizado · Quoted',
  trial: 'En prueba · On trial',
  lost: 'Perdido · Lost',
} as const;

export type LabelRow = { id: string; title: string | null; automation: string | null };

/** The note of a label, or null when this app does nothing with it. */
export const labelNote = (title: string | null, platforms: PlatformRef[]): string | null => {
  const kind = LABEL_EVENTS[(title ?? '').trim().toLowerCase()];

  // Labels never move a customer who buys: the note says so.
  if (kind) return `${STAGE_PREFIX} → ${LABEL_STAGE_TEXT[kind]} (leads)`;

  const platform = matchPlatform(title, platforms);

  return platform ? `${PLATFORM_PREFIX} → ${platform.code ?? platform.name}` : null;
};

const isOurs = (note: string | null): boolean => !!note && (note.startsWith(STAGE_PREFIX) || note.startsWith(PLATFORM_PREFIX));

/** The labels whose note changes: a new or different one, or one of ours that no longer applies (cleared). */
export type LabelNoteChange = { id: string; automation: string | null };

export const labelNoteChanges = (labels: LabelRow[], platforms: PlatformRef[]): LabelNoteChange[] =>
  labels.flatMap((label): LabelNoteChange[] => {
    const note = labelNote(label.title, platforms);
    const current = label.automation?.trim() || null;

    if (note && note !== current) return [{ id: label.id, automation: note }];
    if (!note && isOurs(current)) return [{ id: label.id, automation: null }];

    return [];
  });

/**
 * Writes the notes, through the raw client: the labels are the Chat app's, and
 * this app installs without it. No Chat, or a Chat older than the field: zero
 * notes, and nothing breaks.
 */
export const noteLabels = async (gql: Gql, platforms: PlatformRef[]): Promise<number> => {
  let labels: LabelRow[];

  try {
    const data = await gql<{ chatLabels: { edges: { node: LabelRow }[] } }>(
      'query { chatLabels(filter: { isActive: { eq: true } }, first: 200) { edges { node { id title automation } } } }',
    );

    labels = data.chatLabels.edges.map((edge) => edge.node);
  } catch {
    return 0;
  }

  const changes = labelNoteChanges(labels, platforms);

  for (const change of changes) {
    await gql('mutation($id: UUID!, $data: ChatLabelUpdateInput!) { updateChatLabel(id: $id, data: $data) { id } }', {
      id: change.id,
      data: { automation: change.automation },
    });
  }

  return changes.length;
};
