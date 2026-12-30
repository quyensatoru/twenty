import { describe, expect, it } from 'vitest';

import {
  buildContactFilters,
  buildSegmentFilter,
  DEFAULT_CONTACT_FILTERS,
  isInIds,
  NO_OWNER,
} from '../contact-list-query';

describe('contact list query', () => {
  it('opens merchants on the high-value plans and partners on everyone', () => {
    expect(buildContactFilters('prospect', DEFAULT_CONTACT_FILTERS)).toEqual([
      { shopifyPlan: { in: expect.arrayContaining(['ADVANCED', 'PLUS']) } },
    ]);
    expect(buildContactFilters('partner', DEFAULT_CONTACT_FILTERS)).toEqual([]);
  });

  it('searches wildcards as plain characters', () => {
    const [search] = buildContactFilters('partner', {
      ...DEFAULT_CONTACT_FILTERS,
      search: ' 50%_off ',
    });

    expect(JSON.stringify(search)).toContain(
      JSON.stringify('%50\\%\\_off%').slice(1, -1),
    );
  });

  it('finds the records nobody owns', () => {
    expect(
      buildContactFilters('partner', {
        ...DEFAULT_CONTACT_FILTERS,
        ownerId: NO_OWNER,
      }),
    ).toEqual([{ ownerId: { is: 'NULL' } }]);
  });

  it('matches nothing, not everything, for an empty list of ids', () => {
    expect(isInIds([])).toEqual({ id: { in: [expect.any(String)] } });
    expect(
      buildSegmentFilter('prospect', 'due', {
        today: '2026-12-30',
        dueMerchantIds: [],
      }),
    ).toEqual([isInIds([])]);
  });
});
