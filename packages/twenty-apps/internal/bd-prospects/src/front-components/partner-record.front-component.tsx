import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId } from 'twenty-sdk/front-component';

import { PARTNER_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { ContactPage } from './components/contact-page';

const PartnerRecord = () => {
  const partnerId = useRecordId();

  return partnerId === null ? null : (
    <ContactPage type="partner" id={partnerId} />
  );
};

export default defineFrontComponent({
  universalIdentifier: PARTNER_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-partner-record',
  description: 'Everything BD needs on one partner.',
  component: PartnerRecord,
});
