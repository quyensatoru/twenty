import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  CALLS_ON_PARTNER_FIELD_UID,
  OUTREACHES_ON_PARTNER_FIELD_UID,
  PARTNER_FIELDS_VIEW_UID,
  PARTNER_OBJECT_UID,
  PARTNER_RECORD_PAGE_CALLS_TAB_UID,
  PARTNER_RECORD_PAGE_CALLS_WIDGET_UID,
  PARTNER_RECORD_PAGE_LAYOUT_UID,
  PARTNER_RECORD_PAGE_OUTREACH_TAB_UID,
  PARTNER_RECORD_PAGE_OUTREACH_WIDGET_UID,
  PARTNER_RECORD_PAGE_TABS,
  PARTNER_RECORD_PAGE_WIDGETS,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: PARTNER_RECORD_PAGE_LAYOUT_UID,
  name: 'Partner record page',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  tabs: [
    {
      universalIdentifier: PARTNER_RECORD_PAGE_TABS.home,
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_WIDGETS.fields,
          title: 'Fields',
          type: 'FIELDS',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 5,
            columnSpan: 12,
          },
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: PARTNER_FIELDS_VIEW_UID,
            newFieldDefaultVisibility: false,
          },
        },
        {
          universalIdentifier: PARTNER_RECORD_PAGE_WIDGETS.notes,
          title: 'Partner notes',
          type: 'NOTES',
          position: {
            layoutMode: 'GRID',
            row: 5,
            column: 0,
            rowSpan: 8,
            columnSpan: 12,
          },
          configuration: { configurationType: 'NOTES' },
        },
      ],
    },
    {
      universalIdentifier: PARTNER_RECORD_PAGE_OUTREACH_TAB_UID,
      title: 'Outreach',
      position: 12,
      icon: 'IconMailForward',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_OUTREACH_WIDGET_UID,
          title: 'Outreach',
          type: 'FIELD',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 12,
            columnSpan: 12,
          },
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: OUTREACHES_ON_PARTNER_FIELD_UID,
            fieldDisplayMode: 'CARD',
          },
        },
      ],
    },
    {
      universalIdentifier: PARTNER_RECORD_PAGE_CALLS_TAB_UID,
      title: 'Calls',
      position: 14,
      icon: 'IconPhone',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_CALLS_WIDGET_UID,
          title: 'Calls',
          type: 'FIELD',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 12,
            columnSpan: 12,
          },
          configuration: {
            configurationType: 'FIELD',
            fieldMetadataId: CALLS_ON_PARTNER_FIELD_UID,
            fieldDisplayMode: 'CARD',
          },
        },
      ],
    },
    {
      universalIdentifier: PARTNER_RECORD_PAGE_TABS.tasks,
      title: 'Tasks',
      position: 20,
      icon: 'IconCheckbox',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_WIDGETS.tasks,
          title: 'Tasks',
          type: 'TASKS',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 12,
            columnSpan: 12,
          },
          configuration: { configurationType: 'TASKS' },
        },
      ],
    },
    {
      universalIdentifier: PARTNER_RECORD_PAGE_TABS.timeline,
      title: 'Timeline',
      position: 30,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_WIDGETS.timeline,
          title: 'Timeline',
          type: 'TIMELINE',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 12,
            columnSpan: 12,
          },
          configuration: { configurationType: 'TIMELINE' },
        },
      ],
    },
    {
      universalIdentifier: PARTNER_RECORD_PAGE_TABS.files,
      title: 'Files',
      position: 40,
      icon: 'IconPaperclip',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PARTNER_RECORD_PAGE_WIDGETS.files,
          title: 'Files',
          type: 'FILES',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 12,
            columnSpan: 12,
          },
          configuration: { configurationType: 'FILES' },
        },
      ],
    },
  ],
});
