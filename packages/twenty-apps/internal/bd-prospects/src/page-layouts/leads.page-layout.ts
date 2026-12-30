import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  LEADS_PAGE_FRONT_COMPONENT_UID,
  LEADS_PAGE_LAYOUT_TAB_UID,
  LEADS_PAGE_LAYOUT_UID,
  LEADS_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: LEADS_PAGE_LAYOUT_UID,
  name: 'Leads',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: LEADS_PAGE_LAYOUT_TAB_UID,
      title: 'Leads',
      position: 0,
      icon: 'IconTargetArrow',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: LEADS_PAGE_LAYOUT_WIDGET_UID,
          title: 'Leads',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: LEADS_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
