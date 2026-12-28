import { type CrispMessageRow } from '../../types/crisp-message-row';
import { listAllCrispRecords } from './read-crisp-records.util';

// Both link shapes of a review email: .../partner/reviews/<id> and
// .../reviews/<id>/locate. parseReviewEmail makes the real decision; this only
// keeps the read small.
const REVIEW_LINK_PATTERN = '%apps.shopify.com/%reviews/%';
// A removal email has no review link.
const REMOVED_REVIEW_PATTERN = '%deleted their review%';

// The crispMessage rows sent since `from` that link to a Shopify review.
export const listReviewEmailMessages = (
  from: string,
): Promise<CrispMessageRow[]> =>
  listAllCrispRecords<CrispMessageRow>({
    objectName: 'crispMessages',
    filter: {
      and: [
        { sentAt: { gte: from } },
        {
          or: [
            { text: { ilike: REVIEW_LINK_PATTERN } },
            { text: { ilike: REMOVED_REVIEW_PATTERN } },
          ],
        },
      ],
    },
    orderBy: [{ sentAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
  });
