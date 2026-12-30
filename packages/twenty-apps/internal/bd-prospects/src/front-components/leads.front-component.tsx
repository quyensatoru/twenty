import { defineFrontComponent } from 'twenty-sdk/define';

import { LEADS_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { LeadsPage } from './components/leads-page';

export default defineFrontComponent({
  universalIdentifier: LEADS_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-leads',
  description: 'Leads BD holds in Lead Hub.',
  component: LeadsPage,
});
