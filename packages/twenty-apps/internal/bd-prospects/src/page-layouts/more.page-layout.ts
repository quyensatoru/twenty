import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  MORE_PAGE_FRONT_COMPONENT_UID,
  MORE_PAGE_LAYOUT_TAB_UID,
  MORE_PAGE_LAYOUT_UID,
  MORE_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: MORE_PAGE_LAYOUT_UID,
  name: 'More',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: MORE_PAGE_LAYOUT_TAB_UID,
      title: 'More',
      position: 0,
      icon: 'IconDots',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: MORE_PAGE_LAYOUT_WIDGET_UID,
          title: 'More',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: MORE_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
