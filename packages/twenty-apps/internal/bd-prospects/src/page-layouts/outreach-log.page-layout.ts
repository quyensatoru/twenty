import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  OUTREACH_PAGE_FRONT_COMPONENT_UID,
  OUTREACH_PAGE_LAYOUT_TAB_UID,
  OUTREACH_PAGE_LAYOUT_UID,
  OUTREACH_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: OUTREACH_PAGE_LAYOUT_UID,
  name: 'Outreach log',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: OUTREACH_PAGE_LAYOUT_TAB_UID,
      title: 'Outreach log',
      position: 0,
      icon: 'IconMailForward',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: OUTREACH_PAGE_LAYOUT_WIDGET_UID,
          title: 'Outreach log',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              OUTREACH_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
