import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId } from 'twenty-sdk/front-component';

import { PROSPECT_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { ContactPage } from './components/contact-page';

const MerchantRecord = () => {
  const prospectId = useRecordId();

  return prospectId === null ? null : (
    <ContactPage type="prospect" id={prospectId} />
  );
};

export default defineFrontComponent({
  universalIdentifier: PROSPECT_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-merchant-record',
  description: 'Everything BD needs on one merchant.',
  component: MerchantRecord,
});
