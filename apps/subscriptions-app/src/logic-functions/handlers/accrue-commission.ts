import { type CommissionIssue, recordCommissionIssue } from './commission-issue';
import { DEFAULT_COMMISSION_METHODS, type PaymentMethod, asMethod } from './methods';
import { type Money, percentOfMicros } from './money';
import { commissionName } from './names';
import { askOwnerToCreateEmployee } from './owner';
import { createUnlessRaced } from './race';
import {
  type Client,
  type CommissionRecord,
  type EmployeeRecord,
  findCommissionByPayment,
  findSaleEmployees,
  loadPayment,
  loadPlatformCommissionRule,
  loadTeam,
} from './records';
import { pickSaleEmployee } from './sellers';

// "Register commission": one commission per confirmed payment, for the team
// of the employee who sold.
//
// Who sold: the payment's "Registered by", else the employee behind the
// member who triggered the action, else the employee behind the member who
// created the payment record. A member has a row per team they sell for, and
// the sale goes to the one of the subscription's platform (sellers.ts). If none
// of those is an employee the action fails loudly — silently attributing a sale
// to nobody would leave money out of every payout without anyone noticing — and
// leaves the owner a task to create the missing Employee (handlers/owner.ts),
// once per member while it is open.
//
// A failure is not enough to be seen, though: the step runs with
// `continueOnFailure`, so its run stays green. The payment says why it has no
// commission (`commissionIssue`, commission-issue.ts), and setting its
// "Registered by" registers the commission again — in that employee's name,
// never in the name of whoever sets it off (commission-follow-method).
//
// Which payments: only the methods that earn a commission — the platform's
// own list, else `COMMISSION_METHODS` (card and PayPal). A payment of another
// method, or one that nobody gave a method yet, earns nothing and is not an
// error: the step stays green. When the method is set or changed later,
// `commission-follow-method` decides again (reevaluate-commission.ts).
//
// The rate: the platform's own, else the workspace default. Both are plain
// percentages (10 = 10 %); 0 means that platform pays no commission. The
// platform's rule is read on its own query: agents cannot read those fields,
// and no other selection may carry them (records.ts).

export type AccrueCommissionResult = {
  ok: boolean;
  error?: string;
  skipped?: string;
  warning?: string | null;
  alreadyRegistered: boolean;
  commissionId: string | null;
  amount: Money | null;
  rate: number | null;
  employeeId: string | null;
  employeeName: string;
  teamId: string | null;
  teamName: string;
  /**
   * What the payment has to say about its commission: why it has none, or
   * `null` when it needs none. Absent when it is not for the accrual to say —
   * a commission born or found tells it (payment-net.ts).
   */
  issue?: CommissionIssue | null;
};

const nothing = (patch: Partial<AccrueCommissionResult>): AccrueCommissionResult => ({
  ok: true,
  alreadyRegistered: false,
  commissionId: null,
  amount: null,
  rate: null,
  employeeId: null,
  employeeName: '',
  teamId: null,
  teamName: '',
  ...patch,
});

type AccrueOptions = {
  paymentId: string;
  workspaceMemberId: string | null;
  defaultRate: number;
  /** The methods that earn a commission when the platform does not say (`COMMISSION_METHODS`). */
  defaultMethods?: readonly PaymentMethod[];
  currencyCode: string;
  /** Who gets the "Create employee" task when the seller has no Employee record. */
  ownerEmail?: string;
  now?: string;
};

export const accrueCommission = async (client: Client, options: AccrueOptions): Promise<AccrueCommissionResult> => {
  const result = await accrue(client, options);

  if (result.issue !== undefined) await recordCommissionIssue(client, options.paymentId, result.issue);

  return result;
};

const accrue = async (
  client: Client,
  {
    paymentId,
    workspaceMemberId,
    defaultRate,
    defaultMethods = DEFAULT_COMMISSION_METHODS,
    currencyCode,
    ownerEmail = '',
    now = new Date().toISOString(),
  }: AccrueOptions,
): Promise<AccrueCommissionResult> => {
  const payment = await loadPayment(client, paymentId);

  if (!payment) return nothing({ ok: false, error: `Payment ${paymentId} not found` });

  if (payment.status !== 'CONFIRMED') {
    return nothing({ skipped: `payment is ${payment.status ?? 'without status'}, only CONFIRMED payments earn a commission`, issue: null });
  }

  // Only a payment that went in: the step runs after "Apply payment", and a
  // payment it refused or skipped — a cancelled subscription, a blocked
  // customer (#224), a package without duration — added no time and sold
  // nothing. When it goes in later, "Payment received" runs again.
  if (!payment.appliedAt) {
    return nothing({ skipped: 'the payment was not applied to its subscription: only a payment that went in earns a commission', issue: null });
  }

  const existing = await findCommissionByPayment(client, paymentId);

  if (existing) {
    return nothing({
      alreadyRegistered: true,
      commissionId: existing.id,
      amount: existing.amount,
      employeeId: existing.employeeId,
      teamId: existing.teamId,
    });
  }

  if (!payment.amount) return nothing({ ok: false, error: 'The payment has no amount' });
  // Before looking for who sold it: a trial needs nobody. A $0 commission would sit in the team pool and come out as a $0 payout
  // line: noise for the owner, and a trial is not a sale.
  if (payment.amount.amountMicros === 0) return nothing({ skipped: 'a free trial earns no commission', issue: null });

  // The rule, also before looking for who sold it: a payment that earns
  // nothing needs nobody, and must not leave the owner a "Create employee" task.
  const platform = payment.subscription?.platform ?? null;
  const rule = platform?.id ? await loadPlatformCommissionRule(client, platform.id) : { rate: null, methods: null };
  const methods = rule.methods ?? defaultMethods;
  const method = asMethod(payment.method);

  if (!method) return nothing({ skipped: 'the payment has no method yet: its commission is decided when somebody sets it', issue: null });
  if (!methods.includes(method)) return nothing({ skipped: `${method} earns no commission (only ${methods.join(', ')})`, issue: null });

  const rate = rule.rate ?? defaultRate;

  if (rate <= 0) return nothing({ skipped: 'the commission rate of this platform is 0', issue: null });

  let employee: EmployeeRecord | null = payment.employee;
  // A member in several teams, none of this platform's: which pool is not for
  // the app to guess.
  let undecided = false;

  if (!employee) {
    for (const memberId of [workspaceMemberId, payment.createdByMemberId]) {
      if (!memberId) continue;

      const rows = await findSaleEmployees(client, memberId);

      employee = pickSaleEmployee(rows, platform?.id ?? null);
      if (employee) break;
      if (rows.length > 1) undecided = true;
    }
  }

  if (!employee && undecided) {
    return nothing({
      ok: false,
      error:
        'The seller is in several teams and none sells for this platform: set "Registered by" on the payment, or give one of the teams this platform.',
      issue: 'SEVERAL_TEAMS',
    });
  }

  if (!employee) {
    const sellerId = workspaceMemberId ?? payment.createdByMemberId;
    const reminder = sellerId ? await askOwnerToCreateEmployee(client, { memberId: sellerId, ownerEmail, now }) : null;

    return nothing({
      ok: false,
      error:
        'No employee to attribute the sale to. Set "Registered by" on the payment, creating an Employee first if the seller has none, and the commission is registered then.',
      issue: 'NO_EMPLOYEE',
      ...(reminder
        ? { warning: `${reminder.created ? 'Left a task' : 'A task is already open'} for the owner: create an Employee for ${reminder.who}.` }
        : {}),
    });
  }

  const amount: Money = {
    amountMicros: percentOfMicros(payment.amount.amountMicros, rate),
    currencyCode: payment.amount.currencyCode || currencyCode,
  };
  const chosen = employee;
  // The payment's own employee comes without its team (records.ts): read here, as the app.
  const team = chosen.team ?? (chosen.teamId ? await loadTeam(client, chosen.teamId) : null);

  const created = await createUnlessRaced<CommissionRecord | null>(
    async () => {
      const result = await client.mutation({
        createCommission: {
          __args: {
            data: {
              name: commissionName({ rate, amount, platform }),
              paymentId: payment.id,
              employeeId: chosen.id,
              ...(chosen.teamId ? { teamId: chosen.teamId } : {}),
              ...(platform?.id ? { platformId: platform.id } : {}),
              amount,
              rate,
              status: 'PENDING',
              paymentMethod: method,
              earnedAt: payment.paidAt ?? now,
            },
          },
          id: true,
        },
      });

      const id = (result as { createCommission?: { id?: string } }).createCommission?.id ?? null;

      return id
        ? { id, name: null, amount, status: 'PENDING', paymentMethod: method, employeeId: chosen.id, teamId: chosen.teamId }
        : null;
    },
    () => findCommissionByPayment(client, paymentId),
  );

  if (!created) return nothing({ ok: false, error: 'The commission could not be created' });

  // The record shows who sold, even when it was deduced from the caller.
  if (!payment.employeeId) {
    await client.mutation({
      updatePayment: { __args: { id: payment.id, data: { employeeId: chosen.id } }, id: true },
    });
  }

  return {
    ok: true,
    alreadyRegistered: false,
    warning: chosen.teamId
      ? null
      : `${chosen.name ?? 'The employee'} has no team: this commission will not be part of any team payout`,
    commissionId: created.id,
    amount,
    rate,
    employeeId: chosen.id,
    employeeName: chosen.name ?? '',
    teamId: chosen.teamId,
    teamName: team?.name ?? '',
  };
};
