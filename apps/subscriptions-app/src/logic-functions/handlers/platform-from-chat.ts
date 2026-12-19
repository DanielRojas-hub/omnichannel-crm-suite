// Where a customer who writes buys, according to the chat: the platform a
// person gets when they have none yet (funnel.ts, openLead and syncLabels).
//
// Two things in the chat say it. A label that names a platform, which the
// agent puts on the conversation ("enlinea"); and the brand of the inbox the
// conversation came in through (Chat's `chatInbox.brand`, typed by the admin
// in Channels). The label wins: it is about this conversation, the inbox about
// all of its conversations.
//
// Both are compared loosely, against the platform's code or its name: case,
// accents, spaces and punctuation aside. Chatwoot labels are lowercase with
// dashes ("mv-play") and whoever types a brand writes what they read ("MV
// PLAY"). A text that fits two platforms says nothing, and neither do two
// labels of different platforms: then the inbox decides.

export type PlatformRef = { id: string; code: string | null; name: string | null };

/** "MV PLAY", "mv-play" and "StreamBox" are the same key: letters and digits, lowercase, without accents. */
export const looseKey = (text: string | null | undefined): string =>
  (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** The platform a text names, by code or by name; none when it names none, or two. */
export const matchPlatform = (text: string | null | undefined, platforms: PlatformRef[]): PlatformRef | null => {
  const key = looseKey(text);

  if (!key) return null;

  const hits = platforms.filter((platform) => looseKey(platform.code) === key || looseKey(platform.name) === key);

  return hits.length === 1 ? hits[0] : null;
};

export const platformFromChat = (
  { labels, brand }: { labels: string[] | null; brand: string | null },
  platforms: PlatformRef[],
): string | null => {
  const named = new Set(
    (labels ?? []).map((label) => matchPlatform(label, platforms)?.id).filter((id): id is string => !!id),
  );

  if (named.size === 1) return [...named][0];

  return matchPlatform(brand, platforms)?.id ?? null;
};
