import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  CUSTOMER_SUPPORT_FOLDER_NAV_ITEM_UID,
  PERFORMANCE_NAV_ITEM_UID,
  PERFORMANCE_PAGE_LAYOUT_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: PERFORMANCE_NAV_ITEM_UID,
  name: 'Performance',
  icon: 'IconChartBar',
  color: 'orange',
  position: 4,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: PERFORMANCE_PAGE_LAYOUT_UID,
  folderUniversalIdentifier: CUSTOMER_SUPPORT_FOLDER_NAV_ITEM_UID,
});
