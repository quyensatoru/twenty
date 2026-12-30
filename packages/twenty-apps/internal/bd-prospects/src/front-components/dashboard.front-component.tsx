import { defineFrontComponent } from 'twenty-sdk/define';

import { DASHBOARD_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { BdDashboardPage } from './components/bd-dashboard-page';

export default defineFrontComponent({
  universalIdentifier: DASHBOARD_FRONT_COMPONENT_UID,
  name: 'bd-dashboard',
  description:
    'BD results by week or month against the previous period and the target.',
  component: BdDashboardPage,
});
