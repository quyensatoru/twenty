import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type VipClientRecord } from '../../../types/bc-records';
import { type ShopifyReviewEmail } from '../../../utils/shopify-review-email.util';
import { upsertAutoTask } from '../auto-task.util';
import { ingestShopifyReview } from '../automation-shopify-review.util';
import { ingestReview } from '../ingest-review.util';
import { listAllRecords } from '../list-all-records.util';
import { listVipMerchants } from '../plan-snapshot-store.util';
import { findFirstRecord, updateRecord } from '../record-store.util';

vi.mock('../activity-store.util', () => ({ recordActivity: vi.fn() }));
vi.mock('../auto-task.util', () => ({ upsertAutoTask: vi.fn() }));
vi.mock('../ingest-review.util', () => ({ ingestReview: vi.fn() }));
vi.mock('../list-all-records.util', () => ({ listAllRecords: vi.fn() }));
vi.mock('../plan-snapshot-store.util', () => ({ listVipMerchants: vi.fn() }));
vi.mock('../record-store.util', () => ({ findFirstRecord: vi.fn(), updateRecord: vi.fn() }));

const EMAIL: ShopifyReviewEmail = {
  kind: 'PUBLISHED',
  reviewId: '9',
  appName: null,
  listingName: null,
  rating: 1,
  shopDomain: 'blue-kettle.myshopify.com',
  reviewerName: 'Blue Kettle',
  body: null,
  reviewUrl: 'https://apps.shopify.com/partner/reviews/9',
};

const ingest = (email: Partial<ShopifyReviewEmail> = {}) =>
  ingestShopifyReview({
    client: {} as ApiClient,
    review: { ...EMAIL, ...email },
    receivedAt: '2026-12-15T03:00:00Z',
    vipClient: { id: 'vip', shopDomain: EMAIL.shopDomain, picId: null } as VipClientRecord,
    shouldCreateTask: true,
  });

const savedAppName = () => vi.mocked(ingestReview).mock.calls[0][0].body.appName;

describe('ingestShopifyReview', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(ingestReview).mockResolvedValue({ reviewId: 'row', isNew: true });
    vi.mocked(findFirstRecord).mockResolvedValue(null);
    vi.mocked(listAllRecords).mockResolvedValue([]);
    vi.mocked(listVipMerchants).mockResolvedValue([
      { app: { id: 'a', name: 'FRAUD' }, using: true },
    ] as never);
  });

  it('reads the app from what the client has installed', async () => {
    await ingest();

    expect(savedAppName()).toBe('FRAUD');
  });

  it('keeps the app the email names or the review already has', async () => {
    await ingest({ appName: 'BLOY' });
    expect(savedAppName()).toBe('BLOY');
    expect(listVipMerchants).not.toHaveBeenCalled();

    vi.mocked(ingestReview).mockClear();
    vi.mocked(findFirstRecord).mockResolvedValue({ appName: 'EU' });
    await ingest();
    expect(savedAppName()).toBe('EU');
  });

  it('still records a low review and its task when the app stays unknown', async () => {
    vi.mocked(listVipMerchants).mockResolvedValue([]);
    await ingest();

    expect(savedAppName()).toBeUndefined();
    expect(vi.mocked(upsertAutoTask).mock.calls[0][1].title).toBe('LOW REVIEW - 1★');
  });

  it('gives an edited review of an unknown app the row it replaces', async () => {
    vi.mocked(listVipMerchants).mockResolvedValue([]);
    vi.mocked(listAllRecords).mockResolvedValue([{ id: 'old', appName: 'MIDA', rating: 5 }]);
    await ingest({ kind: 'UPDATED' });

    expect(vi.mocked(updateRecord).mock.calls[0][0]).toMatchObject({
      id: 'old',
      data: { externalId: '9' },
    });
    expect(savedAppName()).toBe('MIDA');
  });
});
