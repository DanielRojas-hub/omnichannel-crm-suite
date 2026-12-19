// Plantillas de WhatsApp: lo que hace falta para rellenarlas y mandarlas, sin
// red y sin SDK.
//
// Vive en `shared/` porque lo usan los dos lados y tienen que decir lo mismo:
// el envío en el servidor (`outbound.ts`) y el selector de la bandeja, que pinta
// la vista previa y decide si el botón de enviar se enciende. Si el navegador
// renderizara la plantilla de una forma y el servidor de otra, el agente vería
// un texto y el cliente recibiría otro. Solo cadenas puras: lo que entra aquí
// acaba en el bundle del front (ver `shared/channel.ts`).

export type TemplateProvider = 'META' | 'TWILIO';

/** `{{1}}`, `{{ nombre }}`: un hueco de la plantilla. Es global: úsese con `replace` o `matchAll`. */
export const VARIABLE = /\{\{\s*([^{}]+?)\s*\}\}/g;

/** `{{1}} … {{2}}` → `['1', '2']`; `{{name}}` → `['name']`. Positional ones sorted by number. */
export const extractVariables = (text: string | null | undefined): string[] => {
  const seen: string[] = [];

  for (const match of (text ?? '').matchAll(VARIABLE)) {
    const name = match[1].trim();

    if (name !== '' && !seen.includes(name)) seen.push(name);
  }

  const allNumeric = seen.length > 0 && seen.every((name) => /^\d+$/.test(name));

  return allNumeric ? seen.sort((a, b) => Number(a) - Number(b)) : seen;
};

export type TemplateForSending = {
  name: string;
  language: string;
  category: string;
  parameterFormat: 'POSITIONAL' | 'NAMED';
  /** Decide la forma de `processed_params`: ver `buildTemplateParams`. */
  provider: TemplateProvider | null;
  bodyText: string;
  variableNames: string[];
  status: string;
  /**
   * Por qué Twenty no puede mandarla —una cabecera con imagen, un botón con
   * variable—, o vacío si puede. Lo calcula la reconciliación (`templates.ts`);
   * una fila espejada antes de que existiera el campo viene vacía.
   */
  sendLimitation?: string | null;
};

/** Lo que Meta admite en un parámetro, tal como lo deja Chatwoot antes de mandarlo. */
const META_PARAMETER_MAX = 1000;

/**
 * El valor tal como le llega al cliente.
 *
 * Para Meta, Chatwoot lo sanea antes de mandarlo (`sanitize_parameter`, en
 * `whatsapp/populate_template_parameters_service.rb`): quita `< > " '` y corta en
 * mil caracteres. Se hace aquí igual para que el `content` que se guarda —y que
 * la bandeja pinta— sea lo que el cliente lee, y para contar como vacío un valor
 * que Meta dejaría vacío. Twilio lo manda tal cual.
 */
export const cleanTemplateValue = (provider: TemplateProvider | null, value: string): string => {
  const trimmed = value.trim();

  if (provider === 'TWILIO') return trimmed;

  return trimmed.replace(/[<>"']/g, '').slice(0, META_PARAMETER_MAX);
};

const valuesByName = (template: TemplateForSending, values: string[]): Map<string, string> =>
  new Map(
    template.variableNames.map((name, index) => [
      name,
      cleanTemplateValue(template.provider, values[index] ?? ''),
    ]),
  );

/**
 * El cuerpo con los huecos rellenos, para que el espejo y la bandeja enseñen lo
 * que salió.
 *
 * Con la misma regex que extrae los huecos, así que `{{ nombre }}` también se
 * sustituye: uno que se quedara sin sustituir lo pasaría Chatwoot por Liquid, que
 * lo deja vacío.
 */
export const renderTemplate = (template: TemplateForSending, values: string[]): string => {
  const byName = valuesByName(template, values);

  return template.bodyText.replace(VARIABLE, (whole, name: string) => byName.get(name.trim()) ?? whole);
};

/**
 * Lo que Chatwoot espera en `template_params`, que **no es igual por proveedor**.
 *
 * Meta (Cloud API y 360dialog) lo quiere por componentes,
 * `processed_params: { body: { … } }`: `Whatsapp::TemplateProcessorService`
 * lee `body` y ordena los posicionales por número.
 *
 * Twilio lo quiere plano, `{ customer_name: … }` o `{ "1": … }`:
 * `Twilio::TemplateProcessorService#process_key_value_params` hace de cada
 * clave de primer nivel una variable de contenido. Anidado bajo `body`, Twilio
 * recibía una sola variable llamada `body` con el hash entero como texto
 * —comprobado ejecutando el procesador sobre un aviso real— y la plantilla
 * salía con sus valores de ejemplo (#77). Plano es también lo que manda la
 * propia UI de Chatwoot (`ContentTemplateParser.vue`).
 *
 * Sin proveedor va anidado, que es lo de siempre: la reconciliación lo pone en
 * toda plantilla viva. El idioma viaja tal cual porque Twilio lo casa exacto, y
 * `content_mode: 'rendered'` porque el `content` ya va sustituido.
 */
export const buildTemplateParams = (template: TemplateForSending, values: string[]) => {
  const byName = Object.fromEntries(valuesByName(template, values));

  return {
    name: template.name,
    language: template.language,
    category: template.category || 'UTILITY',
    content_mode: 'rendered',
    processed_params: template.provider === 'TWILIO' ? byName : { body: byName },
  };
};

/** Los huecos que quedarían vacíos, por nombre. Cuenta después de sanear. */
export const missingTemplateValues = (template: TemplateForSending, values: string[]): string[] => {
  const byName = valuesByName(template, values);

  return template.variableNames.filter((name) => (byName.get(name) ?? '') === '');
};

export const validateTemplateValues = (
  template: TemplateForSending,
  values: string[],
): string | null => {
  if (template.status !== 'APPROVED') return `Template "${template.name}" is ${template.status}, not APPROVED`;

  const missing = missingTemplateValues(template, values);

  if (missing.length > 0) {
    return `Template "${template.name}" needs ${template.variableNames.length} value(s); missing: ${missing.join(', ')}`;
  }

  return null;
};

/**
 * Por qué no se puede mandar, o `null`.
 *
 * Lo mismo para la bandeja que para el paso de workflow: una plantilla con
 * cabecera de imagen no la puede mandar ninguno de los dos, porque ninguno sabe
 * pedir la imagen.
 */
export type TemplateBlock = { code: 'TEMPLATE_NOT_APPROVED' } | { code: 'TEMPLATE_LIMITED'; limitation: string };

export const templateBlocker = (template: Pick<TemplateForSending, 'status' | 'sendLimitation'>): TemplateBlock | null => {
  if (template.status !== 'APPROVED') return { code: 'TEMPLATE_NOT_APPROVED' };

  const limitation = template.sendLimitation?.trim();

  return limitation ? { code: 'TEMPLATE_LIMITED', limitation } : null;
};

/**
 * The reason, in English, for the logs and the workflow step; the composer and
 * the inbox say it in the viewer's language by its code (#194).
 */
export const templateBlockText = (block: TemplateBlock): string =>
  block.code === 'TEMPLATE_NOT_APPROVED' ? 'The template is no longer approved: the provider withdrew it.' : `It cannot be sent from Twenty: ${block.limitation}.`;

/**
 * `{{` o `{%` en un valor.
 *
 * Chatwoot pasa el `content` y cada valor de `processed_params` por Liquid antes
 * de guardar (`models/concerns/liquidable.rb`): `{{x}}` llegaría vacío, y
 * `{{contact.name}}` cambiaría el texto después de la vista previa.
 */
export const hasLiquid = (value: string): boolean => /\{\{|\{%/.test(value);
