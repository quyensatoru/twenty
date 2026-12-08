import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CS_SHIFT_PAGE_LAYOUT_UID } from '../../../constants/universal-identifiers';
import {
  resetCsShiftPagePathCache,
  resolveCsShiftPagePath,
} from '../resolve-cs-shift-page-path.util';

const query = vi.fn();

vi.mock('twenty-client-sdk/metadata', () => ({
  MetadataApiClient: vi.fn(() => ({ query })),
}));

const PAGE_LAYOUTS = [
  { id: 'other-layout', universalIdentifier: 'someone-else' },
  { id: 'cs-shift-layout', universalIdentifier: CS_SHIFT_PAGE_LAYOUT_UID },
];

beforeEach(() => {
  query.mockReset();
  vi.mocked(MetadataApiClient).mockClear();
  resetCsShiftPagePathCache();
});

describe('resolveCsShiftPagePath', () => {
  it('builds the page path from the layout with the CS Shift identifier', async () => {
    query.mockResolvedValue({ getPageLayouts: PAGE_LAYOUTS });

    expect(await resolveCsShiftPagePath()).toBe('/page/cs-shift-layout');
  });

  it('looks the page up once and reuses the answer', async () => {
    query.mockResolvedValue({ getPageLayouts: PAGE_LAYOUTS });

    await resolveCsShiftPagePath();
    await resolveCsShiftPagePath();

    expect(query).toHaveBeenCalledTimes(1);
  });

  it('answers an empty path when the page is not installed', async () => {
    query.mockResolvedValue({ getPageLayouts: [PAGE_LAYOUTS[0]] });

    expect(await resolveCsShiftPagePath()).toBe('');
  });

  it('answers an empty path on failure and retries on the next call', async () => {
    query.mockRejectedValueOnce(new Error('Forbidden'));
    query.mockResolvedValueOnce({ getPageLayouts: PAGE_LAYOUTS });

    expect(await resolveCsShiftPagePath()).toBe('');
    expect(await resolveCsShiftPagePath()).toBe('/page/cs-shift-layout');
  });
});
