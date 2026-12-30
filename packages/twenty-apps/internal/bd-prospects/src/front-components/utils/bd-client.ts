import { CoreApiClient } from 'twenty-client-sdk/core';

import { type OutreachClient } from '../../utils/outreach-client';

export const createBdClient = () =>
  new CoreApiClient() as unknown as OutreachClient;
