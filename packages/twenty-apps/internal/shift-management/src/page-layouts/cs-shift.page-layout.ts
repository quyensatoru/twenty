import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  CS_SHIFT_FRONT_COMPONENT_UID,
  CS_SHIFT_PAGE_LAYOUT_TAB_UID,
  CS_SHIFT_PAGE_LAYOUT_UID,
  CS_SHIFT_PAGE_LAYOUT_WIDGET_UID,
} from '../constants/universal-identifiers';

// One host tab: the role-based tabs live inside the shell, so a notification
// link can switch them through the URL fragment.
export default definePageLayout({
  universalIdentifier: CS_SHIFT_PAGE_LAYOUT_UID,
  name: 'CS Shift',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: CS_SHIFT_PAGE_LAYOUT_TAB_UID,
      title: 'CS Shift',
      position: 0,
      icon: 'IconCalendarClock',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: CS_SHIFT_PAGE_LAYOUT_WIDGET_UID,
          title: 'CS Shift',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: CS_SHIFT_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
