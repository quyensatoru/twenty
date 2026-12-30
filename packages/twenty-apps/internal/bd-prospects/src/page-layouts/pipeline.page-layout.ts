import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  PIPELINE_PAGE_FRONT_COMPONENT_UID,
  PIPELINE_PAGE_LAYOUT_TAB_UID,
  PIPELINE_PAGE_LAYOUT_UID,
  PIPELINE_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: PIPELINE_PAGE_LAYOUT_UID,
  name: 'Pipeline',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: PIPELINE_PAGE_LAYOUT_TAB_UID,
      title: 'Pipeline',
      position: 0,
      icon: 'IconLayoutKanban',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: PIPELINE_PAGE_LAYOUT_WIDGET_UID,
          title: 'Pipeline',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              PIPELINE_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
