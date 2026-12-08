import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import { CS_SHIFT_PAGE_LAYOUT_UID } from '../../constants/universal-identifiers';

type PageLayoutNode = {
  id?: string | null;
  universalIdentifier?: string | null;
};

let cachedPagePath: string | null = null;

// The host routes a page by its workspace row id, which an app only knows
// through the universalIdentifier. A failure answers '' and is not cached, so
// the link falls back to the CRM home and the next call retries.
export const resolveCsShiftPagePath = async (): Promise<string> => {
  if (cachedPagePath !== null) {
    return cachedPagePath;
  }

  try {
    const client = new MetadataApiClient({
      runAs: 'application',
    }) as unknown as {
      query: (
        selection: Record<string, unknown>,
      ) => Promise<{ getPageLayouts?: PageLayoutNode[] | null }>;
    };
    const { getPageLayouts } = await client.query({
      getPageLayouts: {
        __args: { pageLayoutType: 'STANDALONE_PAGE' },
        id: true,
        universalIdentifier: true,
      },
    });
    const pageLayoutId = getPageLayouts?.find(
      (pageLayout) =>
        pageLayout.universalIdentifier === CS_SHIFT_PAGE_LAYOUT_UID,
    )?.id;

    if (typeof pageLayoutId !== 'string' || pageLayoutId.length === 0) {
      return '';
    }

    cachedPagePath = `/page/${pageLayoutId}`;

    return cachedPagePath;
  } catch {
    return '';
  }
};

export const resetCsShiftPagePathCache = (): void => {
  cachedPagePath = null;
};
