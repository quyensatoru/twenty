import { defineFrontComponent } from 'twenty-sdk/define';

import { CALLS_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { CallsPage } from './components/calls-page';

export default defineFrontComponent({
  universalIdentifier: CALLS_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-calls',
  description: 'Every planned and held BD call.',
  component: CallsPage,
});
