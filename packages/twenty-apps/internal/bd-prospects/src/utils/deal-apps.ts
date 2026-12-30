import { isSellableAppKey } from '../constants/registered-apps';
import { UPSELL_DEAL_DEFAULT_STAGE } from '../constants/pipeline-stages';
import { type AppRow, type Connection } from './api-types';
import { toAppKey } from './app-key';
import { type BdMerchant, isDealOpen } from './bd-contact';
import { type OutreachClient } from './outreach-client';

const APP_PAGE_SIZE = 100;

export type SellableAppRecord = { id: string; name: string };

export const fetchSellableApps = async (
  client: OutreachClient,
): Promise<SellableAppRecord[]> => {
  const { apps } = await client.query<{ apps: Connection<AppRow> }>({
    apps: {
      __args: { first: APP_PAGE_SIZE },
      edges: { node: { id: true, name: true } },
    },
  });

  return apps.edges.flatMap(({ node }) => {
    const key = node.name === null ? null : toAppKey(node.name);

    return key !== null && node.name !== null && isSellableAppKey(key)
      ? [{ id: node.id, name: node.name }]
      : [];
  });
};

// One open deal per app is enough: a second one would split its history.
export const getAppsWithoutOpenDeal = (
  apps: SellableAppRecord[],
  { deals }: Pick<BdMerchant, 'deals'>,
): SellableAppRecord[] =>
  apps.filter(
    ({ id }) => !deals.some((deal) => deal.appId === id && isDealOpen(deal)),
  );

export const createDeal = (
  client: OutreachClient,
  {
    dealId,
    merchant,
    app,
    ownerId,
  }: {
    dealId: string;
    merchant: Pick<BdMerchant, 'id' | 'website' | 'name'>;
    app: SellableAppRecord;
    ownerId: string | null;
  },
) =>
  client.mutation({
    createUpsellDeal: {
      __args: {
        data: {
          id: dealId,
          name: `${merchant.website ?? merchant.name} to ${app.name}`,
          stage: UPSELL_DEAL_DEFAULT_STAGE,
          prospectId: merchant.id,
          targetAppId: app.id,
          ownerId,
        },
      },
      id: true,
    },
  });
