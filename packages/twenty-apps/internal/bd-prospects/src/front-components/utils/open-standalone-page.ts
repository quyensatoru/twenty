import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import {
  AppPath,
  enqueueSnackbar,
  navigate,
  t,
} from 'twenty-sdk/front-component';

import { readErrorMessage } from '../hooks/use-save';

// A page's address carries the id it got on install, which the app only knows
// by asking.
export const openStandalonePage = async (universalIdentifier: string) => {
  try {
    const { getPageLayouts } = await new MetadataApiClient().query({
      getPageLayouts: { id: true, universalIdentifier: true },
    });
    const pageLayout = getPageLayouts.find(
      (candidate) => candidate.universalIdentifier === universalIdentifier,
    );

    if (pageLayout === undefined) {
      throw new Error(t('This page is not available.'));
    }

    await navigate(AppPath.PageLayoutPage, { pageLayoutId: pageLayout.id });
  } catch (error) {
    void enqueueSnackbar({
      message: readErrorMessage(error),
      variant: 'error',
    });
  }
};
