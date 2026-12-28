import { describe, expect, it } from 'vitest';

import { buildReviewEmailFilter } from '../review-email-filter.util';

const REVIEW_EMAIL_FILTER = {
  or: [
    { text: { ilike: '%] Review by %published%' } },
    { text: { ilike: '%] Review updated by %' } },
    { text: { ilike: '%New review from%apps.shopify.com/%reviews/%' } },
    { text: { ilike: '%Updated review from%apps.shopify.com/%reviews/%' } },
  ],
};

describe('buildReviewEmailFilter', () => {
  it('matches every published or updated review email without a shop', () => {
    expect(buildReviewEmailFilter()).toEqual(REVIEW_EMAIL_FILTER);
  });

  it('narrows to the emails that name the shop, case-insensitively', () => {
    expect(buildReviewEmailFilter('Dwnsim-15.myshopify.com')).toEqual({
      and: [REVIEW_EMAIL_FILTER, { text: { ilike: '%dwnsim-15.myshopify.com%' } }],
    });
  });
});
