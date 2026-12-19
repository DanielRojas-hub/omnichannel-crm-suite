import { msg } from 'twenty-sdk/front-component';

import type { Stage } from 'src/logic-functions/handlers/stages';

// The customer's stages as the app's own pages name them, in the viewer's
// language. The field's options carry both languages at once ("Cotizado ·
// Quoted") because Twenty does not translate them; a page the app draws can say
// just one. stage-labels.test.ts keeps both in step through the catalog, and the
// colours are the options'.

type Descriptor = ReturnType<typeof msg>;

export const STAGE_LABELS: Record<Stage, Descriptor> = {
  LEAD: msg('Lead'),
  QUOTED: msg('Quoted'),
  TRIAL: msg('On trial'),
  ACTIVE: msg('Active'),
  RENEWAL: msg('Renewal due'),
  INACTIVE: msg('Inactive'),
  LOST: msg('Lost'),
  BLOCKED: msg('Blocked'),
};

/** What each stage means for whoever serves the customer: the glossary of the Home page. */
export const STAGE_HELP: Record<Stage, Descriptor> = {
  LEAD: msg('Wrote to us; nothing quoted yet.'),
  QUOTED: msg('Got a price: follow up until they decide.'),
  TRIAL: msg('Trying the service for free.'),
  ACTIVE: msg('Paid, and their subscription is live.'),
  RENEWAL: msg('Their subscription ends soon or just ended: offer the renewal.'),
  INACTIVE: msg('Nothing live for a while: win them back when you can.'),
  LOST: msg('Said no, or stopped answering. A new conversation brings them back.'),
  BLOCKED: msg('Not to be served. Only set by hand.'),
};

export const STAGE_COLORS: Record<Stage, 'gray' | 'blue' | 'purple' | 'green' | 'yellow' | 'orange' | 'pink' | 'red'> = {
  LEAD: 'gray',
  QUOTED: 'blue',
  TRIAL: 'purple',
  ACTIVE: 'green',
  RENEWAL: 'yellow',
  INACTIVE: 'orange',
  LOST: 'pink',
  BLOCKED: 'red',
};
