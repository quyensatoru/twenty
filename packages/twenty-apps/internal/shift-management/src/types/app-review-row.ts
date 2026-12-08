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
};
