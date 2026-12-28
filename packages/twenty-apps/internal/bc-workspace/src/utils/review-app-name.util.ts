import { type BcReviewRecord, type MerchantRecord } from '../types/bc-records';

// BLOY emails are recognised by their address, so an email whose app is
// unknown is about any other app.
const isCandidateApp = (appName: string | null | undefined): appName is string =>
  typeof appName === 'string' && appName.length > 0 && appName.toUpperCase() !== 'BLOY';

export const inferReviewAppName = (
  merchants: Pick<MerchantRecord, 'app' | 'using'>[],
): string | null => {
  const readAppNames = (rows: Pick<MerchantRecord, 'app' | 'using'>[]): string[] => [
    ...new Set(
      rows
        .map((merchant) => merchant.app?.name)
        .filter(isCandidateApp)
        .map((appName) => appName.toUpperCase()),
    ),
  ];
  const inUse = readAppNames(merchants.filter((merchant) => merchant.using === true));
  const appNames = inUse.length > 0 ? inUse : readAppNames(merchants);

  return appNames.length === 1 ? appNames[0] : null;
};

// `reviews` come latest first.
export const findReplacedReview = <TReview extends Pick<BcReviewRecord, 'appName'>>(
  reviews: TReview[],
  appName: string | null,
): TReview | null => {
  if (appName !== null) {
    return reviews.find((review) => review.appName === appName) ?? null;
  }

  const candidates = reviews.filter((review) => review.appName?.toUpperCase() !== 'BLOY');

  return candidates.length === 1 ? candidates[0] : null;
};
