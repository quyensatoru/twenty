import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  DASHBOARD_PAGE_LAYOUT_TAB_UID,
  DASHBOARD_PAGE_LAYOUT_UID,
  DASHBOARD_PAGE_LAYOUT_WIDGET_UID,
  DASHBOARD_FRONT_COMPONENT_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: DASHBOARD_PAGE_LAYOUT_UID,
  name: 'BD dashboard',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: DASHBOARD_PAGE_LAYOUT_TAB_UID,
      title: 'Dashboard',
      position: 0,
      icon: 'IconChartBar',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: DASHBOARD_PAGE_LAYOUT_WIDGET_UID,
          title: 'BD dashboard',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: DASHBOARD_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
