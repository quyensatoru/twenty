import {
  definePageLayout,
  PageLayoutTabLayoutMode,
  PageLayoutType,
} from 'twenty-sdk/define';

import {
  IMPORT_PARTNERS_PAGE_LAYOUT_TAB_UID,
  IMPORT_PARTNERS_PAGE_LAYOUT_UID,
  IMPORT_PARTNERS_PAGE_LAYOUT_WIDGET_UID,
  IMPORT_PARTNERS_FRONT_COMPONENT_UID,
} from '../constants/universal-identifiers';

export default definePageLayout({
  universalIdentifier: IMPORT_PARTNERS_PAGE_LAYOUT_UID,
  name: 'Import partners',
  type: PageLayoutType.STANDALONE_PAGE,
  tabs: [
    {
      universalIdentifier: IMPORT_PARTNERS_PAGE_LAYOUT_TAB_UID,
      title: 'Import',
      position: 0,
      icon: 'IconFileImport',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: IMPORT_PARTNERS_PAGE_LAYOUT_WIDGET_UID,
          title: 'Import partners',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              IMPORT_PARTNERS_FRONT_COMPONENT_UID,
          },
        },
      ],
    },
  ],
});
