import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  CALLS_PAGE_FRONT_COMPONENT_UID,
  CALLS_PAGE_LAYOUT_TAB_UID,
  CALLS_PAGE_LAYOUT_UID,
  CALLS_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: CALLS_PAGE_LAYOUT_UID,
  name: 'Calls',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: CALLS_PAGE_LAYOUT_TAB_UID,
      title: 'Calls',
      position: 0,
      icon: 'IconPhone',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: CALLS_PAGE_LAYOUT_WIDGET_UID,
          title: 'Calls',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: CALLS_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
