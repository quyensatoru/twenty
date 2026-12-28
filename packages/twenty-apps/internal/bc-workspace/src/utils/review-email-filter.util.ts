export const buildReviewEmailFilter = (
  shopDomain?: string,
): Record<string, unknown> => {
  const isReviewEmail = {
    or: [
      { text: { ilike: '%] Review by %published%' } },
      { text: { ilike: '%] Review updated by %' } },
      { text: { ilike: '%New review from%apps.shopify.com/%reviews/%' } },
      { text: { ilike: '%Updated review from%apps.shopify.com/%reviews/%' } },
    ],
  };

  return shopDomain === undefined
    ? isReviewEmail
    : { and: [isReviewEmail, { text: { ilike: `%${shopDomain.toLowerCase()}%` } }] };
};
