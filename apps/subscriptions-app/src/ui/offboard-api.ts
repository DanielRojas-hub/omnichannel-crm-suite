import type { MemberOption, OffboardInventory, OffboardResult } from 'src/logic-functions/handlers/offboard';
import { postRoute } from 'src/ui/forms-api';

// What "Offboard a member" reads and sends: one route, offboard-member
// (handlers/offboard.ts). A refusal carries a `code` the form translates.

export type { MemberOption, OffboardInventory, OffboardResult };

export type OffboardRefusal = {
  ok: false;
  code?: 'NOT_ALLOWED' | 'SELF' | 'BAD_TARGET';
  error?: string;
  members?: MemberOption[];
};

export type OffboardPreview = { ok: true; members: MemberOption[]; inventory: OffboardInventory | null };

/** The members, and what one of them leaves behind: the chosen one, or the one behind the record the form was opened on. */
export const previewOffboard = async (input: { member?: string; record?: string | null }): Promise<OffboardPreview | OffboardRefusal> =>
  (await postRoute('offboard-member', input)) as OffboardPreview | OffboardRefusal;

/** Pass it all on, to a member or to nobody, and deactivate their employee rows. */
export const applyOffboard = async (member: string, passTo: string | null): Promise<OffboardResult | OffboardRefusal> =>
  (await postRoute('offboard-member', { member, passTo, apply: true })) as OffboardResult | OffboardRefusal;

/** Whether the member leaves anything that the form would pass on or deactivate. */
export const leavesSomething = (inventory: OffboardInventory): boolean =>
  inventory.openTasks > 0 || (inventory.openConversations ?? 0) > 0 || inventory.employees.length > 0;
