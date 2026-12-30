import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  BD_FOLDER_NAV_ITEM_UID,
  PARTNERS_PAGE_LAYOUT_UID,
  PARTNERS_PAGE_NAV_ITEM_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: PARTNERS_PAGE_NAV_ITEM_UID,
  name: 'Partners',
  icon: 'IconHeartHandshake',
  color: 'blue',
  position: 2,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: PARTNERS_PAGE_LAYOUT_UID,
  folderUniversalIdentifier: BD_FOLDER_NAV_ITEM_UID,
});
