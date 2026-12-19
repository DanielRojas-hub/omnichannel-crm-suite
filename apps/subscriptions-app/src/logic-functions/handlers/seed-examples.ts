import { type DurationUnit } from './dates';
import { type Money, money } from './money';
import { packageName } from './names';
import { createUnlessRaced } from './race';
import { type Client } from './records';

// The two platforms from the brief, as sample data.
//
// Loads MV PLAY (three plans by devices, gift months on the long packages) and
// ENLINEA (one plan, two price lists: Standard first, Discount for whoever
// complains), each with a free trial. Idempotent: a platform is found by its
// unique `code`, a service by name inside its platform, a plan by name inside
// its service, a package by what it is — plan, duration, unit and tier — and
// not by its name, so renaming how packages are labelled never duplicates
// them. Running it twice adds nothing.

type PackageSeed = { duration: number; unit?: DurationUnit; price: number; bonus?: number; tier?: 'STANDARD' | 'DISCOUNT' };
type PlanSeed = { name: string; devices: number; packages: PackageSeed[] };
type ServiceSeed = { name: string; description: string; plans: PlanSeed[] };
type PlatformSeed = { code: string; name: string; description: string; services: ServiceSeed[] };

const STANDARD = (months: number, price: number, bonus = 0): PackageSeed => ({ duration: months, price, bonus });
const DISCOUNT = (months: number, price: number): PackageSeed => ({ duration: months, price, tier: 'DISCOUNT' });
const TRIAL = (duration: number, unit: DurationUnit): PackageSeed => ({ duration, unit, price: 0 });

export const SAMPLE_PLATFORMS: PlatformSeed[] = [
  {
    code: 'STREAMBOX',
    name: 'MV PLAY',
    description: 'IPTV service sold by number of devices. Long packages come with gift months.',
    services: [
      {
        name: 'MV PLAY IPTV',
        description: 'TV and on-demand catalogue, 1 to 5 devices.',
        plans: [
          { name: 'MV PLAY · 1 device', devices: 1, packages: [TRIAL(1, 'DAY'), STANDARD(1, 13), STANDARD(3, 20), STANDARD(6, 40, 1), STANDARD(12, 75, 3)] },
          { name: 'MV PLAY · 3 devices', devices: 3, packages: [STANDARD(1, 15), STANDARD(3, 30, 1), STANDARD(6, 50, 2), STANDARD(12, 85, 4)] },
          { name: 'MV PLAY · 5 devices', devices: 5, packages: [STANDARD(3, 35, 1), STANDARD(6, 55, 2), STANDARD(12, 100, 4)] },
        ],
      },
    ],
  },
  {
    code: 'ENLINEA',
    name: 'ENLINEA',
    description: 'Streaming service, 3 devices. Two price lists: Standard first, Discount if the customer complains.',
    services: [
      {
        name: 'ENLINEA IPTV',
        description: 'Live TV and on-demand catalogue for 3 devices. Payments via PayPal, Zelle or card.',
        plans: [
          {
            name: 'ENLINEA · 3 devices',
            devices: 3,
            packages: [
              TRIAL(2, 'HOUR'),
              STANDARD(1, 20), STANDARD(3, 55), STANDARD(6, 100), STANDARD(12, 180),
              DISCOUNT(1, 15), DISCOUNT(3, 40), DISCOUNT(6, 75), DISCOUNT(12, 140),
            ],
          },
        ],
      },
    ],
  },
];

type Counts = { platforms: number; services: number; plans: number; packages: number };

const firstId = (result: unknown, key: string): string | null =>
  ((result as Record<string, { edges?: { node: { id: string } }[] }>)?.[key]?.edges?.[0]?.node?.id) ?? null;

const createdId = (result: unknown, key: string): string | null =>
  ((result as Record<string, { id?: string }>)?.[key]?.id) ?? null;

export const seedExamples = async (
  client: Client,
  { currencyCode }: { currencyCode: string },
): Promise<{ ok: true; created: Counts; found: Counts }> => {
  const created: Counts = { platforms: 0, services: 0, plans: 0, packages: 0 };
  const found: Counts = { platforms: 0, services: 0, plans: 0, packages: 0 };

  const findPlatform = async (code: string) =>
    firstId(await client.query({ platforms: { __args: { filter: { code: { eq: code } }, first: 1 }, edges: { node: { id: true } } } }), 'platforms');

  for (const platformSeed of SAMPLE_PLATFORMS) {
    let platformId = await findPlatform(platformSeed.code);

    if (platformId) {
      found.platforms += 1;
    } else {
      platformId = await createUnlessRaced(
        async () => {
          const result = await client.mutation({
            createPlatform: {
              __args: { data: { name: platformSeed.name, code: platformSeed.code, description: platformSeed.description, isActive: true } },
              id: true,
            },
          });

          created.platforms += 1;

          return createdId(result, 'createPlatform');
        },
        () => findPlatform(platformSeed.code),
      );
    }

    if (!platformId) continue;

    for (const serviceSeed of platformSeed.services) {
      let serviceId = firstId(
        await client.query({
          services: { __args: { filter: { and: [{ platformId: { eq: platformId } }, { name: { eq: serviceSeed.name } }] }, first: 1 }, edges: { node: { id: true } } },
        }),
        'services',
      );

      if (serviceId) {
        found.services += 1;
      } else {
        const result = await client.mutation({
          createService: {
            __args: { data: { name: serviceSeed.name, description: serviceSeed.description, platformId, isActive: true, sortOrder: 1 } },
            id: true,
          },
        });

        serviceId = createdId(result, 'createService');
        created.services += 1;
      }

      if (!serviceId) continue;

      for (const [planIndex, planSeed] of serviceSeed.plans.entries()) {
        let planId = firstId(
          await client.query({
            servicePlans: { __args: { filter: { and: [{ serviceId: { eq: serviceId } }, { name: { eq: planSeed.name } }] }, first: 1 }, edges: { node: { id: true } } },
          }),
          'servicePlans',
        );

        if (planId) {
          found.plans += 1;
        } else {
          const result = await client.mutation({
            createServicePlan: {
              __args: { data: { name: planSeed.name, serviceId, deviceCount: planSeed.devices, isActive: true, sortOrder: planIndex + 1 } },
              id: true,
            },
          });

          planId = createdId(result, 'createServicePlan');
          created.plans += 1;
        }

        if (!planId) continue;

        for (const [packageIndex, packageSeed] of planSeed.packages.entries()) {
          const price: Money = money(packageSeed.price, currencyCode);
          const tier = packageSeed.tier ?? 'STANDARD';
          const unit = packageSeed.unit ?? 'MONTH';
          const name = packageName({ duration: packageSeed.duration, bonus: packageSeed.bonus ?? 0, unit, price, priceTier: tier });
          const existing = firstId(
            await client.query({
              pricePackages: {
                __args: {
                  filter: {
                    and: [
                      { servicePlanId: { eq: planId } },
                      { duration: { eq: packageSeed.duration } },
                      { durationUnit: { eq: unit } },
                      { priceTier: { eq: tier } },
                    ],
                  },
                  first: 1,
                },
                edges: { node: { id: true } },
              },
            }),
            'pricePackages',
          );

          if (existing) {
            found.packages += 1;
            continue;
          }

          await client.mutation({
            createPricePackage: {
              __args: {
                data: {
                  name,
                  servicePlanId: planId,
                  duration: packageSeed.duration,
                  durationUnit: unit,
                  bonus: packageSeed.bonus ?? 0,
                  price,
                  priceTier: tier,
                  isActive: true,
                  sortOrder: packageIndex + 1,
                },
              },
              id: true,
            },
          });

          created.packages += 1;
        }
      }
    }
  }

  return { ok: true, created, found };
};
