// The customer funnel, on the person: which stage an event leads to.
//
// One funnel for the whole life of a customer, in `person.customerStatus`:
//
//   LEAD → QUOTED → TRIAL → ACTIVE → RENEWAL → INACTIVE
//
// plus LOST (a lead that went nowhere) and BLOCKED (not to sell to again),
// hidden from the kanban. Pure: the functions that react to a conversation, a
// label, a form, a payment or a sweep ask here where the person goes, and
// write it themselves.
//
// THE RULES, in the words of the plan (2026-09-23)
//   · A conversation opens a lead; a lost lead only comes back with a new one.
//   · A quote or a trial label moves a prospect, never a customer: labels
//     never touch ACTIVE, RENEWAL nor BLOCKED.
//   · Lost is for prospects only (LEAD, QUOTED, TRIAL).
//   · A free payment is a trial; a paid one makes a customer, from anywhere
//     but BLOCKED. A customer up for renewal stays there while another paid
//     subscription of theirs is still due.
//   · A subscription about to expire or expired puts the customer up for
//     renewal; nothing live after the grace days makes them inactive.
//   · BLOCKED is set and lifted by hand only: no event enters or leaves it.
//   · By hand, anything goes (`sync-person-stage` only dates the change).

export const STAGES = ['LEAD', 'QUOTED', 'TRIAL', 'ACTIVE', 'RENEWAL', 'INACTIVE', 'LOST', 'BLOCKED'] as const;

export type Stage = (typeof STAGES)[number];

/** The stages the kanban leaves out, as columns hidden by default. */
export const HIDDEN_STAGES: readonly Stage[] = ['LOST', 'BLOCKED'];

/** Still being won: the "Leads" list. */
export const PROSPECT_STAGES: readonly Stage[] = ['LEAD', 'QUOTED', 'TRIAL'];

/** Has paid at some point and is not lost or blocked: the "Customers" list. */
export const CUSTOMER_STAGES: readonly Stage[] = ['ACTIVE', 'RENEWAL', 'INACTIVE'];

/** Why a lead was lost: the options of `person.lostReason`, the same the "Mark lost" form offers. */
export const LOST_REASONS = ['PRICE', 'NO_RESPONSE', 'COMPETITOR', 'OTHER'] as const;

export type LostReason = (typeof LOST_REASONS)[number];

/** A reason as the forms and the old cards write it ("no response", "NO_RESPONSE"), or null. */
export const asLostReason = (value: unknown): LostReason | null =>
  typeof value === 'string' ? (LOST_REASONS.find((reason) => reason === value.trim().toUpperCase().replace(/ /g, '_')) ?? null) : null;

export type StageEvent =
  /** A conversation was opened or linked to the person. */
  | { kind: 'conversation'; isNew: boolean }
  /** The `cotizado` label or the "Quote sent" form. */
  | { kind: 'quote' }
  /** The `prueba` label. */
  | { kind: 'trial' }
  /** The `perdido` label, the "Mark lost" form, or a lead left standing twice the follow-up delay. */
  | { kind: 'lost' }
  /** A payment was applied. `renewalStillDue`: another paid subscription of theirs is still up for renewal. */
  | { kind: 'payment'; amountMicros: number; renewalStillDue?: boolean }
  /** A paid subscription is about to expire. */
  | { kind: 'expiring' }
  /** A paid subscription expired. */
  | { kind: 'expired' }
  /** The grace days went by with nothing live. */
  | { kind: 'lapsed' };

export const asStage = (value: unknown): Stage | null =>
  typeof value === 'string' && (STAGES as readonly string[]).includes(value) ? (value as Stage) : null;

/**
 * Who a quote, a trial label or a free payment moves: someone still being won,
 * a former customer coming back (INACTIVE) or a lost lead trying again. Never a
 * live customer, nor a blocked one.
 */
const WINNABLE: readonly (Stage | null)[] = [null, 'LEAD', 'QUOTED', 'TRIAL', 'INACTIVE', 'LOST'];

/**
 * The stage a person goes to after `event`. The same stage when the event
 * does not move them; `null` only for a person without a stage that the event
 * does not concern.
 */
export const nextStage = (current: Stage | null, event: StageEvent): Stage | null => {
  if (current === 'BLOCKED') return current;

  switch (event.kind) {
    case 'conversation':
      if (current === null || current === 'LEAD') return 'LEAD';
      if (current === 'LOST' && event.isNew) return 'LEAD';

      return current;

    case 'quote':
      return WINNABLE.includes(current) ? 'QUOTED' : current;

    case 'trial':
      return WINNABLE.includes(current) ? 'TRIAL' : current;

    case 'lost':
      return current !== null && PROSPECT_STAGES.includes(current) ? 'LOST' : current;

    case 'payment':
      if (event.amountMicros <= 0) return WINNABLE.includes(current) ? 'TRIAL' : current;
      if (current === 'RENEWAL' && event.renewalStillDue) return current;

      return 'ACTIVE';

    case 'expiring':
      return current === 'ACTIVE' ? 'RENEWAL' : current;

    case 'expired':
      return current === 'ACTIVE' || current === 'RENEWAL' ? 'RENEWAL' : current;

    case 'lapsed':
      return current === 'ACTIVE' || current === 'RENEWAL' ? 'INACTIVE' : current;
  }
};

/**
 * Whether a person update needs `stageChangedAt`: the stage changed and the
 * date did not come with it. The funnel writes both together; a hand on the
 * kanban or the record writes only the stage.
 */
export const needsStageDate = (updatedFields: readonly string[] | undefined): boolean =>
  !!updatedFields && updatedFields.includes('customerStatus') && !updatedFields.includes('stageChangedAt');
