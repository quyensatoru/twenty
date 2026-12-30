import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  ALL_OUTREACHES_VIEW_UID,
  BD_FOLDER_NAV_ITEM_UID,
  OUTREACHES_NAV_ITEM_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: OUTREACHES_NAV_ITEM_UID,
  name: 'Outreach log',
  icon: 'IconMailForward',
  color: 'sky',
  position: 4.5,
  type: NavigationMenuItemType.VIEW,
  viewUniversalIdentifier: ALL_OUTREACHES_VIEW_UID,
  folderUniversalIdentifier: BD_FOLDER_NAV_ITEM_UID,
});
