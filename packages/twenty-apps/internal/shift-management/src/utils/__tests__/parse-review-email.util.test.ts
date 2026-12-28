import { describe, expect, it } from 'vitest';

import {
  parseReviewEmail,
  parseReviewRemovalEmail,
} from '../parse-review-email.util';

// crispMessage 07be787e-281d-568b-aca5-8c24a11060e8 (prod, stars only)
const FRAUD_STARS_ONLY = `**[MIDA Fraud Filter, Bot Blocker] Review by Krescend published**

New review from Krescend:

konopie-zabki.myshopify.com
( https://konopie-zabki.myshopify.com )

★★★★★
5 stars out of 5

Reply to review
( https://apps.shopify.com/partner/reviews/2453482 )

Learn more about managing reviews
( https://shopify.dev/docs/apps/launch/marketing/manage-app-reviews )
 on the Shopify App Store and Shopify's review policies
( https://help.shopify.com/en/partners/help-support/faq/reviews ).

Shopify App Store logo
( https://apps.shopify.com?utm_source=sg&utm_medium=email&utm_content=apps )


Dashboard
( https://app.shopify.com/services/partners?utm_source=sg&utm_medium=email&utm_content=partners )

|
Blog
( https://www.shopify.com/partners/blog/topics/shopify-app-development?utm_source=sg&utm_medium=email&utm_content=blog )

|
API
Reference
( https://shopify.dev/docs/admin-api/rest/reference?utm_source=sg&utm_medium=email&utm_content=docs )
 |
Forums
( https://ecommerce.shopify.com/c/shopify-apis-and-technology?utm_source=sg&utm_medium=email&utm_content=forums )


©Shopify, 151 O’Connor St., Ground floor,
Ottawa, ON, K2P 2L8

To unsubscribe from this group and stop receiving emails from it, send an email to support+unsubscribe@mida-app.io.`;

// crispMessage 802f6402-7920-500d-8a80-acc6c6e33e78 (prod, stars only)
const MIDA_STARS_ONLY = `**[MIDA Replay, Heatmap & Insight] Review by Karen Ryan Art published**

New review from Karen Ryan Art:

tgxqxs-gf.myshopify.com
( https://tgxqxs-gf.myshopify.com )

★★★★★
5 stars out of 5

Reply to review
( https://apps.shopify.com/partner/reviews/2453175 )

Learn more about managing reviews
( https://shopify.dev/docs/apps/launch/marketing/manage-app-reviews )
 on the Shopify App Store and Shopify's review policies
( https://help.shopify.com/en/partners/help-support/faq/reviews ).

Shopify App Store logo
( https://apps.shopify.com?utm_source=sg&utm_medium=email&utm_content=apps )


Dashboard
( https://app.shopify.com/services/partners?utm_source=sg&utm_medium=email&utm_content=partners )

|
Blog
( https://www.shopify.com/partners/blog/topics/shopify-app-development?utm_source=sg&utm_medium=email&utm_content=blog )

|
API
Reference
( https://shopify.dev/docs/admin-api/rest/reference?utm_source=sg&utm_medium=email&utm_content=docs )
 |
Forums
( https://ecommerce.shopify.com/c/shopify-apis-and-technology?utm_source=sg&utm_medium=email&utm_content=forums )


©Shopify, 151 O’Connor St., Ground floor,
Ottawa, ON, K2P 2L8

To unsubscribe from this group and stop receiving emails from it, send an email to support+unsubscribe@mida-app.io.`;

// crispMessage 8d086a54-6b26-50a0-aaa2-7cd9cc5ec528 (prod, body repeated before "New review from")
const MIDA_WITH_BODY = `**[MIDA Replay, Heatmap & Insight] Review by Chosen Not Chased published**

Super easy to set up, and the live replays are honestly
addictive. You can literally watch in real time what people look
at and where they drop off. Watching those recordings is what
showed me what to fix on my page, and it helped me get my first
sales. Support was quick and friendly too. Highly recommend for
any store!

New review from Chosen Not Chased:

yqqtkf-sq.myshopify.com
( https://yqqtkf-sq.myshopify.com )

★★★★★
5 stars out of 5

Super easy to set up, and the live replays are
honestly addictive. You can literally watch in real time what
people look at and where they drop off. Watching those recordings
is what showed me what to fix on my page, and it helped me get my
first sales. Support was quick and friendly too. Highly recommend
for any store!

Reply to review
( https://apps.shopify.com/partner/reviews/2452669 )

Learn more about managing reviews
( https://shopify.dev/docs/apps/launch/marketing/manage-app-reviews )
 on the Shopify App Store and Shopify's review policies
( https://help.shopify.com/en/partners/help-support/faq/reviews ).

Shopify App Store logo
( https://apps.shopify.com?utm_source=sg&utm_medium=email&utm_content=apps )


Dashboard
( https://app.shopify.com/services/partners?utm_source=sg&utm_medium=email&utm_content=partners )

|
Blog
( https://www.shopify.com/partners/blog/topics/shopify-app-development?utm_source=sg&utm_medium=email&utm_content=blog )

|
API
Reference
( https://shopify.dev/docs/admin-api/rest/reference?utm_source=sg&utm_medium=email&utm_content=docs )
 |
Forums
( https://ecommerce.shopify.com/c/shopify-apis-and-technology?utm_source=sg&utm_medium=email&utm_content=forums )


©Shopify, 151 O’Connor St., Ground floor,
Ottawa, ON, K2P 2L8

To unsubscribe from this group and stop receiving emails from it, send an email to support+unsubscribe@mida-app.io.`;

// Modeled on a Shopify "updated review" email: the new rating comes first,
// then the removed review.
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

Shopify App Store logo`;

// Shape of an email mirrored through Chatwoot: no title line, the body first,
// and the shop link on the domain line.
const CHATWOOT_BLOY = `Chloe and Sam were both very helpful with resolving our
issue. Thank you very much!

New review from Blue Kettle :

blue-kettle.myshopify.com ( https://blue-kettle.myshopify.com ) 

★★★★★
5 stars out of 5

Chloe and Sam were both very helpful with resolving
our issue. Thank you very much!

Reply to review 
( https://apps.shopify.com/partner/reviews/2461431 )

To unsubscribe from this group and stop receiving emails from it, send an email to support+unsubscribe@bloy.io.`;

const CHATWOOT_REMOVED = `Setting up rewards is simple.

A Little Kettle Shop deleted their review of BLOY
Loyalty Points & Rewards:

little-kettle.myshopify.com 
( https://little-kettle.myshopify.com )

★★★★★
5 stars out of 5

Setting up rewards is simple.

This review has been removed from the Shopify App
Store.

View all reviews 
( https://apps.shopify.com/bloy-loyalty#adp-reviews )`;

const withListing = (listing: string): string | undefined =>
  parseReviewEmail(
    FRAUD_STARS_ONLY.replace('MIDA Fraud Filter, Bot Blocker', listing),
  )?.appName;

describe('parseReviewEmail', () => {
  it('reads a stars-only review of the Fraud listing', () => {
    expect(parseReviewEmail(FRAUD_STARS_ONLY)).toEqual({
      appName: 'FRAUD',
      listingName: 'MIDA Fraud Filter, Bot Blocker',
      storeName: 'Krescend',
      shopDomain: 'konopie-zabki.myshopify.com',
      rating: 5,
      body: '',
      isUpdate: false,
      externalId: '2453482',
      reviewUrl: 'https://apps.shopify.com/partner/reviews/2453482',
    });
  });

  it('reads a stars-only review of the Replay listing', () => {
    expect(parseReviewEmail(MIDA_STARS_ONLY)).toMatchObject({
      appName: 'MIDA',
      storeName: 'Karen Ryan Art',
      shopDomain: 'tgxqxs-gf.myshopify.com',
      rating: 5,
      body: '',
      isUpdate: false,
      externalId: '2453175',
    });
  });

  it('returns the body once, unwrapped, when the email repeats it', () => {
    const review = parseReviewEmail(MIDA_WITH_BODY);

    expect(review).toMatchObject({
      appName: 'MIDA',
      storeName: 'Chosen Not Chased',
      shopDomain: 'yqqtkf-sq.myshopify.com',
      rating: 5,
      externalId: '2452669',
    });
    expect(review?.body).toBe(
      'Super easy to set up, and the live replays are honestly addictive. You can literally watch in real time what people look at and where they drop off. Watching those recordings is what showed me what to fix on my page, and it helped me get my first sales. Support was quick and friendly too. Highly recommend for any store!',
    );
  });

  it('keeps paragraph breaks of a review body', () => {
    const text = MIDA_WITH_BODY.replace(
      'Super easy to set up, and the live replays are\nhonestly addictive. You can',
      'Super easy to set up.\n\nYou can',
    );

    expect(parseReviewEmail(text)?.body).toMatch(
      /^Super easy to set up\.\n\nYou can literally/,
    );
  });

  it('takes the new rating of an updated review and ignores the old one', () => {
    expect(parseReviewEmail(UPDATED)).toMatchObject({
      appName: 'BLOY',
      storeName: 'Fast Wheels',
      rating: 2,
      body: '',
      isUpdate: true,
      externalId: '2172133',
      reviewUrl: 'https://apps.shopify.com/partner/reviews/2172133',
    });
  });

  it.each([
    ['MIDA Replay, Heatmap & Insight', 'MIDA'],
    ['MIDA Fraud Filter, Bot Blocker', 'FRAUD'],
    ['BLOY Loyalty Points & Rewards', 'BLOY'],
    ['MIDA EU Withdrawal Button', 'EU'],
    ['MIDA EU Withdrawal', 'EU'],
  ])('maps the listing %s to %s', (listing, appName) => {
    expect(withListing(listing)).toBe(appName);
  });

  it.each([
    'BLOY Subscription',
    'BLOY Loyalty Program Pro',
    'Fraud Shield',
    'Heatmap Insight Tool',
    'Some Other App',
  ])('keeps the listing name %s as the app name', (listing) => {
    expect(withListing(listing)).toBe(listing);
  });

  it('reads an email without a title line and tells BLOY from its address', () => {
    expect(parseReviewEmail(CHATWOOT_BLOY)).toEqual({
      appName: 'BLOY',
      listingName: '',
      storeName: 'Blue Kettle',
      shopDomain: 'blue-kettle.myshopify.com',
      rating: 5,
      body: 'Chloe and Sam were both very helpful with resolving our issue. Thank you very much!',
      isUpdate: false,
      externalId: '2461431',
      reviewUrl: 'https://apps.shopify.com/partner/reviews/2461431',
    });
  });

  it('leaves the app empty for the address the MIDA apps share', () => {
    expect(
      parseReviewEmail(CHATWOOT_BLOY.replace('@bloy.io', '@mida-app.io'))
        ?.appName,
    ).toBe('');
  });

  it('reads an updated review without a title line', () => {
    expect(
      parseReviewEmail(UPDATED.slice(UPDATED.indexOf('Updated review'))),
    ).toMatchObject({ isUpdate: true, rating: 2, storeName: 'Fast Wheels' });
  });

  it('tells a removal apart from a new review', () => {
    expect(parseReviewEmail(CHATWOOT_REMOVED)).toBeNull();
    expect(parseReviewRemovalEmail(CHATWOOT_BLOY)).toBeNull();
    expect(parseReviewRemovalEmail(CHATWOOT_REMOVED)).toEqual({
      appName: 'BLOY',
      storeName: 'A Little Kettle Shop',
      shopDomain: 'little-kettle.myshopify.com',
    });
  });

  it('returns null for an ordinary customer message', () => {
    expect(parseReviewEmail('Hi, can you review my settings?')).toBeNull();
    expect(parseReviewEmail('')).toBeNull();
    expect(parseReviewEmail(null)).toBeNull();
    expect(parseReviewEmail(undefined)).toBeNull();
  });

  it('returns null when a required part of the email is missing', () => {
    expect(
      parseReviewEmail(FRAUD_STARS_ONLY.replace(/\d stars? out of 5/, '')),
    ).toBeNull();
    expect(
      parseReviewEmail(FRAUD_STARS_ONLY.replace(/reviews\/\d+/, 'reviews/x')),
    ).toBeNull();
    expect(
      parseReviewEmail(
        FRAUD_STARS_ONLY.replace('konopie-zabki.myshopify.com', 'example.com'),
      ),
    ).toBeNull();
  });
});
