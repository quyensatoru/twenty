import { defineFrontComponent } from 'twenty-sdk/define';

import { OUTREACH_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { OutreachLogPage } from './components/outreach-log-page';

export default defineFrontComponent({
  universalIdentifier: OUTREACH_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-outreach-log',
  description: 'Every email and LinkedIn message sent or received.',
  component: OutreachLogPage,
});
