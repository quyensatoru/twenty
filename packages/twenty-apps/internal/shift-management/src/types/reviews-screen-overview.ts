import { type ReviewsOverview } from '../utils/build-reviews-overview.util';

export type { ReviewView } from '../utils/build-reviews-overview.util';

// GET /cs-shift/reviews
export type ReviewsScreenOverview = ReviewsOverview & {
  month: string;
  app: string;
  canSync: boolean;
  syncedAt: string | null;
};
