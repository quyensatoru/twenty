import { defineFrontComponent } from 'twenty-sdk/define';

import { MORE_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { MorePage } from './components/more-page';

export default defineFrontComponent({
  universalIdentifier: MORE_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-more',
  description: 'Import, export and the original tables.',
  component: MorePage,
});
