export type ParsedReview = {
  // Empty when the email names no listing and its address does not tell.
  appName: string;
  // Empty for an email without a title line (every email since Chatwoot).
  listingName: string;
  storeName: string;
  shopDomain: string;
  rating: number;
  // Empty when the merchant left stars only.
  body: string;
  isUpdate: boolean;
  externalId: string;
  reviewUrl: string;
};

// Shopify names the listing, not the app. Only these listings map to an app;
// any other keeps its own name so a new listing shows up as itself.
const APP_NAMES_BY_LISTING_NAME: Record<string, string> = {
  'mida replay, heatmap & insight': 'MIDA',
  'mida fraud filter, bot blocker': 'FRAUD',
  'bloy loyalty points & rewards': 'BLOY',
};
const EU_LISTING_NAME_PREFIX = 'mida eu withdrawal';

const TITLE_PATTERN =
  /^\s*\*{0,2}\[([^\]]+)\]\s+Review\s+(?:by\s+(.+?)\s+published|updated\s+by\s+(.+?))\s*\*{0,2}\s*$/im;
const NEW_REVIEW_PATTERN = /^\s*New review from\s+([\s\S]{1,160}?)\s*:\s*$/im;
const UPDATED_REVIEW_PATTERN =
  /^\s*Updated review from\s+([\s\S]{1,160}?)\s*:\s*$/im;
const REMOVED_REVIEW_PATTERN =
  /^[^\S\n]*(\S.*?)\s+deleted\s+their\s+review\s+of\s+([\s\S]{1,160}?)\s*:\s*$/im;
// The MIDA address serves Heatmap, Fraud and EU, so it names no single app.
const BLOY_ADDRESS_PATTERN = /unsubscribe@bloy\.io/i;
const RATING_PATTERN = /^\s*(\d)\s+stars?\s+out\s+of\s+5\s*$/im;
const SHOP_DOMAIN_PATTERN =
  /^\s*([a-z0-9][a-z0-9-]*\.myshopify\.com)\s*(?:\(\s*https?:|$)/im;
const REVIEW_ID_PATTERN = /apps\.shopify\.com\/(?:partner\/)?reviews\/(\d+)/i;
const BODY_END_MARKERS = [
  'Reply to review',
  'The previous review has been removed',
  'You can reply to the updated review',
  'Go to review',
];

const readListingAppName = (listingName: string): string => {
  const normalized = listingName.toLowerCase();

  if (normalized.startsWith(EU_LISTING_NAME_PREFIX)) {
    return 'EU';
  }

  return APP_NAMES_BY_LISTING_NAME[normalized] ?? listingName;
};

// The email wraps lines at a fixed width; paragraphs are what the merchant wrote.
const unwrapParagraphs = (text: string): string =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0)
    .join('\n\n');

const readBody = (text: string, ratingEnd: number): string => {
  const rest = text.slice(ratingEnd);
  const end = BODY_END_MARKERS.map((marker) => rest.indexOf(marker))
    .filter((index) => index >= 0)
    .reduce((first, index) => Math.min(first, index), rest.length);

  return unwrapParagraphs(rest.slice(0, end));
};

const unwrapLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

type ReviewHeading = {
  appName: string;
  listingName: string;
  storeName: string;
  isUpdate: boolean;
  // Where the reviewed store, stars and text start.
  start: number;
};

const readHeading = (text: string): ReviewHeading | null => {
  const title = TITLE_PATTERN.exec(text);

  if (title !== null) {
    const listingName = title[1].trim();

    return {
      appName: readListingAppName(listingName),
      listingName,
      storeName: (title[2] ?? title[3] ?? '').trim(),
      isUpdate: title[3] !== undefined,
      start: title.index,
    };
  }

  const updated = UPDATED_REVIEW_PATTERN.exec(text);
  const heading = updated ?? NEW_REVIEW_PATTERN.exec(text);

  return heading === null
    ? null
    : {
        appName: BLOY_ADDRESS_PATTERN.test(text) ? 'BLOY' : '',
        listingName: '',
        storeName: unwrapLine(heading[1]),
        isUpdate: updated !== null,
        start: heading.index,
      };
};

export type ReviewRemoval = {
  appName: string;
  storeName: string;
  shopDomain: string;
};

// "X deleted their review of <listing>": it carries no review id.
export const parseReviewRemovalEmail = (
  text: string | null | undefined,
): ReviewRemoval | null => {
  if (typeof text !== 'string') {
    return null;
  }

  const removal = REMOVED_REVIEW_PATTERN.exec(text);

  if (removal === null) {
    return null;
  }

  const shopDomain = SHOP_DOMAIN_PATTERN.exec(text.slice(removal.index));

  return shopDomain === null
    ? null
    : {
        appName: readListingAppName(unwrapLine(removal[2])),
        storeName: unwrapLine(removal[1]),
        shopDomain: shopDomain[1].toLowerCase(),
      };
};

// A Shopify App Store review email as Crisp stores it in crispMessage.text, or
// null for any other message.
export const parseReviewEmail = (
  text: string | null | undefined,
): ParsedReview | null => {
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
    shopDomain: shopDomain[1].toLowerCase(),
    rating: ratingValue,
    body: readBody(content, rating.index + rating[0].length),
    externalId: reviewId[1],
    reviewUrl: `https://apps.shopify.com/partner/reviews/${reviewId[1]}`,
  };
};
