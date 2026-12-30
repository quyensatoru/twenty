import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  BD_FOLDER_NAV_ITEM_UID,
  IMPORT_PARTNERS_PAGE_LAYOUT_UID,
  IMPORT_PARTNERS_NAV_ITEM_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: IMPORT_PARTNERS_NAV_ITEM_UID,
  name: 'Import partners',
  icon: 'IconFileImport',
  color: 'amber',
  position: 7,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: IMPORT_PARTNERS_PAGE_LAYOUT_UID,
  folderUniversalIdentifier: BD_FOLDER_NAV_ITEM_UID,
});
