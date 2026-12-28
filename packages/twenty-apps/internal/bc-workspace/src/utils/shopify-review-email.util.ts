export type ShopifyReviewEmail = {
  kind: 'PUBLISHED' | 'UPDATED';
  reviewId: string;
  // Null when the email names no listing and its address serves several apps.
  appName: string | null;
  // Null for an email without a title line (every email since Chatwoot).
  listingName: string | null;
  rating: number;
  shopDomain: string;
  reviewerName: string | null;
  body: string | null;
  reviewUrl: string;
};

// Shopify names the listing, not the app: the CRM app is read from words
// each listing title keeps.
const LISTING_APP_NAMES: { pattern: RegExp; appName: string }[] = [
  { pattern: /withdrawal/i, appName: 'EU' },
  { pattern: /fraud|bot blocker/i, appName: 'FRAUD' },
  { pattern: /bloy|loyalty/i, appName: 'BLOY' },
  { pattern: /subscription/i, appName: 'SUBSCRIPTION' },
  { pattern: /replay|heatmap/i, appName: 'MIDA' },
];

const TITLE_PATTERN =
  /^\s*\*{0,2}\[([^\]]+)\]\s+Review\s+(?:by\s+(.+?)\s+published|updated\s+by\s+(.+?))\s*\*{0,2}\s*$/im;
const NEW_REVIEW_PATTERN = /^\s*New review from\s+([\s\S]{1,160}?)\s*:\s*$/im;
const UPDATED_REVIEW_PATTERN = /^\s*Updated review from\s+([\s\S]{1,160}?)\s*:\s*$/im;
// The MIDA address serves Heatmap, Fraud and EU, so it names no single app.
const BLOY_ADDRESS_PATTERN = /unsubscribe@bloy\.io/i;
const RATING_PATTERN = /^\s*(\d)\s+stars?\s+out\s+of\s+5\s*$/im;
const SHOP_DOMAIN_PATTERN = /^\s*([a-z0-9][a-z0-9-]*\.myshopify\.com)\s*(?:\(\s*https?:|$)/im;
const REVIEW_ID_PATTERN = /apps\.shopify\.com\/(?:partner\/)?reviews\/(\d+)/i;
const BODY_END_MARKERS = [
  'Reply to review',
  'The previous review has been removed',
  'You can reply to the updated review',
  'Go to review',
];

export const looksLikeShopifyReviewEmail = (text: string | null | undefined): boolean =>
  typeof text === 'string' &&
  (TITLE_PATTERN.test(text.slice(0, 400)) ||
    (REVIEW_ID_PATTERN.test(text) &&
      (NEW_REVIEW_PATTERN.test(text) || UPDATED_REVIEW_PATTERN.test(text))));

export const readListingAppName = (listingName: string): string | null =>
  LISTING_APP_NAMES.find(({ pattern }) => pattern.test(listingName))?.appName ?? null;

// The email wraps lines at a fixed width; paragraphs are what the client wrote.
const unwrapParagraphs = (text: string): string =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0)
    .join('\n\n');

const readBody = (text: string, ratingEnd: number): string | null => {
  const rest = text.slice(ratingEnd);
  const end = BODY_END_MARKERS.map((marker) => rest.indexOf(marker))
    .filter((index) => index >= 0)
    .reduce((first, index) => Math.min(first, index), rest.length);
  const body = unwrapParagraphs(rest.slice(0, end));

  return body.length > 0 ? body : null;
};

type ReviewHeading = Pick<
  ShopifyReviewEmail,
  'kind' | 'appName' | 'listingName' | 'reviewerName'
> & {
  // Where the reviewed store, stars and text start.
  start: number;
};

const readHeading = (text: string): ReviewHeading | null => {
  const title = TITLE_PATTERN.exec(text);

  if (title !== null) {
    const listingName = title[1].trim();
    const appName = readListingAppName(listingName);

    return appName === null
      ? null
      : {
          kind: title[3] === undefined ? 'PUBLISHED' : 'UPDATED',
          appName,
          listingName,
          reviewerName: (title[2] ?? title[3] ?? '').trim() || null,
          start: title.index,
        };
  }

  const updated = UPDATED_REVIEW_PATTERN.exec(text);
  const heading = updated ?? NEW_REVIEW_PATTERN.exec(text);

  return heading === null
    ? null
    : {
        kind: updated === null ? 'PUBLISHED' : 'UPDATED',
        appName: BLOY_ADDRESS_PATTERN.test(text) ? 'BLOY' : null,
        listingName: null,
        reviewerName: heading[1].replace(/\s+/g, ' ').trim() || null,
        start: heading.index,
      };
};

export const parseShopifyReviewEmail = (
  text: string | null | undefined,
): ShopifyReviewEmail | null => {
  if (typeof text !== 'string') {
    return null;
  }

  const heading = readHeading(text);

  if (heading === null) {
    return null;
  }

  const { start, ...headingFields } = heading;
  const content = text.slice(start);
  const rating = RATING_PATTERN.exec(content);
  const shopDomain = SHOP_DOMAIN_PATTERN.exec(content);
  const reviewId = REVIEW_ID_PATTERN.exec(content);

  if (rating === null || shopDomain === null || reviewId === null) {
    return null;
  }

  const ratingValue = Number(rating[1]);

  if (ratingValue < 1 || ratingValue > 5) {
    return null;
  }

  return {
    ...headingFields,
    reviewId: reviewId[1],
    rating: ratingValue,
    shopDomain: shopDomain[1].toLowerCase(),
    body: readBody(content, rating.index + rating[0].length),
    reviewUrl: `https://apps.shopify.com/partner/reviews/${reviewId[1]}`,
  };
};
