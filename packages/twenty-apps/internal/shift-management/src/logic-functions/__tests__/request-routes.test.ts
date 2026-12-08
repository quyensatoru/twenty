import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type MonthlyTimesheetRow } from '../../types/monthly-timesheet-row';
import { type PlannedNotification } from '../../types/planned-notification';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftRequestRow } from '../../types/shift-request-row';
import { type ShiftRow } from '../../types/shift-row';
import { type ShiftTemplateRow } from '../../types/shift-template-row';
import {
  buildRequest,
  buildSegmentRow,
  REQUEST_NOW,
  SUNDAY,
  THURSDAY,
} from '../../utils/__tests__/request-fixtures';
import {
  buildShiftMember,
  buildTimesheetRow,
} from '../../utils/__tests__/timesheet-fixtures';
import { buildEmptySeatId } from '../../utils/list-empty-seat-rows.util';
import openSegmentsList from '../open-segments-list';
import requestCancel from '../request-cancel';
import requestClaim from '../request-claim';
import requestCreate from '../request-create';
import requestDecide from '../request-decide';
import requestDeclineSubstitute from '../request-decline-substitute';
import requestsList from '../requests-list';
import { forbidden } from '../utils/http-response.util';
import { notify } from '../utils/notify.util';
import { readShiftAccess } from '../utils/read-shift-access.util';
import { page, type QueryArgs } from '../utils/__tests__/timesheet-fake-client';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

type StoredShift = ShiftRow & {
  generationKey?: string | null;
  deletedAt?: string;
};

type RequestStore = {
  shifts: StoredShift[];
  requests: ShiftRequestRow[];
  timesheets: MonthlyTimesheetRow[];
  templates: ({
    id: string;
    allowedMemberIds: string[];
    fixedMemberIds: string[];
  } & Partial<ShiftTemplateRow>)[];
  shiftMembers: ShiftMemberRow[];
  // Runs inside createShiftRequest, before the new row is stored: a rival
  // request landing between a route's checks and its write.
  onCreateRequest: (() => void) | null;
  // The next mutation of this name throws once: a run cut off midway.
  failNextMutation: string | null;
};

type Mutation = {
  name: string;
  args: { id?: string; data: Record<string, unknown> };
};

let store: RequestStore;
const mutations: Mutation[] = [];
let createdRequestCount = 0;

const EMPTY_REQUEST_FIELDS = {
  requestType: null,
  status: 'PENDING',
  requesterId: null,
  shiftId: null,
  parentRequestId: null,
  coverMode: null,
  substituteMemberId: null,
  segmentStartTime: null,
  segmentEndTime: null,
  swapShiftId: null,
  proposedCheckInAt: null,
  proposedCheckOutAt: null,
  reason: null,
  warnings: null,
  reviewerId: null,
  reviewedAt: null,
  reviewNote: null,
};

const applyPatch = (
  rows: { id: string }[],
  id: string | undefined,
  data: Record<string, unknown>,
) => {
  const row = rows.find((candidate) => candidate.id === id);

  Object.assign(row ?? {}, data);

  return { ...row };
};

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args?: QueryArgs },
    ];
    const args = definition.__args ?? {};

    if (name === 'workspaceMembers') {
      const ids = (args.filter as { id: { in: string[] } }).id.in;

      return {
        workspaceMembers: {
          edges: ids.map((id) => ({
            node: { id, name: { firstName: `Name ${id}`, lastName: null } },
          })),
        },
      };
    }

    const tables: Record<string, object[]> = {
      shifts: store.shifts,
      shiftRequests: store.requests,
      monthlyTimesheets: store.timesheets,
      shiftTemplates: store.templates,
      shiftMembers: store.shiftMembers,
    };

    return {
      [name]:
        tables[name] === undefined ? { edges: [] } : page(tables[name], args),
    };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: Mutation['args'] },
    ];
    const { id, data } = definition.__args;

    if (store.failNextMutation === name) {
      store.failNextMutation = null;
      throw new Error(`${name} timed out`);
    }

    mutations.push({ name, args: definition.__args });

    switch (name) {
      case 'createShiftRequest': {
        store.onCreateRequest?.();
        createdRequestCount += 1;

        const created = {
          ...EMPTY_REQUEST_FIELDS,
          ...data,
          id: `request-new-${createdRequestCount}`,
          createdAt: new Date(
            REQUEST_NOW.getTime() + createdRequestCount * 1000,
          ).toISOString(),
        } as ShiftRequestRow;

        store.requests.push(created);

        return { createShiftRequest: { ...created } };
      }
      case 'updateShiftRequest':
        return { updateShiftRequest: applyPatch(store.requests, id, data) };
      case 'createShift': {
        // The unique index on generationKey covers soft-deleted rows too.
        if (
          data.generationKey !== undefined &&
          data.generationKey !== null &&
          store.shifts.some((row) => row.generationKey === data.generationKey)
        ) {
          throw new Error('duplicate key value violates unique constraint');
        }

        const created = {
          ...buildSegmentRow(),
          ...data,
          id: `shift-new-${store.shifts.length}`,
        } as ShiftRow;

        store.shifts.push(created);

        return { createShift: { ...created } };
      }
      case 'updateShift':
        return { updateShift: applyPatch(store.shifts, id, data) };
      default:
        return { [name]: { id: 'log-1' } };
    }
  }),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));
vi.mock('../utils/notify.util', () => ({ notify: vi.fn(async () => []) }));

const CS_ACCESS = { workspaceMemberId: 'member-1', role: 'CS', member: null };
const MANAGER_ACCESS = {
  workspaceMemberId: 'manager-1',
  role: 'MANAGER',
  member: null,
};

const CARRYING_OUT_REFUSAL =
  'This request was partly carried out. Ask a manager to approve it to finish.';

const givenAccess = (access: typeof CS_ACCESS) => {
  vi.mocked(readShiftAccess).mockResolvedValue(access as never);
};

type Route = { config: { handler: (...args: never[]) => unknown } };

const callPost = async (route: Route, body: Record<string, unknown>) =>
  (await route.config.handler(
    { body } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const callGet = async (
  route: Route,
  queryStringParameters: Record<string, string> = {},
) =>
  (await route.config.handler(
    { queryStringParameters } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const mutationsNamed = (name: string) =>
  mutations.filter((mutation) => mutation.name === name);

const sentNotices = (): PlannedNotification[] =>
  vi.mocked(notify).mock.calls.map((call) => call[1] as PlannedNotification);

const findRequest = (id: string) =>
  store.requests.find((request) => request.id === id);

// The evening shift 19:00-24:00 of Thursday, given up by its holder.
const leaveRow = () =>
  buildSegmentRow({ needsCover: true, requestId: 'leave-1' });
const openLeave = () =>
  buildRequest({ id: 'leave-1', status: 'OPEN_FOR_COVER' });

// An empty Sunday 04:00-08:00 slot nobody holds.
const openSundayRow = () =>
  buildSegmentRow({
    id: 'open-sunday',
    date: SUNDAY,
    startTime: '04:00',
    endTime: '08:00',
    memberId: null,
    status: 'OPEN',
    source: 'TAKEOVER',
    needsCover: true,
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(REQUEST_NOW);
  store = {
    shifts: [],
    requests: [],
    timesheets: [],
    templates: [],
    shiftMembers: [],
    onCreateRequest: null,
    failNextMutation: null,
  };
  mutations.length = 0;
  createdRequestCount = 0;
  givenAccess(CS_ACCESS);
  vi.mocked(notify).mockClear();
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(fakeClient.mutation).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  ['requests-list', () => callGet(requestsList), 'READ'],
  ['open-segments-list', () => callGet(openSegmentsList), 'READ'],
  ['request-create', () => callPost(requestCreate, { type: 'LEAVE' }), 'READ'],
  ['request-claim', () => callPost(requestClaim, { shiftId: 'x' }), 'READ'],
  [
    'request-decide',
    () => callPost(requestDecide, { requestId: 'x', decision: 'APPROVE' }),
    'MANAGE',
  ],
  ['request-cancel', () => callPost(requestCancel, { requestId: 'x' }), 'READ'],
  [
    'request-decline-substitute',
    () => callPost(requestDeclineSubstitute, { requestId: 'x' }),
    'READ',
  ],
] as const)('%s access', (_name, call, level) => {
  it(`asks for ${level} access and answers a denial as is, touching no data`, async () => {
    const denial = forbidden('You do not have permission to do this.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await call()).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(
      { workspaceMemberId: 'member-1' },
      level,
    );
    expect(fakeClient.query).not.toHaveBeenCalled();
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('request-claim', () => {
  it('approves a valid claim on an empty slot at once and splits the row', async () => {
    store.shifts = [openSundayRow()];

    const result = await callPost(requestClaim, {
      shiftId: 'open-sunday',
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({ success: true, isApproved: true });
    expect(
      mutationsNamed('createShift').map((mutation) => mutation.args.data),
    ).toEqual([
      expect.objectContaining({
        memberId: 'member-1',
        status: 'UPCOMING',
        source: 'TAKEOVER',
        originShiftId: 'open-sunday',
      }),
    ]);
    expect(findRequest('request-new-1')?.status).toBe('APPROVED');
    expect(sentNotices().map((notice) => notice.recipients)).toContain(
      'MANAGERS',
    );
  });

  it('titles the claim with who claimed which shift', async () => {
    store.shifts = [openSundayRow()];

    await callPost(requestClaim, {
      shiftId: 'open-sunday',
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(mutationsNamed('createShiftRequest')[0].args.data).toMatchObject({
      name: `Name member-1 · Claim · TC-TT-T ${SUNDAY}`,
    });
  });

  it('keeps a claim that makes 8h on duty pending, with the warning (AC-18)', async () => {
    store.shifts = [
      openSundayRow(),
      buildSegmentRow({
        id: 'own-night',
        date: SUNDAY,
        startTime: '00:00',
        endTime: '04:00',
        memberId: 'member-1',
        source: 'SELF',
      }),
    ];

    const result = await callPost(requestClaim, {
      shiftId: 'open-sunday',
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({
      success: true,
      isApproved: false,
      warnings: [
        { message: 'On duty {hours}h in a row', values: { hours: 8 } },
      ],
    });
    expect(findRequest('request-new-1')?.status).toBe('PENDING');
    expect(mutationsNamed('createShift')).toEqual([]);
    expect(mutationsNamed('updateShift')).toEqual([]);
  });

  it('leaves a claim on a leave pending for a manager', async () => {
    store.shifts = [leaveRow()];
    store.requests = [openLeave()];

    const result = await callPost(requestClaim, {
      shiftId: 'shift-evening',
      startTime: '19:00',
      endTime: '22:00',
    });

    expect(result).toMatchObject({ success: true, isApproved: false });
    expect(findRequest('request-new-1')).toMatchObject({
      status: 'PENDING',
      parentRequestId: 'leave-1',
    });
  });

  describe('two claims on the same hours (edge 15)', () => {
    it('refuses a window an earlier pending claim already holds, writing nothing', async () => {
      store.shifts = [leaveRow()];
      store.requests = [
        openLeave(),
        buildRequest({
          id: 'claim-first',
          requestType: 'CLAIM',
          status: 'PENDING',
          requesterId: 'member-2',
          parentRequestId: 'leave-1',
          segmentStartTime: '19:00',
          segmentEndTime: '22:00',
        }),
      ];

      const result = await callPost(requestClaim, {
        shiftId: 'shift-evening',
        startTime: '21:00',
        endTime: '24:00',
      });

      expect(result).toMatchObject({
        success: false,
        error: 'This window was just claimed.',
      });
      expect(fakeClient.mutation).not.toHaveBeenCalled();
    });

    it('cancels its own claim when a rival saved first slipped in during the write', async () => {
      store.shifts = [openSundayRow()];
      store.onCreateRequest = () => {
        store.onCreateRequest = null;
        store.requests.push(
          buildRequest({
            id: 'claim-rival',
            requestType: 'CLAIM',
            status: 'PENDING',
            requesterId: 'member-2',
            shiftId: 'open-sunday',
            segmentStartTime: '04:00',
            segmentEndTime: '06:00',
            createdAt: REQUEST_NOW.toISOString(),
          }),
        );
      };

      const result = await callPost(requestClaim, {
        shiftId: 'open-sunday',
        startTime: '04:00',
        endTime: '08:00',
      });

      expect(result).toEqual({
        success: false,
        error: 'This window was just claimed.',
      });
      expect(findRequest('request-new-1')?.status).toBe('CANCELLED');
      expect(mutationsNamed('createShift')).toEqual([]);
    });
  });
});

describe('a whole empty seat of the running week (I-7)', () => {
  const SUNDAY_TEMPLATE = {
    id: 'template-sunday',
    name: 'Sáng sớm',
    code: 'TC-CT-SS',
    startTime: '04:00',
    endTime: '08:00',
    dayKind: 'WEEKEND',
    isActive: true,
    isRequired: true,
    headcount: 1,
    allowedMemberIds: [],
    fixedMemberIds: [],
  };
  const SEAT_ID = buildEmptySeatId({
    shiftTemplateId: SUNDAY_TEMPLATE.id,
    date: SUNDAY,
    seatIndex: 0,
  });
  const ownNight = () =>
    buildSegmentRow({
      id: 'own-night',
      date: SUNDAY,
      startTime: '00:00',
      endTime: '04:00',
      memberId: 'member-1',
      shiftTemplateId: null,
      source: 'SELF',
    });

  const sundaySegments = async () =>
    (
      (await callGet(openSegmentsList)).segments as {
        date: string;
        shiftId: string;
      }[]
    ).filter((segment) => segment.date === SUNDAY);

  beforeEach(() => {
    store.templates = [SUNDAY_TEMPLATE];
  });

  it('lists a required seat nobody registered as an empty shift to claim', async () => {
    expect(await sundaySegments()).toEqual([
      expect.objectContaining({
        shiftId: SEAT_ID,
        kind: 'OPEN',
        date: SUNDAY,
        startTime: '04:00',
        endTime: '08:00',
        holderId: null,
        freePieces: [expect.objectContaining({ canClaim: true })],
      }),
    ]);
  });

  it('writes the seat row, then approves a valid claim through the usual split', async () => {
    const result = await callPost(requestClaim, {
      shiftId: SEAT_ID,
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({ success: true, isApproved: true });
    expect(
      mutationsNamed('createShift').map((mutation) => mutation.args.data),
    ).toEqual([
      expect.objectContaining({
        memberId: null,
        status: 'OPEN',
        shiftTemplateId: SUNDAY_TEMPLATE.id,
        generationKey: SEAT_ID,
      }),
      expect.objectContaining({
        memberId: 'member-1',
        status: 'UPCOMING',
        originShiftId: 'shift-new-0',
      }),
    ]);
    expect(findRequest('request-new-1')).toMatchObject({
      status: 'APPROVED',
      shiftId: 'shift-new-0',
    });
    expect(await sundaySegments()).toEqual([]);
  });

  it('keeps a claim that makes 8h on duty pending on the new seat row (AC-18)', async () => {
    store.shifts = [ownNight()];

    const result = await callPost(requestClaim, {
      shiftId: SEAT_ID,
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({
      success: true,
      isApproved: false,
      warnings: [
        { message: 'On duty {hours}h in a row', values: { hours: 8 } },
      ],
    });
    expect(findRequest('request-new-1')).toMatchObject({
      status: 'PENDING',
      shiftId: 'shift-new-1',
    });
    expect(
      mutationsNamed('createShift').map((mutation) => mutation.args.data),
    ).toEqual([expect.objectContaining({ status: 'OPEN', memberId: null })]);
  });

  it('writes nothing for a claim the seat refuses', async () => {
    const result = await callPost(requestClaim, {
      shiftId: SEAT_ID,
      startTime: '04:00',
      endTime: '05:00',
    });

    expect(result).toMatchObject({
      success: false,
      error: 'Take at least {hours}h.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('claims on the row a rival claim opened a moment earlier', async () => {
    const rivalSeat = buildSegmentRow({
      id: 'rival-seat',
      date: SUNDAY,
      startTime: '04:00',
      endTime: '08:00',
      memberId: null,
      status: 'OPEN',
      source: 'TAKEOVER',
      shiftTemplateId: SUNDAY_TEMPLATE.id,
    });

    vi.mocked(fakeClient.mutation).mockImplementationOnce(async () => {
      store.shifts.push({
        ...rivalSeat,
        generationKey: SEAT_ID,
      } as StoredShift);
      throw new Error('duplicate key value violates unique constraint');
    });

    const result = await callPost(requestClaim, {
      shiftId: SEAT_ID,
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({ success: true });
    expect(findRequest('request-new-1')?.shiftId).toBe('rival-seat');
    expect(store.shifts.filter((row) => row.originShiftId === null)).toEqual([
      expect.objectContaining({ id: 'rival-seat', status: 'CANCELLED' }),
    ]);
  });

  describe('two claims on different seats of one slot at the same moment', () => {
    const FIRST_KEY = SEAT_ID;
    const SECOND_KEY = `${SEAT_ID.slice(0, -1)}1`;
    const buildRivalSeat = (overrides: Parameters<typeof buildSegmentRow>[0]) =>
      buildSegmentRow({
        id: 'rival-seat',
        date: SUNDAY,
        startTime: '04:00',
        endTime: '08:00',
        memberId: null,
        status: 'OPEN',
        source: 'TAKEOVER',
        shiftTemplateId: SUNDAY_TEMPLATE.id,
        ...overrides,
      });
    const buildRivalClaim = () =>
      buildRequest({
        id: 'claim-rival',
        requestType: 'CLAIM',
        status: 'PENDING',
        requesterId: 'member-2',
        shiftId: 'rival-seat',
        segmentStartTime: '04:00',
        segmentEndTime: '08:00',
        createdAt: REQUEST_NOW.toISOString(),
      });
    const giveRivalTheFirstKey = () => {
      vi.mocked(fakeClient.mutation).mockImplementationOnce(async () => {
        store.shifts.push({
          ...buildRivalSeat({}),
          generationKey: FIRST_KEY,
        } as StoredShift);
        store.onCreateRequest = () => {
          store.onCreateRequest = null;
          store.requests.push(buildRivalClaim());
        };
        throw new Error('duplicate key value violates unique constraint');
      });
    };

    it('takes the next free seat when the rival opened the first one a moment earlier', async () => {
      store.templates = [{ ...SUNDAY_TEMPLATE, headcount: 2 }];
      giveRivalTheFirstKey();

      const result = await callPost(requestClaim, {
        shiftId: SEAT_ID,
        startTime: '04:00',
        endTime: '08:00',
      });

      expect(result).toMatchObject({ success: true, isApproved: true });
      expect(
        mutationsNamed('createShift').map(
          (mutation) => mutation.args.data.generationKey,
        ),
      ).toEqual([SECOND_KEY, undefined]);
      expect(
        store.shifts
          .filter((row) => row.generationKey !== undefined)
          .map((row) => row.generationKey),
      ).toEqual([FIRST_KEY, SECOND_KEY]);
      expect(findRequest('request-new-1')).toMatchObject({
        status: 'APPROVED',
        shiftId: 'shift-new-1',
      });
      expect(findRequest('claim-rival')?.status).toBe('PENDING');
    });

    it('reports the window as just claimed when the rival took the last seat', async () => {
      giveRivalTheFirstKey();

      const result = await callPost(requestClaim, {
        shiftId: SEAT_ID,
        startTime: '04:00',
        endTime: '08:00',
      });

      expect(result).toEqual({
        success: false,
        error: 'This window was just claimed.',
      });
      expect(mutationsNamed('createShift')).toEqual([]);
      expect(store.shifts.map((row) => row.id)).toEqual(['rival-seat']);
    });

    it('counts a seat another row already holds, so only one seat is left to fight for', async () => {
      store.templates = [{ ...SUNDAY_TEMPLATE, headcount: 2 }];
      store.shifts = [
        buildRivalSeat({
          id: 'held-seat',
          memberId: 'member-3',
          status: 'UPCOMING',
        }),
      ];
      giveRivalTheFirstKey();

      const result = await callPost(requestClaim, {
        shiftId: SEAT_ID,
        startTime: '04:00',
        endTime: '08:00',
      });

      expect(result).toEqual({
        success: false,
        error: 'This window was just claimed.',
      });
      expect(mutationsNamed('createShift')).toEqual([]);
    });
  });

  describe('one member submitting the same empty-seat claim twice at once', () => {
    const FIRST_KEY = SEAT_ID;
    const buildFirstSubmitSeat = (
      overrides: Parameters<typeof buildSegmentRow>[0],
    ) =>
      ({
        ...buildSegmentRow({
          id: 'first-submit-seat',
          date: SUNDAY,
          startTime: '04:00',
          endTime: '08:00',
          memberId: null,
          status: 'OPEN',
          source: 'TAKEOVER',
          shiftTemplateId: SUNDAY_TEMPLATE.id,
          ...overrides,
        }),
        generationKey: FIRST_KEY,
      }) as StoredShift;
    const buildFirstSubmitClaim = () =>
      buildRequest({
        id: 'claim-first-submit',
        requestType: 'CLAIM',
        status: 'PENDING',
        requesterId: 'member-1',
        shiftId: 'first-submit-seat',
        segmentStartTime: '04:00',
        segmentEndTime: '08:00',
        createdAt: REQUEST_NOW.toISOString(),
      });
    const losesFirstKeyToOwnEarlierSubmit = (firstSubmitState: () => void) => {
      store.templates = [{ ...SUNDAY_TEMPLATE, headcount: 2 }];
      vi.mocked(fakeClient.mutation).mockImplementationOnce(async () => {
        firstSubmitState();
        throw new Error('duplicate key value violates unique constraint');
      });
    };

    it('opens no second seat while the first submit holds a claim on the seat', async () => {
      losesFirstKeyToOwnEarlierSubmit(() => {
        store.shifts.push(buildFirstSubmitSeat({}));
        store.requests.push(buildFirstSubmitClaim());
      });

      const result = await callPost(requestClaim, {
        shiftId: SEAT_ID,
        startTime: '04:00',
        endTime: '08:00',
      });

      expect(result).toEqual({
        success: false,
        error: 'This shift does not need cover.',
      });
      expect(mutationsNamed('createShift')).toEqual([]);
      expect(mutationsNamed('createShiftRequest')).toEqual([]);
      expect(store.shifts.map((row) => row.id)).toEqual(['first-submit-seat']);
    });

    it('opens no second seat once the first submit was approved and holds a row', async () => {
      losesFirstKeyToOwnEarlierSubmit(() => {
        store.shifts.push(
          buildFirstSubmitSeat({
            status: 'CANCELLED',
            cancelledViaRequest: true,
          }),
          buildSegmentRow({
            id: 'first-submit-piece',
            date: SUNDAY,
            startTime: '04:00',
            endTime: '08:00',
            memberId: 'member-1',
            status: 'UPCOMING',
            source: 'TAKEOVER',
            originShiftId: 'first-submit-seat',
            shiftTemplateId: SUNDAY_TEMPLATE.id,
          }),
        );
      });

      const result = await callPost(requestClaim, {
        shiftId: SEAT_ID,
        startTime: '04:00',
        endTime: '08:00',
      });

      expect(result).toEqual({
        success: false,
        error: 'This shift does not need cover.',
      });
      expect(mutationsNamed('createShift')).toEqual([]);
      expect(mutationsNamed('createShiftRequest')).toEqual([]);
      expect(store.shifts.map((row) => row.id)).toEqual([
        'first-submit-seat',
        'first-submit-piece',
      ]);
    });

    it('opens no third row for a member who already claimed another seat of the slot', async () => {
      store.templates = [{ ...SUNDAY_TEMPLATE, headcount: 3 }];
      store.shifts = [buildFirstSubmitSeat({})];
      store.requests = [
        buildRequest({
          ...buildFirstSubmitClaim(),
          segmentEndTime: '06:00',
        }),
      ];
      vi.mocked(fakeClient.mutation).mockImplementationOnce(async () => {
        store.shifts.push({
          ...buildFirstSubmitSeat({ id: 'rival-seat' }),
          generationKey: `${SEAT_ID.slice(0, -1)}1`,
        });
        store.onCreateRequest = () => {
          store.onCreateRequest = null;
          store.requests.push(
            buildRequest({
              id: 'claim-rival',
              requestType: 'CLAIM',
              status: 'PENDING',
              requesterId: 'member-2',
              shiftId: 'rival-seat',
              segmentStartTime: '04:00',
              segmentEndTime: '08:00',
              createdAt: REQUEST_NOW.toISOString(),
            }),
          );
        };
        throw new Error('duplicate key value violates unique constraint');
      });

      const result = await callPost(requestClaim, {
        shiftId: SEAT_ID,
        startTime: '06:00',
        endTime: '08:00',
      });

      expect(result).toEqual({
        success: false,
        error: 'This window was just claimed.',
      });
      expect(mutationsNamed('createShift')).toEqual([]);
      expect(store.shifts.map((row) => row.id)).toEqual([
        'first-submit-seat',
        'rival-seat',
      ]);
    });
  });

  it('opens the next seat when a deleted row still holds the first key (I-A)', async () => {
    store.shifts = [
      {
        ...buildSegmentRow({
          id: 'deleted-seat',
          date: SUNDAY,
          memberId: null,
          status: 'OPEN',
          shiftTemplateId: SUNDAY_TEMPLATE.id,
        }),
        generationKey: SEAT_ID,
        deletedAt: '2026-12-08T10:00:00.000Z',
      },
    ];

    const result = await callPost(requestClaim, {
      shiftId: SEAT_ID,
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({ success: true, isApproved: true });
    expect(mutationsNamed('createShift')[0].args.data).toMatchObject({
      generationKey: `${SEAT_ID.slice(0, -1)}1`,
    });
  });

  it('moves past a key a row deleted right after the seat was listed (I-A)', async () => {
    vi.mocked(fakeClient.mutation).mockImplementationOnce(async () => {
      store.shifts.push({
        ...buildSegmentRow({ id: 'deleted-seat', date: SUNDAY }),
        generationKey: SEAT_ID,
        deletedAt: '2026-12-09T03:00:00.000Z',
      } as StoredShift);
      throw new Error('duplicate key value violates unique constraint');
    });

    const result = await callPost(requestClaim, {
      shiftId: SEAT_ID,
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({ success: true, isApproved: true });
    expect(
      mutationsNamed('createShift').map(
        (mutation) => mutation.args.data.generationKey,
      ),
    ).toEqual([`${SEAT_ID.slice(0, -1)}1`, undefined]);
  });

  it('keys seats claimed out of order by the next free index (I-B)', async () => {
    store.templates = [{ ...SUNDAY_TEMPLATE, headcount: 2 }];
    store.shiftMembers = [buildShiftMember({ memberId: 'member-2' })];
    const secondSeatId = buildEmptySeatId({
      shiftTemplateId: SUNDAY_TEMPLATE.id,
      date: SUNDAY,
      seatIndex: 1,
    });

    expect((await sundaySegments()).map((segment) => segment.shiftId)).toEqual([
      SEAT_ID,
      secondSeatId,
    ]);

    const first = await callPost(requestClaim, {
      shiftId: secondSeatId,
      startTime: '04:00',
      endTime: '08:00',
    });
    const remaining = await sundaySegments();

    expect(remaining.map((segment) => segment.shiftId)).toEqual([SEAT_ID]);

    givenAccess(MANAGER_ACCESS);

    const second = await callPost(requestClaim, {
      shiftId: remaining[0].shiftId,
      startTime: '04:00',
      endTime: '08:00',
      memberId: 'member-2',
    });

    expect(first).toMatchObject({ success: true, isApproved: true });
    expect(second).toMatchObject({ success: true, isApproved: true });
    expect(
      store.shifts
        .filter((row) => row.originShiftId === null)
        .map((row) => row.generationKey),
    ).toEqual([SEAT_ID, secondSeatId]);
    expect(
      store.shifts
        .filter((row) => row.status === 'UPCOMING')
        .map((row) => row.memberId),
    ).toEqual(['member-1', 'member-2']);
    expect(await sundaySegments()).toEqual([]);
  });

  it('refuses a seat id outside the running week', async () => {
    const result = await callPost(requestClaim, {
      shiftId: buildEmptySeatId({
        shiftTemplateId: SUNDAY_TEMPLATE.id,
        date: '2026-12-20',
        seatIndex: 0,
      }),
      startTime: '04:00',
      endTime: '08:00',
    });

    expect(result).toMatchObject({
      success: false,
      error: 'This shift does not need cover.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('a takeover piece dropped through registration', () => {
  const piece = (overrides: Parameters<typeof buildSegmentRow>[0]) =>
    buildSegmentRow({
      source: 'TAKEOVER',
      originShiftId: 'shift-evening',
      ...overrides,
    });

  beforeEach(() => {
    store.shifts = [
      buildSegmentRow({ status: 'CANCELLED', cancelledViaRequest: true }),
      piece({
        id: 'dropped',
        memberId: 'member-ctv',
        endTime: '22:00',
        status: 'CANCELLED',
        cancelledAt: '2026-12-09T02:00:00.000Z',
      }),
      piece({ id: 'sibling', memberId: 'member-other', startTime: '22:00' }),
    ];
  });

  const listedShiftIds = async () =>
    ((await callGet(openSegmentsList)).segments as { shiftId: string }[]).map(
      (segment) => segment.shiftId,
    );

  it('is listed, claimed and approved once, then leaves the list', async () => {
    expect(await listedShiftIds()).toEqual(['dropped']);

    const claimed = await callPost(requestClaim, {
      shiftId: 'dropped',
      startTime: '19:00',
      endTime: '22:00',
    });

    expect(claimed).toMatchObject({ success: true, isApproved: true });
    expect(store.shifts[store.shifts.length - 1]).toMatchObject({
      memberId: 'member-1',
      originShiftId: 'shift-evening',
      startTime: '19:00',
      endTime: '22:00',
    });
    expect(await listedShiftIds()).toEqual([]);
    expect(
      await callPost(requestClaim, {
        shiftId: 'dropped',
        startTime: '19:00',
        endTime: '22:00',
      }),
    ).toEqual({ success: false, error: 'This shift does not need cover.' });
  });
});

describe('a template limited to some members (AC-6)', () => {
  beforeEach(() => {
    store.shifts = [leaveRow()];
    store.requests = [openLeave()];
    store.templates = [
      {
        id: 'template-evening',
        allowedMemberIds: ['member-allowed'],
        fixedMemberIds: [],
      },
    ];
  });

  const listedShiftIds = async () =>
    ((await callGet(openSegmentsList)).segments as { shiftId: string }[]).map(
      (segment) => segment.shiftId,
    );

  it('hides the piece from an outsider CS and shows it to a manager', async () => {
    expect(await listedShiftIds()).toEqual([]);

    givenAccess(MANAGER_ACCESS);

    expect(await listedShiftIds()).toEqual(['shift-evening']);
  });

  it("refuses an outsider CS's claim, writing nothing", async () => {
    const result = await callPost(requestClaim, {
      shiftId: 'shift-evening',
      startTime: '19:00',
      endTime: '22:00',
    });

    expect(result).toMatchObject({
      success: false,
      error: 'This shift is limited to its allowed members.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('lets a manager assign an outsider', async () => {
    givenAccess(MANAGER_ACCESS);
    store.shiftMembers = [buildShiftMember({ memberId: 'member-outsider' })];

    const result = await callPost(requestClaim, {
      shiftId: 'shift-evening',
      startTime: '19:00',
      endTime: '22:00',
      memberId: 'member-outsider',
    });

    expect(result).toMatchObject({ success: true, isApproved: true });
  });
});

describe('request-create', () => {
  it('refuses a second attendance fix for the same shift', async () => {
    store.shifts = [
      buildSegmentRow({ memberId: 'member-1', status: 'AUTO_CLOSED' }),
    ];
    store.requests = [
      buildRequest({
        id: 'fix-1',
        requestType: 'ATTENDANCE_FIX',
        status: 'PENDING',
        requesterId: 'member-1',
        shiftId: 'shift-evening',
      }),
    ];

    const result = await callPost(requestCreate, {
      type: 'ATTENDANCE_FIX',
      shiftId: 'shift-evening',
      checkInAt: '19:00',
      checkOutAt: '22:00',
      reason: 'Quên check-out',
    });

    expect(result).toEqual({
      success: false,
      error:
        'An attendance fix for this shift is already waiting for approval.',
    });
    expect(mutationsNamed('createShiftRequest')).toEqual([]);
  });

  it('flags the shift for cover and tells the managers about a new leave', async () => {
    store.shifts = [buildSegmentRow({ memberId: 'member-1' })];

    const result = await callPost(requestCreate, {
      type: 'LEAVE',
      shiftId: 'shift-evening',
      coverMode: 'OPEN_TEAM',
      reason: 'Ốm',
    });

    expect(result).toMatchObject({ success: true });
    expect(
      mutationsNamed('updateShift').map((mutation) => mutation.args),
    ).toEqual([
      {
        id: 'shift-evening',
        data: { needsCover: true, requestId: 'request-new-1' },
      },
    ]);
    expect(sentNotices()[0]).toMatchObject({
      kind: 'REQUEST_CREATED',
      recipients: 'MANAGERS',
    });
  });

  it('titles the request with who asked for what on which shift', async () => {
    store.shifts = [buildSegmentRow({ memberId: 'member-1' })];

    await callPost(requestCreate, {
      type: 'LEAVE',
      shiftId: 'shift-evening',
      coverMode: 'OPEN_TEAM',
      reason: 'Ốm',
    });

    expect(mutationsNamed('createShiftRequest')[0].args.data).toMatchObject({
      name: `Name member-1 · Leave · TC-TT-T ${THURSDAY}`,
    });
  });

  // The live API reads the unset substituteMemberId back as ''.
  it('asks the team for cover on an OPEN_TEAM leave and asks no substitute', async () => {
    store.shifts = [buildSegmentRow({ memberId: 'member-1' })];

    await callPost(requestCreate, {
      type: 'LEAVE',
      shiftId: 'shift-evening',
      coverMode: 'OPEN_TEAM',
      reason: 'Ốm',
    });

    const kinds = sentNotices().map((notice) => notice.kind);

    expect(kinds).toContain('COVER_NEEDED');
    expect(kinds).not.toContain('SUBSTITUTE_ASKED');
    expect(
      sentNotices().flatMap((notice) =>
        Array.isArray(notice.recipients) ? notice.recipients : [],
      ),
    ).not.toContain('');
  });

  describe('a leave on a started shift nobody checked in to (late leave)', () => {
    const LATE_NOW = new Date('2026-12-10T19:20:00+07:00');

    beforeEach(() => {
      vi.setSystemTime(LATE_NOW);
    });

    it('cancels the row at once as a late cancel and tells the managers', async () => {
      store.shifts = [buildSegmentRow({ memberId: 'member-1' })];

      const result = await callPost(requestCreate, {
        type: 'LEAVE',
        shiftId: 'shift-evening',
        reason: 'Mất điện',
      });

      expect(result).toMatchObject({
        success: true,
        request: { status: 'APPROVED', requestType: 'LEAVE' },
      });
      expect(
        mutationsNamed('updateShift').map((mutation) => mutation.args),
      ).toEqual([
        {
          id: 'shift-evening',
          data: {
            status: 'CANCELLED',
            cancelledAt: LATE_NOW.toISOString(),
            cancelledById: 'member-1',
            cancelReason: 'Mất điện',
            isLateCancel: true,
            cancelledViaRequest: false,
            needsCover: false,
            requestId: 'request-new-1',
          },
        },
      ]);
      expect(sentNotices()).toEqual([
        expect.objectContaining({
          kind: 'LEAVE_AFTER_START',
          recipients: 'MANAGERS',
          includeCtvGroup: false,
        }),
      ]);
    });

    it('refuses a started shift the member already checked in to', async () => {
      store.shifts = [
        buildSegmentRow({
          memberId: 'member-1',
          status: 'IN_PROGRESS',
          checkInAt: '2026-12-10T12:01:00.000Z',
        }),
      ];

      const result = await callPost(requestCreate, {
        type: 'LEAVE',
        shiftId: 'shift-evening',
        reason: 'Mất điện',
      });

      expect(result).toMatchObject({
        success: false,
        error: 'This shift has already started.',
      });
      expect(mutationsNamed('updateShift')).toEqual([]);
    });
  });
});

describe('request-decide', () => {
  beforeEach(() => {
    givenAccess(MANAGER_ACCESS);
    store.shifts = [leaveRow()];
    store.requests = [
      openLeave(),
      buildRequest({
        id: 'claim-1',
        requestType: 'CLAIM',
        status: 'PENDING',
        requesterId: 'member-2',
        parentRequestId: 'leave-1',
        segmentStartTime: '19:00',
        segmentEndTime: '22:00',
      }),
    ];
  });

  it('refuses to approve into a locked month and writes nothing', async () => {
    store.timesheets = [
      buildTimesheetRow({
        month: '2026-12',
        lockedAt: '2026-12-09T01:00:00.000Z',
      }),
    ];

    const result = await callPost(requestDecide, {
      requestId: 'claim-1',
      decision: 'APPROVE',
    });

    expect(result).toEqual({
      success: false,
      error: 'This month is locked. Unlock it before changing its shifts.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('splits the leave row: the claimant gets 19-22, 22-24 opens to the CTV group (AC-16)', async () => {
    const result = await callPost(requestDecide, {
      requestId: 'claim-1',
      decision: 'APPROVE',
    });

    expect(result).toMatchObject({ success: true });
    expect(
      store.shifts.map((shift) => [
        shift.id,
        shift.memberId,
        shift.status,
        shift.startTime,
        shift.endTime,
      ]),
    ).toEqual([
      ['shift-evening', 'member-requester', 'CANCELLED', '19:00', '24:00'],
      ['shift-new-1', 'member-2', 'UPCOMING', '19:00', '22:00'],
      ['shift-new-2', null, 'OPEN', '22:00', '24:00'],
    ]);
    expect(findRequest('claim-1')?.status).toBe('APPROVED');
    expect(findRequest('leave-1')?.status).toBe('APPROVED');
    expect(
      sentNotices().find((notice) => notice.kind === 'COVER_NEEDED'),
    ).toMatchObject({ includeCtvGroup: true });
  });

  describe('a run cut off after the row was split', () => {
    beforeEach(async () => {
      store.failNextMutation = 'updateShiftRequest';

      expect(
        await callPost(requestDecide, {
          requestId: 'claim-1',
          decision: 'APPROVE',
        }),
      ).toMatchObject({ success: false });
      expect(findRequest('claim-1')?.status).toBe('PENDING');
      vi.mocked(notify).mockClear();
    });

    it('finishes on a retry without splitting again', async () => {
      const result = await callPost(requestDecide, {
        requestId: 'claim-1',
        decision: 'APPROVE',
      });

      expect(result).toMatchObject({ success: true });
      expect(store.shifts).toHaveLength(3);
      expect(findRequest('claim-1')?.status).toBe('APPROVED');
      expect(findRequest('leave-1')?.status).toBe('APPROVED');
      expect(sentNotices().map((notice) => notice.dedupeKey)).toEqual(
        expect.arrayContaining([
          'request-decided:claim-1',
          'leave-covered:claim-1',
          'cover-needed:claim-1',
        ]),
      );
    });

    it('refuses a reject, so the substitute who holds the row hears nothing', async () => {
      const result = await callPost(requestDecide, {
        requestId: 'claim-1',
        decision: 'REJECT',
      });

      expect(result).toEqual({
        success: false,
        error: 'This request was already carried out. Approve it to finish.',
      });
      expect(notify).not.toHaveBeenCalled();
      expect(findRequest('claim-1')?.status).toBe('PENDING');
    });

    it('refuses the claimant cancelling, so the piece they hold is not orphaned', async () => {
      givenAccess({ ...CS_ACCESS, workspaceMemberId: 'member-2' });

      expect(await callPost(requestCancel, { requestId: 'claim-1' })).toEqual({
        success: false,
        error: CARRYING_OUT_REFUSAL,
      });
      expect(findRequest('claim-1')?.status).toBe('PENDING');
    });
  });

  it('writes the takeover piece before the open piece, so a cut-off run marks the claim', async () => {
    store.requests[1] = {
      ...store.requests[1],
      segmentStartTime: '22:00',
      segmentEndTime: '24:00',
    };

    await callPost(requestDecide, {
      requestId: 'claim-1',
      decision: 'APPROVE',
    });

    expect(
      mutationsNamed('createShift').map((mutation) => [
        mutation.args.data.memberId,
        mutation.args.data.startTime,
      ]),
    ).toEqual([
      ['member-2', '22:00'],
      [null, '19:00'],
    ]);
  });

  describe('a run cut off after the takeover piece was written, before the split', () => {
    beforeEach(async () => {
      store.failNextMutation = 'updateShift';

      expect(
        await callPost(requestDecide, {
          requestId: 'claim-1',
          decision: 'APPROVE',
        }),
      ).toMatchObject({ success: false });
      expect(
        store.shifts.map((shift) => [shift.id, shift.memberId, shift.status]),
      ).toEqual([
        ['shift-evening', 'member-requester', 'UPCOMING'],
        ['shift-new-1', 'member-2', 'UPCOMING'],
        ['shift-new-2', null, 'OPEN'],
      ]);
      mutations.length = 0;
      vi.mocked(notify).mockClear();
    });

    it('refuses a reject of the claim', async () => {
      expect(
        await callPost(requestDecide, {
          requestId: 'claim-1',
          decision: 'REJECT',
        }),
      ).toEqual({
        success: false,
        error: 'This request was already carried out. Approve it to finish.',
      });
      expect(mutations).toEqual([]);
    });

    it('refuses a reject of the leave, which would reject the claim too', async () => {
      expect(
        await callPost(requestDecide, {
          requestId: 'leave-1',
          decision: 'REJECT',
        }),
      ).toEqual({
        success: false,
        error:
          'A claim on this leave was already carried out. Approve that claim to finish.',
      });
      expect(mutations).toEqual([]);
    });

    it('refuses the claimant cancelling', async () => {
      givenAccess({ ...CS_ACCESS, workspaceMemberId: 'member-2' });

      expect(await callPost(requestCancel, { requestId: 'claim-1' })).toEqual({
        success: false,
        error: CARRYING_OUT_REFUSAL,
      });
      expect(mutations).toEqual([]);
    });

    it.each([
      ['before the window starts', REQUEST_NOW],
      ['once the window has started', new Date('2026-12-10T19:30:00+07:00')],
    ])(
      'finishes on a retry %s without writing the pieces again',
      async (_label, now) => {
        vi.setSystemTime(now);

        expect(
          await callPost(requestDecide, {
            requestId: 'claim-1',
            decision: 'APPROVE',
          }),
        ).toMatchObject({ success: true });
        expect(mutationsNamed('createShift')).toEqual([]);
        expect(
          store.shifts.map((shift) => [shift.id, shift.memberId, shift.status]),
        ).toEqual([
          ['shift-evening', 'member-requester', 'CANCELLED'],
          ['shift-new-1', 'member-2', 'UPCOMING'],
          ['shift-new-2', null, 'OPEN'],
        ]);
        expect(findRequest('claim-1')?.status).toBe('APPROVED');
        expect(findRequest('leave-1')?.status).toBe('APPROVED');
      },
    );
  });

  describe('a swap cut off midway', () => {
    beforeEach(() => {
      store.shifts = [
        buildSegmentRow({ id: 'own', memberId: 'member-requester' }),
        buildSegmentRow({
          id: 'other',
          date: SUNDAY,
          memberId: 'member-2',
          source: 'REGISTRATION',
        }),
      ];
      store.requests = [
        buildRequest({
          id: 'swap-1',
          requestType: 'SWAP',
          status: 'PENDING',
          shiftId: 'own',
          swapShiftId: 'other',
          substituteMemberId: 'member-2',
        }),
      ];
    });

    const holders = () => store.shifts.map((shift) => shift.memberId);

    describe.each([
      [
        'after the first holder change',
        () => {
          store.shifts[0].memberId = 'member-2';
        },
      ],
      [
        'after both holder changes',
        async () => {
          store.failNextMutation = 'updateShiftRequest';

          expect(
            await callPost(requestDecide, {
              requestId: 'swap-1',
              decision: 'APPROVE',
            }),
          ).toMatchObject({ success: false });
        },
      ],
    ])('%s', (_label, cutOff) => {
      beforeEach(async () => {
        await cutOff();
        mutations.length = 0;
      });

      it('refuses a reject, keeping the request and the holders as they are', async () => {
        const before = holders();

        expect(
          await callPost(requestDecide, {
            requestId: 'swap-1',
            decision: 'REJECT',
          }),
        ).toEqual({
          success: false,
          error: 'This request was already carried out. Approve it to finish.',
        });
        expect(mutations).toEqual([]);
        expect(holders()).toEqual(before);
        expect(findRequest('swap-1')?.status).toBe('PENDING');
      });

      it('refuses the requester cancelling', async () => {
        givenAccess({ ...CS_ACCESS, workspaceMemberId: 'member-requester' });

        expect(await callPost(requestCancel, { requestId: 'swap-1' })).toEqual({
          success: false,
          error: CARRYING_OUT_REFUSAL,
        });
        expect(mutations).toEqual([]);
      });

      it.each([
        ['before the shifts start', REQUEST_NOW],
        [
          'once both shifts have started',
          new Date('2026-12-13T19:30:00+07:00'),
        ],
      ])(
        'finishes on a retry %s without exchanging a holder twice',
        async (_label, now) => {
          vi.setSystemTime(now);

          const pendingWrites = holders().filter(
            (memberId, index) =>
              memberId === ['member-requester', 'member-2'][index],
          ).length;

          expect(
            await callPost(requestDecide, {
              requestId: 'swap-1',
              decision: 'APPROVE',
            }),
          ).toMatchObject({ success: true });
          expect(mutationsNamed('updateShift')).toHaveLength(pendingWrites);
          expect(holders()).toEqual(['member-2', 'member-requester']);
          expect(findRequest('swap-1')?.status).toBe('APPROVED');
        },
      );
    });
  });

  describe('an arranged leave cut off midway', () => {
    beforeEach(() => {
      store.requests = [
        buildRequest({
          id: 'leave-1',
          status: 'PENDING',
          coverMode: 'ARRANGED',
          substituteMemberId: 'member-1',
          segmentStartTime: '19:00',
          segmentEndTime: '22:00',
        }),
      ];
    });

    describe.each([
      ['after its pieces were written', 'updateShift', 'UPCOMING'],
      ['after its row was split', 'updateShiftRequest', 'CANCELLED'],
    ])('%s', (_label, failingMutation, originalStatus) => {
      beforeEach(async () => {
        store.failNextMutation = failingMutation;

        expect(
          await callPost(requestDecide, {
            requestId: 'leave-1',
            decision: 'APPROVE',
          }),
        ).toMatchObject({ success: false });
        expect(store.shifts.map((shift) => shift.status)).toEqual([
          originalStatus,
          'UPCOMING',
          'OPEN',
        ]);
        mutations.length = 0;
      });

      it('refuses the substitute declining, so the hours they hold stay theirs', async () => {
        givenAccess(CS_ACCESS);

        expect(
          await callPost(requestDeclineSubstitute, { requestId: 'leave-1' }),
        ).toEqual({ success: false, error: CARRYING_OUT_REFUSAL });
        expect(mutations).toEqual([]);
        expect(findRequest('leave-1')).toMatchObject({
          status: 'PENDING',
          substituteMemberId: 'member-1',
        });
      });

      it('refuses a reject', async () => {
        expect(
          await callPost(requestDecide, {
            requestId: 'leave-1',
            decision: 'REJECT',
          }),
        ).toEqual({
          success: false,
          error: 'This request was already carried out. Approve it to finish.',
        });
        expect(mutations).toEqual([]);
      });

      it.each([
        ['before the shift starts', REQUEST_NOW],
        ['once the shift has started', new Date('2026-12-10T19:30:00+07:00')],
      ])(
        'finishes on a retry %s without writing the pieces again',
        async (_label, now) => {
          vi.setSystemTime(now);

          expect(
            await callPost(requestDecide, {
              requestId: 'leave-1',
              decision: 'APPROVE',
            }),
          ).toMatchObject({ success: true });
          expect(mutationsNamed('createShift')).toEqual([]);
          expect(
            store.shifts.map((shift) => [shift.memberId, shift.status]),
          ).toEqual([
            ['member-requester', 'CANCELLED'],
            ['member-1', 'UPCOMING'],
            [null, 'OPEN'],
          ]);
          expect(findRequest('leave-1')?.status).toBe('APPROVED');
        },
      );
    });
  });

  it('finishes a swap whose first holder change landed before a failure', async () => {
    store.shifts = [
      buildSegmentRow({ id: 'own', memberId: 'member-requester' }),
      buildSegmentRow({
        id: 'other',
        date: SUNDAY,
        memberId: 'member-2',
        source: 'REGISTRATION',
      }),
    ];
    store.requests = [
      buildRequest({
        id: 'swap-1',
        requestType: 'SWAP',
        status: 'PENDING',
        shiftId: 'own',
        swapShiftId: 'other',
        substituteMemberId: 'member-2',
      }),
    ];
    // The first holder write landed, the run died before the second.
    store.shifts[0].memberId = 'member-2';

    const result = await callPost(requestDecide, {
      requestId: 'swap-1',
      decision: 'APPROVE',
    });

    expect(result).toMatchObject({ success: true });
    expect(store.shifts.map((shift) => shift.memberId)).toEqual([
      'member-2',
      'member-requester',
    ]);
    expect(findRequest('swap-1')?.status).toBe('APPROVED');
  });
});

describe('request-cancel', () => {
  it('gives a covered leave back without ever sending SHIFT_CANCELLED (edge 14)', async () => {
    store.shifts = [
      buildSegmentRow({
        memberId: 'member-1',
        status: 'CANCELLED',
        cancelledViaRequest: true,
        requestId: 'leave-1',
      }),
      buildSegmentRow({
        id: 'takeover',
        memberId: 'member-2',
        source: 'TAKEOVER',
        requestId: 'claim-1',
        originShiftId: 'shift-evening',
      }),
    ];
    store.requests = [
      buildRequest({
        id: 'leave-1',
        status: 'APPROVED',
        requesterId: 'member-1',
      }),
      buildRequest({
        id: 'claim-1',
        requestType: 'CLAIM',
        status: 'APPROVED',
        requesterId: 'member-2',
        parentRequestId: 'leave-1',
        segmentStartTime: '19:00',
        segmentEndTime: '24:00',
      }),
    ];

    const result = await callPost(requestCancel, { requestId: 'leave-1' });

    expect(result).toMatchObject({ success: true });
    expect(
      store.shifts.map((shift) => [shift.id, shift.memberId, shift.status]),
    ).toEqual([
      ['shift-evening', 'member-1', 'UPCOMING'],
      ['takeover', 'member-2', 'CANCELLED'],
    ]);
    expect(sentNotices().map((notice) => notice.kind)).toEqual([
      'LEAVE_CANCELLED',
      'LEAVE_CANCELLED',
    ]);
  });

  it("refuses someone else's request", async () => {
    store.requests = [openLeave()];

    const result = await callPost(requestCancel, { requestId: 'leave-1' });

    expect(result).toEqual(forbidden('You can only cancel your own request.'));
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('requests-list', () => {
  beforeEach(() => {
    store.requests = [
      buildRequest({ id: 'sent', requesterId: 'member-1', shiftId: null }),
      buildRequest({
        id: 'asked',
        requesterId: 'member-2',
        coverMode: 'ARRANGED',
        substituteMemberId: 'member-1',
        shiftId: null,
      }),
      buildRequest({ id: 'other', requesterId: 'member-3', shiftId: null }),
    ];
  });

  it('shows a CS only the requests they sent or were asked to cover', async () => {
    const result = await callGet(requestsList, { status: 'ALL' });

    expect(
      (result.requests as { id: string }[]).map((request) => request.id).sort(),
    ).toEqual(['asked', 'sent']);
  });

  it('shows a manager every request', async () => {
    givenAccess(MANAGER_ACCESS);

    const result = await callGet(requestsList, { status: 'ALL' });

    expect(result.requests).toHaveLength(3);
  });
});

describe('requests-list for the screen', () => {
  beforeEach(() => {
    store.shifts = [leaveRow()];
    store.requests = [
      openLeave(),
      buildRequest({
        id: 'claim-1',
        requestType: 'CLAIM',
        status: 'PENDING',
        requesterId: 'member-2',
        parentRequestId: 'leave-1',
        segmentStartTime: '19:00',
        segmentEndTime: '22:00',
        createdAt: '2026-12-09T02:00:00.000Z',
      }),
    ];
  });

  it('gives a manager the planned impact of each undecided request and no form', async () => {
    givenAccess(MANAGER_ACCESS);

    const result = await callGet(requestsList, { status: 'OPEN' });
    const impacts = result.impacts as Record<
      string,
      { after: { startTime: string; memberId: string | null }[] }
    >;

    expect(result).toMatchObject({ canManage: true, form: null });
    expect(Object.keys(impacts).sort()).toEqual(['claim-1', 'leave-1']);
    expect(
      impacts['claim-1'].after.map((item) => [item.startTime, item.memberId]),
    ).toEqual([
      ['19:00', 'member-2'],
      ['22:00', null],
    ]);
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('shows the month-lock refusal approving would meet (edge 21)', async () => {
    givenAccess(MANAGER_ACCESS);
    store.timesheets = [
      buildTimesheetRow({
        month: '2026-12',
        lockedAt: '2026-12-09T01:00:00.000Z',
      }),
    ];

    const result = await callGet(requestsList, { status: 'OPEN' });

    expect(result.impacts).toMatchObject({
      'claim-1': {
        before: [],
        after: [],
        error: {
          message:
            'This month is locked. Unlock it before changing its shifts.',
        },
      },
    });
  });

  it('tells a manager when an undecided request has no shift left to plan on', async () => {
    givenAccess(MANAGER_ACCESS);
    store.shifts = [];

    const result = await callGet(requestsList, { status: 'OPEN' });

    expect(result.impacts).toMatchObject({
      'leave-1': { error: { message: 'Shift not found.' } },
      'claim-1': { error: { message: 'Shift not found.' } },
    });
  });

  it('keeps the pending takeovers of the listed leaves under a leave filter', async () => {
    givenAccess(MANAGER_ACCESS);

    const result = await callGet(requestsList, {
      status: 'OPEN',
      type: 'LEAVE',
    });

    expect(
      (result.requests as { id: string }[]).map((request) => request.id),
    ).toEqual(['leave-1', 'claim-1']);
    expect(Object.keys(result.impacts as object).sort()).toEqual([
      'claim-1',
      'leave-1',
    ]);
  });

  it('names who holds the shift and carries the claims of a leave', async () => {
    givenAccess(MANAGER_ACCESS);

    const result = await callGet(requestsList, { status: 'OPEN' });
    const leave = (
      result.requests as {
        id: string;
        holderName: string | null;
        claims: { id: string }[];
      }[]
    ).find((request) => request.id === 'leave-1');

    expect(leave).toMatchObject({
      holderName: 'Name member-requester',
      claims: [{ id: 'claim-1' }],
    });
  });

  it('gives a CS the form options of their own shifts and no impact', async () => {
    store.shifts = [
      buildSegmentRow({ id: 'own-thursday', memberId: 'member-1' }),
      buildSegmentRow({
        id: 'team-thursday',
        memberId: 'member-2',
        startTime: '14:00',
        endTime: '19:00',
      }),
    ];

    const result = await callGet(requestsList, { status: 'ALL' });
    const form = result.form as {
      upcomingShifts: { id: string; weekMinutesAfterLeave: number }[];
      teamShifts: { id: string }[];
    };

    expect(result).toMatchObject({
      callerId: 'member-1',
      canManage: false,
      impacts: {},
    });
    expect(form.upcomingShifts).toEqual([
      expect.objectContaining({ id: 'own-thursday', weekMinutesAfterLeave: 0 }),
    ]);
    expect(form.teamShifts.map((shift) => shift.id)).toEqual(['team-thursday']);
  });
});
