import { defineFrontComponent } from 'twenty-sdk/define';

import { IMPORT_PARTNERS_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { PartnerImportPage } from './components/partner-import-page';

export default defineFrontComponent({
  universalIdentifier: IMPORT_PARTNERS_FRONT_COMPONENT_UID,
  name: 'import-partners',
  description:
    'Partner import: paste rows from a sheet, see duplicates and errors, then create.',
  component: PartnerImportPage,
});
