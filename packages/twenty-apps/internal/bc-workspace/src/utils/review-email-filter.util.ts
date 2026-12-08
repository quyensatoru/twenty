export const buildReviewEmailFilter = (
  shopDomain?: string,
): Record<string, unknown> => {
  const isReviewEmail = {
    or: [
      { text: { ilike: '%] Review by %published%' } },
      { text: { ilike: '%] Review updated by %' } },
    ],
  };

  return shopDomain === undefined
    ? isReviewEmail
    : { and: [isReviewEmail, { text: { ilike: `%${shopDomain.toLowerCase()}%` } }] };
};
