import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  PARTNERS_PAGE_FRONT_COMPONENT_UID,
  PARTNERS_PAGE_LAYOUT_TAB_UID,
  PARTNERS_PAGE_LAYOUT_UID,
  PARTNERS_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: PARTNERS_PAGE_LAYOUT_UID,
  name: 'Partners',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: PARTNERS_PAGE_LAYOUT_TAB_UID,
      title: 'Partners',
      position: 0,
      icon: 'IconHeartHandshake',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: PARTNERS_PAGE_LAYOUT_WIDGET_UID,
          title: 'Partners',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              PARTNERS_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
