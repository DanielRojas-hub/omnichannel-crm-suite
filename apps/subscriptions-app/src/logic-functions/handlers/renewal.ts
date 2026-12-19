// Which subscription a customer up for renewal renews: the live one that
// expires first, else the one that lapsed last. Trials are never renewed.
// Home uses it on the server for its renewals and in the page for a customer
// found by name (handlers/home.ts, src/ui/home-api.ts).

export type RenewalCandidate = { id: string; status: string | null; expiresAt: string | null };

export const subscriptionToRenew = (subscriptions: RenewalCandidate[]): { id: string; expiresAt: string | null; expired: boolean } | null => {
  const live = subscriptions
    .filter((row) => row.status === 'ACTIVE')
    .sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999'))[0];

  if (live) return { id: live.id, expiresAt: live.expiresAt, expired: false };

  const lapsed = subscriptions
    .filter((row) => row.status === 'EXPIRED')
    .sort((a, b) => (b.expiresAt ?? '').localeCompare(a.expiresAt ?? ''))[0];

  return lapsed ? { id: lapsed.id, expiresAt: lapsed.expiresAt, expired: true } : null;
};
