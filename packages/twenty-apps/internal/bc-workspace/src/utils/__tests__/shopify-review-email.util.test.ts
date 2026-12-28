import { describe, expect, it } from 'vitest';

import {
  looksLikeShopifyReviewEmail,
  parseShopifyReviewEmail,
} from '../shopify-review-email.util';

const FOOTER = `Learn more about managing reviews
( https://shopify.dev/docs/apps/launch/marketing/manage-app-reviews )
 on the Shopify App Store and Shopify's review policies
( https://help.shopify.com/en/partners/help-support/faq/reviews ).

Shopify App Store logo
( https://apps.shopify.com?utm_source=sg&utm_medium=email&utm_content=apps )`;

const PUBLISHED_WITH_BODY = `**[MIDA Replay, Heatmap & Insight] Review by Blue Kettle published**

Super easy to set up, and the live replays are honestly
addictive.

New review from Blue Kettle:

blue-kettle.myshopify.com
( https://blue-kettle.myshopify.com )

★★★★★
5 stars out of 5

Super easy to set up, and the live replays are
honestly addictive.

Support was quick
and friendly too.

Reply to review
( https://apps.shopify.com/partner/reviews/2452669 )

${FOOTER}`;

const PUBLISHED_WITHOUT_BODY = `**[MIDA Fraud Filter, Bot Blocker] Review by Green Leaf published**

New review from Green Leaf:

Green-Leaf.myshopify.com
( https://green-leaf.myshopify.com )

★★★★★
1 star out of 5

Reply to review
( https://apps.shopify.com/partner/reviews/2453482 )

${FOOTER}`;

const UPDATED = `**[BLOY Loyalty Points & Rewards] Review updated by Fast Wheels**

Updated review from Fast Wheels:

fast-wheels.myshopify.com
( https://fast-wheels.myshopify.com )

★★★★★
2 stars out of 5

The previous review has been removed from the
Shopify App Store. Here's the old review:

★★★★★
5 stars out of 5

Great app, excellent support.

You can reply to the updated review, or edit
your existing reply if the content is no longer relevant.

Go to review
( https://apps.shopify.com/reviews/2172133/locate )

${FOOTER}`;

// Mirrored through Chatwoot: no title line, the body first, and the shop link
// on the domain line.
const CHATWOOT_BLOY = `${'Chloe and Sam were both very helpful with our issue. '.repeat(12)}

New review from Blue
Kettle :

blue-kettle.myshopify.com ( https://blue-kettle.myshopify.com ) 

★★★★★
5 stars out of 5

Chloe and Sam were both very helpful with
our issue.

Reply to review 
( https://apps.shopify.com/partner/reviews/2461431 )

To unsubscribe from this group and stop receiving emails from it, send an email to support+unsubscribe@bloy.io.`;

const CHATWOOT_REMOVED = `A Little Kettle Shop deleted their review of BLOY
Loyalty Points & Rewards:

little-kettle.myshopify.com 
( https://little-kettle.myshopify.com )

★★★★★
5 stars out of 5

This review has been removed from the Shopify App
Store.`;

describe('parseShopifyReviewEmail', () => {
  it('reads a published review with its body unwrapped', () => {
    expect(parseShopifyReviewEmail(PUBLISHED_WITH_BODY)).toEqual({
      kind: 'PUBLISHED',
      reviewId: '2452669',
      appName: 'MIDA',
      listingName: 'MIDA Replay, Heatmap & Insight',
      rating: 5,
      shopDomain: 'blue-kettle.myshopify.com',
      reviewerName: 'Blue Kettle',
      body: 'Super easy to set up, and the live replays are honestly addictive.\n\nSupport was quick and friendly too.',
      reviewUrl: 'https://apps.shopify.com/partner/reviews/2452669',
    });
  });

  it('reads the real rating, not the five star glyphs, and keeps no empty body', () => {
    const review = parseShopifyReviewEmail(PUBLISHED_WITHOUT_BODY);

    expect(review?.rating).toBe(1);
    expect(review?.appName).toBe('FRAUD');
    expect(review?.shopDomain).toBe('green-leaf.myshopify.com');
    expect(review?.body).toBeNull();
  });

  it('takes the new rating of an updated review and ignores the old one', () => {
    const review = parseShopifyReviewEmail(UPDATED);

    expect(review?.kind).toBe('UPDATED');
    expect(review?.rating).toBe(2);
    expect(review?.appName).toBe('BLOY');
    expect(review?.reviewerName).toBe('Fast Wheels');
    expect(review?.reviewId).toBe('2172133');
    expect(review?.body).toBeNull();
  });

  it('maps every listing to its CRM app', () => {
    const withListing = (listing: string) =>
      parseShopifyReviewEmail(PUBLISHED_WITHOUT_BODY.replace('MIDA Fraud Filter, Bot Blocker', listing))
        ?.appName;

    expect(withListing('MIDA EU Withdrawal Button ')).toBe('EU');
    expect(withListing('Some Other App')).toBeUndefined();
  });

  it('reads an email without a title line and tells BLOY from its address', () => {
    expect(looksLikeShopifyReviewEmail(CHATWOOT_BLOY)).toBe(true);
    expect(parseShopifyReviewEmail(CHATWOOT_BLOY)).toEqual({
      kind: 'PUBLISHED',
      reviewId: '2461431',
      appName: 'BLOY',
      listingName: null,
      rating: 5,
      shopDomain: 'blue-kettle.myshopify.com',
      reviewerName: 'Blue Kettle',
      body: 'Chloe and Sam were both very helpful with our issue.',
      reviewUrl: 'https://apps.shopify.com/partner/reviews/2461431',
    });
  });

  it('leaves the app empty for the address the MIDA apps share', () => {
    const review = parseShopifyReviewEmail(CHATWOOT_BLOY.replace('@bloy.io', '@mida-app.io'));

    expect(review?.reviewId).toBe('2461431');
    expect(review?.appName).toBeNull();
  });

  it('reads an updated review without a title line', () => {
    expect(
      parseShopifyReviewEmail(UPDATED.slice(UPDATED.indexOf('Updated review'))),
    ).toMatchObject({ kind: 'UPDATED', rating: 2, reviewerName: 'Fast Wheels' });
  });

  it('does not take a removal for a review', () => {
    expect(looksLikeShopifyReviewEmail(CHATWOOT_REMOVED)).toBe(false);
    expect(parseShopifyReviewEmail(CHATWOOT_REMOVED)).toBeNull();
  });

  it('skips ordinary chat messages', () => {
    expect(looksLikeShopifyReviewEmail('Hi, can you review my settings?')).toBe(false);
    expect(looksLikeShopifyReviewEmail(UPDATED)).toBe(true);
    expect(parseShopifyReviewEmail('Hi, can you review my settings?')).toBeNull();
  });
});
