import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  BD_FOLDER_NAV_ITEM_UID,
  PARTNER_PIPELINE_NAV_ITEM_UID,
  PARTNER_PIPELINE_VIEW_UID,
} from '../constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: PARTNER_PIPELINE_NAV_ITEM_UID,
  name: 'Partner pipeline',
  icon: 'IconHeartHandshake',
  color: 'orange',
  position: 3,
  type: NavigationMenuItemType.VIEW,
  viewUniversalIdentifier: PARTNER_PIPELINE_VIEW_UID,
  folderUniversalIdentifier: BD_FOLDER_NAV_ITEM_UID,
});
