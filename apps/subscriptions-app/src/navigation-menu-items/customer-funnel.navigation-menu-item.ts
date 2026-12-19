import { NavigationMenuItemType, defineNavigationMenuItem } from 'twenty-sdk/define';

import { NAV_CUSTOMER_FUNNEL, VIEW_CUSTOMER_FUNNEL } from 'src/constants/universal-identifiers';

// The funnel, one column per stage, on top of the sidebar where "My funnel"
// was (plan de mejoras, PR13): nobody owns a customer any more, so there is no
// funnel of one's own, only the team's (#312). Out of the Customers folder
// with the same item: an apply moves an item and changes its folder, but never
// the view it opens. Each platform's own funnel is one click away in the view
// picker («Customer funnel · CODE»).
export default defineNavigationMenuItem({
  universalIdentifier: NAV_CUSTOMER_FUNNEL,
  type: NavigationMenuItemType.VIEW,
  name: 'Customer funnel',
  icon: 'IconLayoutKanban',
  position: -0.85,
  viewUniversalIdentifier: VIEW_CUSTOMER_FUNNEL,
});
