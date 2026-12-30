import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  MERCHANTS_PAGE_FRONT_COMPONENT_UID,
  MERCHANTS_PAGE_LAYOUT_TAB_UID,
  MERCHANTS_PAGE_LAYOUT_UID,
  MERCHANTS_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: MERCHANTS_PAGE_LAYOUT_UID,
  name: 'Merchants',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: MERCHANTS_PAGE_LAYOUT_TAB_UID,
      title: 'Merchants',
      position: 0,
      icon: 'IconBuildingStore',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: MERCHANTS_PAGE_LAYOUT_WIDGET_UID,
          title: 'Merchants',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              MERCHANTS_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
