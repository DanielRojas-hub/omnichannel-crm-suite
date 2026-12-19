// What every move of the funnel answers (`FunnelResult`, handlers/funnel.ts),
// for the workflow editor: the person it looked at, their stage after the call
// and whether it changed.
export const FUNNEL_OUTPUT = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', label: 'Ok' },
    error: { type: 'string', label: 'Error' },
    skipped: { type: 'string', label: 'Skipped because' },
    personId: { type: 'string', label: 'Person id' },
    stage: { type: 'string', label: 'Stage' },
    moved: { type: 'boolean', label: 'Stage changed' },
  },
} as const;
