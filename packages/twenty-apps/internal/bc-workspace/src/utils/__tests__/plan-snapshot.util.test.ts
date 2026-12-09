import { describe, expect, it } from 'vitest';

import {
  type PlanSnapshotMerchant,
  buildSubscriptionLogKey,
  selectPlanSnapshots,
} from '../plan-snapshot.util';

const VIP_CLIENT_ID = 'vip-1';
const CREATED_AT = '2026-11-17T02:59:37.672Z';

const merchant = (overrides: Partial<PlanSnapshotMerchant>): PlanSnapshotMerchant => ({
  id: 'merchant-1',
  using: true,
  pricingPlan: 'SS_ENTERPRISE',
  planStartedAt: '2026-11-06T14:06:58.410Z',
  installedAt: '2026-10-14T05:02:12.623Z',
  vipClientId: VIP_CLIENT_ID,
  app: { name: 'MIDA' },
  ...overrides,
});

const select = (merchants: PlanSnapshotMerchant[], loggedKeys: string[] = []) =>
  selectPlanSnapshots({
    merchants,
    vipClientCreatedAt: new Map([[VIP_CLIENT_ID, CREATED_AT]]),
    loggedKeys: new Set(loggedKeys),
  });

describe('selectPlanSnapshots', () => {
  it('records the plan a VIP app is on, dated from the plan start', () => {
    expect(select([merchant({})])).toEqual([
      {
        vipClientId: VIP_CLIENT_ID,
        merchantId: 'merchant-1',
        appName: 'MIDA',
        plan: 'SS_ENTERPRISE',
        occurredAt: '2026-11-06T14:06:58.410Z',
        externalId: 'plan-snapshot:vip-1:merchant-1',
      },
    ]);
  });

  it('falls back to the install date, then to when the shop became VIP', () => {
    expect(select([merchant({ planStartedAt: null })])[0].occurredAt).toBe(
      '2026-10-14T05:02:12.623Z',
    );
    expect(
      select([merchant({ planStartedAt: null, installedAt: null })])[0].occurredAt,
    ).toBe(CREATED_AT);
  });

  it('skips apps that already have a subscription log on the client', () => {
    expect(select([merchant({})], [buildSubscriptionLogKey(VIP_CLIENT_ID, 'mida')])).toEqual([]);
  });

  it('skips uninstalled apps, unknown plans and merchants of other clients', () => {
    expect(
      select([
        merchant({ using: false }),
        merchant({ pricingPlan: null }),
        merchant({ app: null }),
        merchant({ vipClientId: 'vip-2' }),
      ]),
    ).toEqual([]);
  });
});
