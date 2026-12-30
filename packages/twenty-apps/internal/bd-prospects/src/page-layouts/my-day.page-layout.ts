import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  MY_DAY_FRONT_COMPONENT_UID,
  MY_DAY_LAYOUT_TAB_UID,
  MY_DAY_LAYOUT_UID,
  MY_DAY_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: MY_DAY_LAYOUT_UID,
  name: 'My day',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: MY_DAY_LAYOUT_TAB_UID,
      title: 'My day',
      position: 0,
      icon: 'IconCheckbox',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: MY_DAY_LAYOUT_WIDGET_UID,
          title: 'My day',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: MY_DAY_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
