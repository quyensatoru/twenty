import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  CS_SHIFT_NAV_ITEM_UID,
  CS_SHIFT_PAGE_LAYOUT_UID,
  CUSTOMER_SUPPORT_FOLDER_NAV_ITEM_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: CS_SHIFT_NAV_ITEM_UID,
  name: 'CS Shift',
  icon: 'IconCalendarClock',
  color: 'cyan',
  position: 3,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: CS_SHIFT_PAGE_LAYOUT_UID,
  folderUniversalIdentifier: CUSTOMER_SUPPORT_FOLDER_NAV_ITEM_UID,
});
