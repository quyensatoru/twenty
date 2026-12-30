import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  ALL_CALLS_VIEW_UID,
  BD_FOLDER_NAV_ITEM_UID,
  CALLS_NAV_ITEM_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: CALLS_NAV_ITEM_UID,
  name: 'Calls',
  icon: 'IconPhone',
  color: 'green',
  position: 4,
  type: NavigationMenuItemType.VIEW,
  viewUniversalIdentifier: ALL_CALLS_VIEW_UID,
  folderUniversalIdentifier: BD_FOLDER_NAV_ITEM_UID,
});
