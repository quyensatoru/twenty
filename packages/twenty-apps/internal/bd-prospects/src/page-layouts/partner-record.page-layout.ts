import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  PARTNER_OBJECT_UID,
  PARTNER_PAGE_FRONT_COMPONENT_UID,
  PARTNER_RECORD_PAGE_FILES_TAB_UID,
  PARTNER_RECORD_PAGE_FILES_WIDGET_UID,
  PARTNER_RECORD_PAGE_LAYOUT_UID,
  PARTNER_RECORD_PAGE_OVERVIEW_TAB_UID,
  PARTNER_RECORD_PAGE_OVERVIEW_WIDGET_UID,
  PARTNER_RECORD_PAGE_TASKS_WIDGET_UID,
  PARTNER_RECORD_PAGE_TIMELINE_WIDGET_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: PARTNER_RECORD_PAGE_LAYOUT_UID,
  name: 'Partner record page',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  // Pinned, the page would be squeezed into the narrow left column.
  isFirstTabPinned: false,
  tabs: [
    {
      universalIdentifier: PARTNER_RECORD_PAGE_OVERVIEW_TAB_UID,
      title: 'Overview',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_OVERVIEW_WIDGET_UID,
          // The page draws its own header.
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: PARTNER_PAGE_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
    {
      universalIdentifier: PARTNER_RECORD_PAGE_FILES_TAB_UID,
      title: 'Files and history',
      position: 20,
      icon: 'IconPaperclip',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_TASKS_WIDGET_UID,
          title: 'Tasks',
          type: 'TASKS',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 5,
            columnSpan: 12,
          },
          configuration: { configurationType: 'TASKS' },
        },
        {
          universalIdentifier: PARTNER_RECORD_PAGE_FILES_WIDGET_UID,
          title: 'Files',
          type: 'FILES',
          position: {
            layoutMode: 'GRID',
            row: 5,
            column: 0,
            rowSpan: 5,
            columnSpan: 12,
          },
          configuration: { configurationType: 'FILES' },
        },
        {
          universalIdentifier: PARTNER_RECORD_PAGE_TIMELINE_WIDGET_UID,
          title: 'Timeline',
          type: 'TIMELINE',
          position: {
            layoutMode: 'GRID',
            row: 10,
            column: 0,
            rowSpan: 8,
            columnSpan: 12,
          },
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
  ],
});
