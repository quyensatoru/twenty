import { defineFrontComponent } from 'twenty-sdk/define';

import { MERCHANTS_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { ContactListPage } from './components/contact-list-page';

const MerchantsPage = () => <ContactListPage type="prospect" />;

export default defineFrontComponent({
  universalIdentifier: MERCHANTS_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-merchants',
  description: 'Merchants BD sells to, with their deals and outreach.',
  component: MerchantsPage,
});
