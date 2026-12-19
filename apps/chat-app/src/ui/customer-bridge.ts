// De la bandeja al cliente (plan de mejoras, PR12): el chip con la etapa del
// cliente en la cabecera del hilo. Sin Subscriptions no hay etapa, y no sale.
//
// Hasta el 2026-09-26 también estaba aquí el botón «Cliente» / «Nuevo cliente»
// de la cabecera, que abría el panel de Subscriptions: el dueño lo quiso fuera,
// y lo que ofrecía vive ahora en la ficha de la conversación.
//
// Las etapas son las de Subscriptions (su handlers/stages.ts): el valor es el
// contrato entre las dos apps. Sus nombres van con contexto propio en el
// catálogo, porque «Active» de una etapa no es «Activa» de una bandeja.

type StageColor = 'gray' | 'blue' | 'purple' | 'green' | 'yellow' | 'orange' | 'pink' | 'red';

/**
 * The stages of Subscriptions and the colour of each one's option there. Their
 * names live in the inbox component, with their own context in the catalog:
 * the SDK's extractor reads a `{ message, context }` only in a component file,
 * and scripts/translations-ui.mjs only plain strings.
 */
const STAGE_COLORS: Record<string, StageColor> = {
  LEAD: 'gray',
  QUOTED: 'blue',
  TRIAL: 'purple',
  ACTIVE: 'green',
  RENEWAL: 'yellow',
  INACTIVE: 'orange',
  LOST: 'pink',
  BLOCKED: 'red',
};

/** The colour of a stage; none for a person with no stage, or one the inbox does not know. */
export const stageColor = (value: string | null | undefined): StageColor | null =>
  value && Object.prototype.hasOwnProperty.call(STAGE_COLORS, value) ? STAGE_COLORS[value] : null;
