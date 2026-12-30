import { defineFrontComponent } from 'twenty-sdk/define';

import { PIPELINE_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { PipelinePage } from './components/pipeline-page';

export default defineFrontComponent({
  universalIdentifier: PIPELINE_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-pipeline',
  description: 'Merchant deals and partners by stage, moved by drag and drop.',
  component: PipelinePage,
});
