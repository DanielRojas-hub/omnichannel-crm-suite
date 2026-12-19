import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { CARD_CURRENCY, CARD_SUFFIX } from 'src/constants/money-widgets';

// NINGÚN WIDGET SUMA MONEDAS DISTINTAS (#230)
//
// Un widget que suma un campo de moneda juntaba dólares y euros en una cifra
// sin moneda. Las tarjetas cuentan solo la moneda del negocio y lo dicen; los
// gráficos parten cada barra por moneda. Esta prueba recorre los tableros y
// falla si un widget de dinero nuevo vuelve a sumar sin separar: los campos de
// moneda se leen de las definiciones, no de una lista que se quede atrás.

const SRC = join(import.meta.dirname, '..', '..', 'src');

type Field = { universalIdentifier?: string; type?: string };
type Config = Record<string, unknown> & { filter?: { recordFilters?: Record<string, unknown>[] } };
type Widget = { title?: string; configuration?: Config };
type Tab = { widgets?: Widget[] };

const configOf = async (path: string) => ((await import(path)) as { default: { config: Record<string, unknown> } }).default.config;

const currencyFields = async (): Promise<Set<string>> => {
  const ids = new Set<string>();

  for (const dir of ['objects', 'fields']) {
    for (const file of readdirSync(join(SRC, dir)).filter((name) => name.endsWith('.ts'))) {
      const config = await configOf(join(SRC, dir, file));
      const fields = (config.fields as Field[] | undefined) ?? [config as Field];

      for (const field of fields) if (field.type === 'CURRENCY' && field.universalIdentifier) ids.add(field.universalIdentifier);
    }
  }

  return ids;
};

const dashboards = async (): Promise<{ file: string; widgets: Widget[] }[]> => {
  const dir = join(SRC, 'page-layouts');
  const files = readdirSync(dir).filter((name) => name.startsWith('dashboard'));

  return Promise.all(
    files.map(async (file) => {
      const config = (await configOf(join(dir, file))) as { tabs?: Tab[] };

      return { file, widgets: (config.tabs ?? []).flatMap((tab) => tab.widgets ?? []) };
    }),
  );
};

describe('los widgets de dinero de los tableros', () => {
  test('hay campos de moneda y tableros que revisar', async () => {
    assert.ok((await currencyFields()).size >= 5);
    assert.ok((await dashboards()).length >= 2);
  });

  test('ninguno suma monedas distintas', async () => {
    const money = await currencyFields();
    const offenders: string[] = [];
    let checked = 0;

    for (const { file, widgets } of await dashboards()) {
      for (const widget of widgets) {
        const config = widget.configuration ?? {};
        const field = config.aggregateFieldMetadataUniversalIdentifier as string | undefined;

        if (!field || !money.has(field) || config.aggregateOperation === 'COUNT') continue;

        checked += 1;

        if (config.configurationType === 'AGGREGATE_CHART') {
          const inCurrency = (config.filter?.recordFilters ?? []).some(
            (filter) =>
              filter.fieldMetadataUniversalIdentifier === field &&
              filter.subFieldName === 'currencyCode' &&
              filter.value === JSON.stringify([CARD_CURRENCY]),
          );

          if (!inCurrency || config.suffix !== CARD_SUFFIX) offenders.push(`${file} · ${widget.title}: la tarjeta no se queda en ${CARD_CURRENCY} o no lo dice`);
        } else if (config.secondaryAxisGroupBySubFieldName !== 'currencyCode') {
          offenders.push(`${file} · ${widget.title}: el gráfico no parte por moneda`);
        }
      }
    }

    assert.ok(checked >= 20, `se revisaron ${checked} widgets de dinero`);
    assert.deepEqual(offenders, []);
  });
});
