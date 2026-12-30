import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  BD_FOLDER_NAV_ITEM_UID,
  LEADS_PAGE_LAYOUT_UID,
  LEADS_PAGE_NAV_ITEM_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: LEADS_PAGE_NAV_ITEM_UID,
  name: 'Leads',
  icon: 'IconTargetArrow',
  color: 'yellow',
  position: 1.5,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: LEADS_PAGE_LAYOUT_UID,
  folderUniversalIdentifier: BD_FOLDER_NAV_ITEM_UID,
});
