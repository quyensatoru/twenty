import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  CALLS_ON_PROSPECT_FIELD_UID,
  OUTREACHES_ON_PROSPECT_FIELD_UID,
  PROSPECT_LINKEDIN_FRONT_COMPONENT_UID,
  PROSPECT_OBJECT_UID,
  PROSPECT_RECORD_PAGE_CALLS_TAB_UID,
  PROSPECT_RECORD_PAGE_CALLS_WIDGET_UID,
  PROSPECT_RECORD_PAGE_LAYOUT_UID,
  PROSPECT_RECORD_PAGE_OUTREACH_TAB_UID,
  PROSPECT_RECORD_PAGE_OUTREACH_WIDGET_UID,
  PROSPECT_RECORD_PAGE_TABS,
  PROSPECT_RECORD_PAGE_WIDGETS,
} from '../constants/universal-identifiers';

// The default record page keeps notes behind a tab. BD writes and reads notes
// on every call, so the Home tab carries them next to the fields, with the
// deals reachable from the relation card in the same tab.
export default definePageLayout({
  universalIdentifier: PROSPECT_RECORD_PAGE_LAYOUT_UID,
  name: 'Prospect record page',
  type: PageLayoutType.RECORD_PAGE,
  objectUniversalIdentifier: PROSPECT_OBJECT_UID,
  tabs: [
    {
      universalIdentifier: PROSPECT_RECORD_PAGE_TABS.home,
      title: 'Home',
      position: 10,
      icon: 'IconHome',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_WIDGETS.fields,
          title: 'Fields',
          type: 'FIELDS',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 5,
            columnSpan: 12,
          },
          // Explicit null rather than omitted: the server stores the key, so
          // leaving it out makes every plan show a phantom change.
          configuration: {
            configurationType: 'FIELDS',
            viewUniversalIdentifier: null,
          },
        },
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_WIDGETS.homeNotes,
          title: 'BD notes',
          type: 'NOTES',
          // Note tiles are a fixed 300px tall: a shorter box hides all but the
          // first one behind a scrollbar.
          position: {
            layoutMode: 'GRID',
            row: 7,
            column: 0,
            rowSpan: 7,
            columnSpan: 12,
          },
          configuration: { configurationType: 'NOTES' },
        },
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_WIDGETS.linkedin,
          title: 'LinkedIn',
          type: 'FRONT_COMPONENT',
          position: {
            layoutMode: 'GRID',
            row: 5,
            column: 0,
            rowSpan: 2,
            columnSpan: 12,
          },
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              PROSPECT_LINKEDIN_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
    {
      universalIdentifier: PROSPECT_RECORD_PAGE_OUTREACH_TAB_UID,
      title: 'Outreach',
      position: 12,
      icon: 'IconMailForward',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_OUTREACH_WIDGET_UID,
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
            fieldMetadataId: OUTREACHES_ON_PROSPECT_FIELD_UID,
            fieldDisplayMode: 'CARD',
          },
        },
      ],
    },
    {
      universalIdentifier: PROSPECT_RECORD_PAGE_CALLS_TAB_UID,
      title: 'Calls',
      position: 14,
      icon: 'IconPhone',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_CALLS_WIDGET_UID,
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
            fieldMetadataId: CALLS_ON_PROSPECT_FIELD_UID,
            fieldDisplayMode: 'CARD',
          },
        },
      ],
    },
    {
      universalIdentifier: PROSPECT_RECORD_PAGE_TABS.notes,
      title: 'Notes',
      position: 20,
      icon: 'IconNotes',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_WIDGETS.notes,
          title: 'Notes',
          type: 'NOTES',
          position: {
            layoutMode: 'GRID',
            row: 0,
            column: 0,
            rowSpan: 12,
            columnSpan: 12,
          },
          configuration: { configurationType: 'NOTES' },
        },
      ],
    },
    {
      universalIdentifier: PROSPECT_RECORD_PAGE_TABS.tasks,
      title: 'Tasks',
      position: 30,
      icon: 'IconCheckbox',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_WIDGETS.tasks,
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
      universalIdentifier: PROSPECT_RECORD_PAGE_TABS.timeline,
      title: 'Timeline',
      position: 40,
      icon: 'IconTimelineEvent',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_WIDGETS.timeline,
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
      universalIdentifier: PROSPECT_RECORD_PAGE_TABS.files,
      title: 'Files',
      position: 50,
      icon: 'IconPaperclip',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
        {
          universalIdentifier: PROSPECT_RECORD_PAGE_WIDGETS.files,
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
