import { t } from 'twenty-sdk/front-component';

import { AppRouteError } from './post-app-route.util';

// Route messages are English catalog keys, so they are translated here; any
// other error is shown as thrown.
export const readErrorText = (error: unknown): string => {
  if (error instanceof AppRouteError) {
    return t(error.message, error.values);
  }

  return error instanceof Error ? error.message : String(error);
};
