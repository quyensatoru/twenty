export type PlanSnapshotMerchant = {
  id: string;
  using: boolean | null;
  pricingPlan: string | null;
  planStartedAt: string | null;
  installedAt: string | null;
  vipClientId: string | null;
  app: { name: string | null } | null;
};

export type PlanSnapshot = {
  vipClientId: string;
  merchantId: string;
  appName: string;
  plan: string;
  occurredAt: string;
  externalId: string;
};

export const buildPlanSnapshotTitle = (appName: string, plan: string): string =>
  `${appName} on plan ${plan}`;

export const buildSubscriptionLogKey = (
  vipClientId: string,
  appName: string | null,
): string => `${vipClientId}:${(appName ?? '').toUpperCase()}`;

// An app with any subscription log on the client already shows its plan in
// the timeline, so only apps that never changed since joining VIP get one.
export const selectPlanSnapshots = ({
  merchants,
  vipClientCreatedAt,
  loggedKeys,
}: {
  merchants: PlanSnapshotMerchant[];
  vipClientCreatedAt: Map<string, string>;
  loggedKeys: Set<string>;
}): PlanSnapshot[] =>
  merchants.flatMap((merchant) => {
    const appName = merchant.app?.name ?? null;
    const createdAt =
      merchant.vipClientId === null ? undefined : vipClientCreatedAt.get(merchant.vipClientId);

    if (
      merchant.vipClientId === null ||
      createdAt === undefined ||
      appName === null ||
      merchant.using === false ||
      merchant.pricingPlan === null ||
      loggedKeys.has(buildSubscriptionLogKey(merchant.vipClientId, appName))
    ) {
      return [];
    }

    return [
      {
        vipClientId: merchant.vipClientId,
        merchantId: merchant.id,
        appName,
        plan: merchant.pricingPlan,
        occurredAt: merchant.planStartedAt ?? merchant.installedAt ?? createdAt,
        externalId: `plan-snapshot:${merchant.vipClientId}:${merchant.id}`,
      },
    ];
  });
