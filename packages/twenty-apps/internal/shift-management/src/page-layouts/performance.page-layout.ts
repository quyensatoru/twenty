import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  PERFORMANCE_FRONT_COMPONENT_UID,
  PERFORMANCE_PAGE_LAYOUT_TAB_UID,
  PERFORMANCE_PAGE_LAYOUT_UID,
  PERFORMANCE_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: PERFORMANCE_PAGE_LAYOUT_UID,
  name: 'Performance',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: PERFORMANCE_PAGE_LAYOUT_TAB_UID,
      title: 'Performance',
      position: 0,
      icon: 'IconChartBar',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: PERFORMANCE_PAGE_LAYOUT_WIDGET_UID,
          title: 'Performance',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: PERFORMANCE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
