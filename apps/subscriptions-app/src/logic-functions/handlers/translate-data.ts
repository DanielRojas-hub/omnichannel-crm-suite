import { asDurationUnit } from './dates';
import { legacyPackageName } from './legacy-names';
import { readMoney } from './money';
import { packageName } from './names';
import { type Client } from './records';
import { inSpanish } from './tasks';

// OLDER DATA, IN SPANISH (#237)
//
// The app wrote its data in English until #237: «Follow up: Ana», «1 month ·
// $15 · Discount». What it writes now is Spanish; this renames what it wrote
// before, where it still matters:
//   · the open tasks the app left — Twenty records who wrote each one, and a
//     task a person wrote is theirs, whatever its title;
//   · the packages whose name is exactly the one the app gave them — a name
//     somebody chose stays.
// Closed tasks, payments and commissions keep their names: they are history.
// Pressing twice is safe: what is Spanish already is not touched.

type TaskRow = { id: string; title: string | null; createdBy?: { source?: string | null } | null };

type PackageRow = {
  id: string;
  name: string | null;
  duration: number | null;
  durationUnit: string | null;
  bonus: number | null;
  /** As the API gives it: the micros may come as text. */
  price: unknown;
  priceTier: string | null;
};

const nodesOf = <T>(result: unknown, key: string): T[] =>
  ((result as Record<string, { edges?: { node: T }[] } | undefined>)[key]?.edges ?? []).map((edge) => edge.node);

/** The Spanish name of a package the app named in English; null for any other. */
export const spanishPackageName = (row: PackageRow): string | null => {
  if (!row.name || typeof row.duration !== 'number') return null;

  const fields = {
    duration: row.duration,
    bonus: row.bonus ?? 0,
    unit: asDurationUnit(row.durationUnit),
    price: readMoney(row.price),
    priceTier: row.priceTier === 'DISCOUNT' ? ('DISCOUNT' as const) : ('STANDARD' as const),
  };

  return row.name === legacyPackageName(fields) ? packageName(fields) : null;
};

export const translateData = async (client: Client): Promise<{ ok: true; tasks: number; packages: number }> => {
  const tasks = nodesOf<TaskRow>(
    await client.query({
      tasks: {
        __args: { filter: { status: { in: ['TODO', 'IN_PROGRESS'] } }, first: 500 },
        edges: { node: { id: true, title: true, createdBy: { source: true } } },
      },
    }),
    'tasks',
  );
  let renamedTasks = 0;

  for (const task of tasks) {
    const title = task.title ?? '';
    const spanish = inSpanish(title);

    if (task.createdBy?.source !== 'APPLICATION' || spanish === title) continue;

    await client.mutation({ updateTask: { __args: { id: task.id, data: { title: spanish } }, id: true } });
    renamedTasks += 1;
  }

  const packages = nodesOf<PackageRow>(
    await client.query({
      pricePackages: {
        __args: { first: 500 },
        edges: {
          node: {
            id: true,
            name: true,
            duration: true,
            durationUnit: true,
            bonus: true,
            price: { amountMicros: true, currencyCode: true },
            priceTier: true,
          },
        },
      },
    }),
    'pricePackages',
  );
  let renamedPackages = 0;

  for (const row of packages) {
    const name = spanishPackageName(row);

    if (!name) continue;

    await client.mutation({ updatePricePackage: { __args: { id: row.id, data: { name } }, id: true } });
    renamedPackages += 1;
  }

  return { ok: true, tasks: renamedTasks, packages: renamedPackages };
};
