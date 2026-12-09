import { type ApiClient } from '../../types/api-client';
import { type MerchantRecord } from '../../types/bc-records';
import {
  buildPlanSnapshotTitle,
  buildSubscriptionLogKey,
  selectPlanSnapshots,
} from '../../utils/plan-snapshot.util';
import { recordActivity } from './activity-store.util';
import { listAllRecords } from './list-all-records.util';
import { normalizeMerchant, resolveMerchantSelection } from './merchant-fields.util';

const VIP_CLIENT_CHUNK = 200;

const loadSubscriptionLogKeys = async (
  client: ApiClient,
  vipClientIds: string[],
): Promise<Set<string>> => {
  const keys = new Set<string>();

  for (let index = 0; index < vipClientIds.length; index += VIP_CLIENT_CHUNK) {
    const activities = await listAllRecords<{ vipClientId: string | null; appName: string | null }>({
      client,
      pluralName: 'bcActivities',
      filter: {
        activityType: { eq: 'SUBSCRIPTION' },
        vipClientId: { in: vipClientIds.slice(index, index + VIP_CLIENT_CHUNK) },
      },
      selection: { vipClientId: true, appName: true },
    });

    for (const activity of activities) {
      if (activity.vipClientId !== null) {
        keys.add(buildSubscriptionLogKey(activity.vipClientId, activity.appName));
      }
    }
  }

  return keys;
};

// The plan each app was on when the shop became VIP: plan changes before that
// were never logged, so without this the timeline shows no plan at all.
export const recordPlanSnapshots = async ({
  client,
  vipClients,
  merchants,
  limit = Number.POSITIVE_INFINITY,
}: {
  client: ApiClient;
  vipClients: { id: string; createdAt: string }[];
  merchants: MerchantRecord[];
  limit?: number;
}): Promise<number> => {
  if (vipClients.length === 0 || merchants.length === 0) {
    return 0;
  }

  const snapshots = selectPlanSnapshots({
    merchants: merchants.map(normalizeMerchant),
    vipClientCreatedAt: new Map(vipClients.map((vipClient) => [vipClient.id, vipClient.createdAt])),
    loggedKeys: await loadSubscriptionLogKeys(
      client,
      vipClients.map((vipClient) => vipClient.id),
    ),
  });
  let created = 0;

  for (const snapshot of snapshots.slice(0, limit)) {
    const { isNew } = await recordActivity(client, {
      vipClientId: snapshot.vipClientId,
      type: 'SUBSCRIPTION',
      title: buildPlanSnapshotTitle(snapshot.appName, snapshot.plan),
      direction: 'INTERNAL',
      topic: 'GENERAL',
      occurredAt: snapshot.occurredAt,
      appName: snapshot.appName,
      externalId: snapshot.externalId,
      metadata: { merchantId: snapshot.merchantId, plan: snapshot.plan },
    });

    created += isNew ? 1 : 0;
  }

  return created;
};

export const listVipMerchants = async (
  client: ApiClient,
  filter: Record<string, unknown>,
): Promise<MerchantRecord[]> =>
  listAllRecords<MerchantRecord>({
    client,
    pluralName: 'merchants',
    filter,
    selection: await resolveMerchantSelection(client),
  });
