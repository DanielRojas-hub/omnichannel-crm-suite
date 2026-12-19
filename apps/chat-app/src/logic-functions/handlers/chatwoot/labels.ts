import { CoreApiClient } from 'twenty-client-sdk/core';

import { type ChatwootSession, callChatwoot } from './client';
import { type ChatwootLabelRow, payloadOf, syncLabelCatalog } from './reconcile';

// CREAR EN CHATWOOT LAS ETIQUETAS QUE FALTAN (#282)
//
// El Inicio del dueño sabía qué etiquetas del embudo y de las plataformas
// faltaban en Chatwoot, pero no podía crearlas: aquí solo se leían. Crearlas
// es de administrador en Chatwoot (`label_policy.rb`), así que va con el token
// compartido de la cuenta —el de la integración, que es administrador— y no con
// el de cada miembro, que es `agent`. La ruta que llama a esto ya comprobó que
// quien pulsa tiene el permiso de Aplicaciones.
//
// Escribir una etiqueta es configuración: no le llega nada a nadie.

export type WantedLabel = { title: string; description?: string | null; color?: string | null };

export type CreateLabelsResult = {
  ok: true;
  created: string[];
  /** Ya estaban en Chatwoot: no se tocan. */
  existing: string[];
  /** No valen como título en Chatwoot: no se mandan. */
  invalid: string[];
  failed: { title: string; status: number }[];
};

// La regla de Chatwoot (`lib/regex_helper.rb`, UNICODE_CHARACTER_NUMBER_HYPHEN_UNDERSCORE):
// letras o números, y después letras, números, `_` o `-`; dos caracteres como
// mínimo. Chatwoot además la pasa a minúsculas antes de validar.
const TITLE_RULE = /^[\p{L}\p{N}]+[\p{L}\p{N}_-]+$/u;
const COLOR_RULE = /^#[0-9a-f]{6}$/i;

/** Un título que Chatwoot aceptaría, en minúsculas; `null` si no lo aceptaría. */
export const labelTitle = (title: string): string | null => {
  const clean = title.trim().toLowerCase();

  return TITLE_RULE.test(clean) ? clean : null;
};

/** Pocas a la vez: la llamada viene de un botón, no de una importación. */
export const MAX_LABELS_PER_CALL = 20;

export const createMissingLabels = async (
  session: ChatwootSession,
  wanted: WantedLabel[],
  { mirror = (rows: ChatwootLabelRow[]) => syncLabelCatalog(new CoreApiClient(), rows) }: {
    mirror?: (rows: ChatwootLabelRow[]) => Promise<unknown>;
  } = {},
): Promise<CreateLabelsResult> => {
  const list = async () =>
    payloadOf<ChatwootLabelRow>((await callChatwoot(session.baseUrl, session.token, 'GET', session.account('/labels'))).data);

  const known = new Set((await list()).map((row) => (row.title ?? '').toLowerCase()));
  const result: CreateLabelsResult = { ok: true, created: [], existing: [], invalid: [], failed: [] };
  const seen = new Set<string>();

  for (const label of wanted.slice(0, MAX_LABELS_PER_CALL)) {
    const title = labelTitle(label.title);

    if (title === null) {
      result.invalid.push(label.title);
      continue;
    }
    if (seen.has(title)) continue;

    seen.add(title);

    if (known.has(title)) {
      result.existing.push(title);
      continue;
    }

    const response = await callChatwoot(session.baseUrl, session.token, 'POST', session.account('/labels'), {
      title,
      ...(label.description ? { description: label.description.slice(0, 250) } : {}),
      ...(label.color && COLOR_RULE.test(label.color) ? { color: label.color } : {}),
      show_on_sidebar: true,
    });

    if (response.ok) result.created.push(title);
    else result.failed.push({ title, status: response.status });
  }

  // El espejo, al momento: sin esto, las etiquetas nuevas no se verían en Twenty
  // hasta el barrido de los quince minutos.
  if (result.created.length > 0) await mirror(await list());

  return result;
};
