import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type AppReviewRow } from '../../types/app-review-row';
import {
  type BonusDisputeRow,
  type BonusItemRow,
  type BonusMonthRow,
} from '../../types/bonus-rows';
import { type BonusScreenOverview } from '../../types/bonus-screen-overview';
import { resolveBonusConfig } from '../../utils/resolve-bonus-config.util';
import {
  buildShiftMember,
  buildWorkedShift,
} from '../../utils/__tests__/timesheet-fixtures';
import bonusClose from '../bonus-close';
import bonusDispute from '../bonus-dispute';
import bonusGet from '../bonus-get';
import bonusItemDecide from '../bonus-item-decide';
import bonusItemSave from '../bonus-item-save';
import bonusMonthSave from '../bonus-month-save';
import bonusReviewSave from '../bonus-review-save';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';
import { notify } from '../utils/notify.util';
import { readShiftAccess } from '../utils/read-shift-access.util';

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));
vi.mock('../utils/notify.util', () => ({ notify: vi.fn(async () => []) }));

type Row = Record<string, unknown>;
type Condition = Record<string, unknown>;

let store: Record<string, Row[]>;

const matches = (row: Row, filter: Condition): boolean =>
  Object.entries(filter).every(([key, condition]) => {
    if (key === 'and') {
      return (condition as Condition[]).every((clause) => matches(row, clause));
    }

    if (key === 'or') {
      return (condition as Condition[]).some((clause) => matches(row, clause));
    }

    const [operator, operand] = Object.entries(condition as Condition)[0];
    const value = row[key] ?? null;

    switch (operator) {
      case 'eq':
        return value === operand;
      case 'in':
        return (operand as unknown[]).includes(value);
      case 'gte':
        return value !== null && (value as string) >= (operand as string);
      case 'lte':
        return value !== null && (value as string) <= (operand as string);
      case 'lt':
        return value !== null && (value as string) < (operand as string);
      default:
        throw new Error(`Unsupported operator ${operator}`);
    }
  });

const fakeClient: ApiClient = {
  query: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args?: { filter?: Condition } },
    ];
    const filter = definition.__args?.filter ?? {};

    return {
      [name]: {
        edges: (store[name] ?? [])
          .filter((row) => matches(row, filter))
          .map((node) => ({ node: { ...node } })),
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    };
  },
  mutation: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: { id?: string; data: Row } },
    ];
    const [, verb, objectName] = name.match(/^(create|update)(.+)$/) ?? [];
    const table = `${objectName.charAt(0).toLowerCase()}${objectName.slice(1)}s`;
    const { id, data } = definition.__args;

    store[table] ??= [];

    if (verb === 'create') {
      const row = {
        createdAt: '2026-12-02T00:00:00.000Z',
        ...data,
        id: `${table}-${store[table].length + 1}`,
      };

      store[table].push(row);

      return { [name]: { ...row } };
    }

    const row = store[table].find((entry) => entry.id === id) ?? {};

    Object.assign(row, data);

    return { [name]: { ...row } };
  },
};

const buildReview = (patch: Partial<AppReviewRow> = {}): AppReviewRow => ({
  id: 'review-1',
  appName: 'EU',
  externalId: '1',
  storeName: 'Blue Kettle',
  shopDomain: 'blue-kettle.myshopify.com',
  rating: 5,
  body: 'Chloe was great',
  isUpdate: false,
  publishedAt: '2026-11-10T03:00:00.000Z',
  lastEmailAt: null,
  reviewUrl: null,
  crispMessageId: null,
  originalRating: null,
  ratingCountedAt: null,
  removedAt: null,
  csMemberId: 'cs-1',
  bonusDecision: null,
  isDeductionExempt: false,
  ...patch,
});

const FHRT = { midaSeconds: 80, bloySeconds: 80, isPolicyViolation: false };

const items = () => store.bonusItems as unknown as BonusItemRow[];
const reviews = () => store.appReviews as unknown as AppReviewRow[];
const months = () => store.bonusMonths as unknown as BonusMonthRow[];
const disputes = () => store.bonusDisputes as unknown as BonusDisputeRow[];

const asManager = () =>
  vi.mocked(readShiftAccess).mockResolvedValue({
    workspaceMemberId: 'manager-1',
    role: 'MANAGER',
    member: null,
  });

const asCs = (memberId = 'cs-1') =>
  vi.mocked(readShiftAccess).mockResolvedValue({
    workspaceMemberId: memberId,
    role: 'CS',
    member: null,
  });

const post = async (
  route: typeof bonusItemSave,
  body: Record<string, unknown>,
) => (await route.config.handler({ body } as never, {} as never)) as Row;

const get = async (month: string) =>
  (await bonusGet.config.handler(
    { queryStringParameters: { month } } as never,
    {} as never,
  )) as BonusScreenOverview;

const upsell = {
  kind: 'UPSELL',
  occurredOn: '2026-11-20',
  appName: 'BLOY',
  shopDomain: 'https://Blue-Kettle.myshopify.com/admin',
  chatUrl: 'https://chat.example.com/1',
  oldPlanPrice: 0,
  newPlanPrice: 10,
  trialEndsOn: null,
};

const close = (month = '2026-11') =>
  post(bonusClose, { month, action: 'CLOSE' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-05T09:00:00+07:00'));
  vi.mocked(notify).mockClear();
  asManager();
  store = {
    appReviews: [buildReview() as unknown as Row],
    bonusItems: [],
    bonusDisputes: [],
    bonusMonths: [
      {
        id: 'month-11',
        month: '2026-11',
        configPatch: null,
        memberInputs: { 'cs-1': FHRT, 'cs-2': FHRT },
        snapshot: null,
        closedAt: null,
        closedById: null,
      },
    ],
    shifts: [],
    shiftTemplates: [],
    shiftMembers: [
      buildShiftMember({ id: 'row-1', memberId: 'cs-1', crispName: 'Chloe' }),
      buildShiftMember({ id: 'row-2', memberId: 'cs-2', crispName: 'Emma' }),
    ] as unknown as Row[],
    workspaceMembers: [
      { id: 'cs-1', name: { firstName: 'Chloe', lastName: '' } },
      { id: 'cs-2', name: { firstName: 'Emma', lastName: '' } },
    ],
  };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('bonus-get', () => {
  it('gives a manager the team and what is left to do', async () => {
    reviews().push(buildReview({ id: 'review-2', csMemberId: null }));

    const overview = await get('2026-11');

    expect(
      overview.members.map(({ memberId, net }) => [memberId, net]),
    ).toEqual([
      ['cs-1', 20_000],
      ['cs-2', 0],
    ]);
    expect(overview.todo?.unassignedReviewCount).toBe(1);
    expect(
      overview.reviews.find((review) => review.id === 'review-2')
        ?.suggestedMemberId,
    ).toBe('cs-1');
  });

  it('gives a CS their own lines and nothing about the others', async () => {
    reviews().push(buildReview({ id: 'review-2', csMemberId: 'cs-2' }));
    store.bonusMonths[0].configPatch = { bcMemberIds: ['cs-2'] };
    asCs();

    const overview = await get('2026-11');

    expect(overview).toMatchObject({
      canManage: false,
      todo: null,
      reviews: [],
      people: [],
    });
    expect(overview.members.map((member) => member.memberId)).toEqual(['cs-1']);
    expect(overview.lines.map((line) => line.key)).toEqual(['review:review-1']);
    expect(JSON.stringify(overview)).not.toContain('cs-2');
  });
});

describe('a month copied from the old sheet', () => {
  it('cannot be reopened', async () => {
    Object.assign(store.bonusMonths[0], {
      closedAt: '2026-12-01T00:00:00.000Z',
      snapshot: {
        config: resolveBonusConfig('2026-11', []),
        members: [],
        lines: [],
        isImported: true,
      },
    });

    const result = await post(bonusClose, {
      month: '2026-11',
      action: 'REOPEN',
    });

    expect(result.success).toBe(false);
    expect(months()[0].closedAt).not.toBeNull();
    expect((await get('2026-11')).isImported).toBe(true);
  });
});

describe('bonus-review-save', () => {
  it('gives a review to one CS and clears an earlier choice', async () => {
    store.appReviews = [
      buildReview({
        csMemberId: null,
        bonusDecision: 'NO_CS',
      }) as unknown as Row,
    ];

    expect(
      await post(bonusReviewSave, { reviewId: 'review-1', csMemberId: 'cs-2' }),
    ).toMatchObject({ success: true });
    expect(reviews()[0]).toMatchObject({
      csMemberId: 'cs-2',
      bonusDecision: null,
    });
  });

  it('adds a review by hand once', async () => {
    const body = {
      appName: 'BLOY',
      storeName: 'New Store',
      rating: 5,
      publishedOn: '2026-11-30',
      reviewUrl: 'https://apps.shopify.com/partner/reviews/2461124',
    };

    expect(await post(bonusReviewSave, body)).toMatchObject({ success: true });
    expect(reviews()[1]).toMatchObject({
      externalId: '2461124',
      publishedAt: '2026-11-30T05:00:00.000Z',
    });
    expect(await post(bonusReviewSave, body)).toMatchObject({ success: false });
  });
});

describe('bonus-item-save', () => {
  it('keeps a CS submission waiting, for themselves only, and tells the managers', async () => {
    asCs();

    expect(
      await post(bonusItemSave, { ...upsell, memberId: 'cs-2' }),
    ).toMatchObject({ success: true });
    expect(items()[0]).toMatchObject({
      memberId: 'cs-1',
      status: 'PENDING',
      shopDomain: 'blue-kettle.myshopify.com',
    });
    expect(notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ recipients: 'MANAGERS' }),
    );
  });

  it('refuses a violation from a CS and an edit of someone else’s item', async () => {
    asCs('cs-2');
    expect(
      await post(bonusItemSave, {
        kind: 'NO_REPLY',
        occurredOn: '2026-11-20',
        chatUrl: 'https://chat.example.com/1',
      }),
    ).toMatchObject({ success: false });

    asCs();
    await post(bonusItemSave, upsell);
    asCs('cs-2');
    expect(
      await post(bonusItemSave, { ...upsell, id: 'bonusItems-1' }),
    ).toMatchObject({ status: 403 });
    expect(items()[0].memberId).toBe('cs-1');
  });

  it('sends a rejected item back to waiting when its CS corrects it, but not an approved one', async () => {
    asCs();
    await post(bonusItemSave, upsell);
    items()[0].status = 'REJECTED';

    await post(bonusItemSave, { ...upsell, id: 'bonusItems-1' });
    expect(items()[0].status).toBe('PENDING');

    items()[0].status = 'APPROVED';
    expect(
      await post(bonusItemSave, { ...upsell, id: 'bonusItems-1' }),
    ).toMatchObject({ success: false });
  });

  it('takes one request per bad review', async () => {
    const body = {
      kind: 'BAD_REVIEW_DELETED',
      memberId: 'cs-1',
      occurredOn: '2026-11-20',
      reviewId: 'review-1',
    };

    expect(await post(bonusItemSave, body)).toMatchObject({ success: true });
    expect(items()[0].status).toBe('APPROVED');
    expect(
      await post(bonusItemSave, { ...body, kind: 'BAD_REVIEW_UPDATED' }),
    ).toMatchObject({ success: false });
  });
});

describe('bonus-item-decide', () => {
  it('lets a CS withdraw their waiting item and nothing else', async () => {
    asCs();
    await post(bonusItemSave, upsell);

    expect(
      await post(bonusItemDecide, { id: 'bonusItems-1', decision: 'APPROVED' }),
    ).toMatchObject({ status: 403 });
    expect(
      await post(bonusItemDecide, {
        id: 'bonusItems-1',
        decision: 'CANCELLED',
      }),
    ).toMatchObject({ success: true });
  });

  it('needs a reason to reject', async () => {
    await post(bonusItemSave, { ...upsell, memberId: 'cs-1' });

    expect(
      await post(bonusItemDecide, { id: 'bonusItems-1', decision: 'REJECTED' }),
    ).toMatchObject({ success: false });
  });
});

describe('bonus-dispute', () => {
  beforeEach(() => {
    store.shifts = [
      {
        ...buildWorkedShift({
          id: 'shift-1',
          memberId: 'cs-1',
          checkInLateMinutes: 5,
        }),
        startsAt: '2026-11-03T02:00:00.000Z',
        date: '2026-11-03',
      } as unknown as Row,
    ];
  });

  const dispute = {
    month: '2026-11',
    lineKey: 'late:shift-1',
    reason: 'Đã báo trước',
  };

  it('takes one dispute from the CS deducted, and drops the deduction once accepted', async () => {
    asCs('cs-2');
    expect(await post(bonusDispute, dispute)).toMatchObject({
      status: 403,
    });

    asCs();
    expect(await post(bonusDispute, dispute)).toMatchObject({ success: true });
    expect(await post(bonusDispute, dispute)).toMatchObject({ success: false });
    expect(
      await post(bonusDispute, { ...dispute, status: 'ACCEPTED' }),
    ).toMatchObject({ status: 403 });

    asManager();
    expect(await close()).toMatchObject({ success: false });
    expect(
      await post(bonusDispute, { ...dispute, status: 'ACCEPTED' }),
    ).toMatchObject({ success: true });
    expect(disputes()).toHaveLength(1);
    expect((await get('2026-11')).members[0].net).toBe(20_000);
  });

  it('refuses to dispute a bonus line', async () => {
    asCs();

    expect(
      await post(bonusDispute, { ...dispute, lineKey: 'review:review-1' }),
    ).toMatchObject({ success: false });
  });

  it('lets a manager waive an absence that has no amount yet', async () => {
    Object.assign(store.shifts[0], {
      status: 'ABSENT',
      checkInLateMinutes: null,
    });

    expect((await get('2026-11')).todo?.absentShifts).toHaveLength(1);
    await post(bonusDispute, {
      month: '2026-11',
      lineKey: 'absence:shift-1',
      status: 'ACCEPTED',
    });
    expect((await get('2026-11')).todo?.absentShifts).toEqual([]);
  });
});

describe('bonus-month-save', () => {
  it('stores only what differs and applies it to later months', async () => {
    const { config } = await get('2026-11');

    await post(bonusMonthSave, {
      month: '2026-11',
      config: { ...config, kpiMida: 7, bcMemberIds: ['cs-2'] },
    });

    expect(months()[0].configPatch).toEqual({
      kpiMida: 7,
      bcMemberIds: ['cs-2'],
    });
    expect((await get('2026-12')).config).toMatchObject({
      kpiMida: 7,
      kpiBloy: 2,
      bcMemberIds: ['cs-2'],
    });
  });

  it('keeps the FHRT of the members it was not sent', async () => {
    await post(bonusMonthSave, {
      month: '2026-11',
      memberInputs: { 'cs-2': { ...FHRT, bloySeconds: 40 } },
    });

    expect(months()[0].memberInputs).toEqual({
      'cs-1': FHRT,
      'cs-2': { ...FHRT, bloySeconds: 40 },
    });
  });

  it.each([
    { config: { testimonialAmount: -1 } },
    { config: { bcMemberIds: 'cs-1' } },
    { memberInputs: { 'cs-1': { ...FHRT, midaSeconds: 'fast' } } },
    {},
  ])('refuses %j', async (body) => {
    expect(
      await post(bonusMonthSave, { month: '2026-11', ...body }),
    ).toMatchObject({ success: false });
  });
});

describe('bonus-close', () => {
  it('refuses a month still running or with work left', async () => {
    expect(await close('2026-12')).toMatchObject({ success: false });

    reviews()[0].csMemberId = null;
    expect(await close()).toMatchObject({ success: false });
    expect(months()[0].closedAt).toBeNull();
  });

  it('freezes the figures and refuses every later write', async () => {
    expect(await close()).toMatchObject({ success: true });

    reviews()[0].rating = 1;
    expect((await get('2026-11')).members[0].net).toBe(20_000);

    const refused = await Promise.all([
      post(bonusReviewSave, { reviewId: 'review-1', csMemberId: 'cs-2' }),
      post(bonusItemSave, { ...upsell, memberId: 'cs-1' }),
      post(bonusDispute, {
        month: '2026-11',
        lineKey: 'review:review-1',
        status: 'ACCEPTED',
      }),
      post(bonusMonthSave, {
        month: '2026-11',
        memberInputs: { 'cs-1': FHRT },
      }),
    ]);

    expect(refused.map((response) => response.success)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(store.bonusItems).toEqual([]);
  });

  it('refunds a closed deduction exactly once', async () => {
    reviews()[0].rating = 2;
    await close();
    Object.assign(reviews()[0], {
      rating: 5,
      ratingCountedAt: '2026-12-03T03:00:00.000Z',
    });

    expect(
      (await get('2026-12')).lines.filter((line) => line.kind === 'REFUND'),
    ).toHaveLength(1);
    expect(
      (await get('2027-01')).lines.filter((line) => line.kind === 'REFUND'),
    ).toEqual([]);
  });

  it('reopens, unless a later month is closed', async () => {
    await close();
    store.bonusMonths.push({
      id: 'month-12',
      month: '2026-12',
      closedAt: '2027-01-02T00:00:00.000Z',
      snapshot: null,
    });

    const reopen = () =>
      post(bonusClose, { month: '2026-11', action: 'REOPEN' });

    expect(await reopen()).toMatchObject({ success: false });
    store.bonusMonths.pop();
    expect(await reopen()).toMatchObject({ success: true });
    expect(months()[0]).toMatchObject({ closedAt: null, snapshot: null });
  });
});
