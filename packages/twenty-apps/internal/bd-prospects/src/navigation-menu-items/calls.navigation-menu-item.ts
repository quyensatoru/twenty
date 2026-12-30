import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  BD_FOLDER_NAV_ITEM_UID,
  CALLS_PAGE_LAYOUT_UID,
  CALLS_PAGE_NAV_ITEM_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: CALLS_PAGE_NAV_ITEM_UID,
  name: 'Calls',
  icon: 'IconPhone',
  color: 'green',
  position: 4,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: CALLS_PAGE_LAYOUT_UID,
  folderUniversalIdentifier: BD_FOLDER_NAV_ITEM_UID,
});
