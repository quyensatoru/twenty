import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import {
  CS_SHIFT_PAGE_LAYOUT_UID,
  PERFORMANCE_PAGE_LAYOUT_UID,
} from '../../constants/universal-identifiers';

type PageLayoutNode = {
  id?: string | null;
  universalIdentifier?: string | null;
};

const pagePathCache = new Map<string, string>();

// The host routes a page by its workspace row id, which an app only knows
// through the universalIdentifier. A failure answers '' and is not cached, so
// the link falls back to the CRM home and the next call retries.
const resolvePagePath = async (
  universalIdentifier: string,
): Promise<string> => {
  const cachedPagePath = pagePathCache.get(universalIdentifier);

  if (cachedPagePath !== undefined) {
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
      (pageLayout) => pageLayout.universalIdentifier === universalIdentifier,
    )?.id;

    if (typeof pageLayoutId !== 'string' || pageLayoutId.length === 0) {
      return '';
    }

    const pagePath = `/page/${pageLayoutId}`;

    pagePathCache.set(universalIdentifier, pagePath);

    return pagePath;
  } catch {
    return '';
  }
};

export const resolveCsShiftPagePath = (): Promise<string> =>
  resolvePagePath(CS_SHIFT_PAGE_LAYOUT_UID);

export const resolvePerformancePagePath = (): Promise<string> =>
  resolvePagePath(PERFORMANCE_PAGE_LAYOUT_UID);

export const resetCsShiftPagePathCache = (): void => {
  pagePathCache.clear();
};
