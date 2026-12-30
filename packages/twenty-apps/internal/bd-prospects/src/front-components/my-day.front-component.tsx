import { defineFrontComponent } from 'twenty-sdk/define';

import { MY_DAY_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { MyDayPage } from './components/my-day-page';

export default defineFrontComponent({
  universalIdentifier: MY_DAY_FRONT_COMPONENT_UID,
  name: 'bd-my-day',
  description: 'Answers, follow-ups and calls a BD has to handle today.',
  component: MyDayPage,
});
