export type AppReviewRow = {
  id: string;
  appName: string | null;
  externalId: string | null;
  storeName: string | null;
  shopDomain: string | null;
  rating: number | null;
  body: string | null;
  isUpdate: boolean;
  publishedAt: string | null;
  lastEmailAt: string | null;
  reviewUrl: string | null;
  crispMessageId: string | null;
  originalRating: number | null;
  ratingCountedAt: string | null;
  // When the merchant deleted the review from the App Store.
  removedAt: string | null;
  // workspaceMember id of the one CS the review counts for.
  csMemberId: string | null;
  // DUPLICATE or NO_CS: the review counts for nobody.
  bonusDecision: string | null;
  isDeductionExempt: boolean;
};
