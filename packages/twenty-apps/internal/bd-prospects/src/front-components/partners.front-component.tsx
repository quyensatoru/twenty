import { defineFrontComponent } from 'twenty-sdk/define';

import { PARTNERS_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { ContactListPage } from './components/contact-list-page';

const PartnersPage = () => <ContactListPage type="partner" />;

export default defineFrontComponent({
  universalIdentifier: PARTNERS_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-partners',
  description: 'Partners BD works with, with their outreach.',
  component: PartnersPage,
});
