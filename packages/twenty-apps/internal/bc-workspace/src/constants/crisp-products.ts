// Products that share one Crisp website; the session flags cannot always tell
// them apart, so the AI picks between them.
export const SHARED_CRISP_PRODUCT_GROUPS: readonly (readonly string[])[] = [
  ['MIDA', 'FRAUD'],
  ['BLOY', 'EU'],
];

export const CRISP_PRODUCT_DESCRIPTIONS: Record<string, string> = {
  MIDA: 'MIDA heatmap & session replay: recordings, heatmaps, click and scroll tracking, page analytics.',
  FRAUD: 'MIDA Fraud: fraud detection, order risk scoring, blocking or cancelling fraudulent orders and customers.',
  BLOY: 'BLOY loyalty & rewards: points, VIP tiers, referrals, reward redemption, loyalty widget.',
  EU: 'EU withdrawal: the EU right of withdrawal button and form, order cancellation and withdrawal requests.',
};
