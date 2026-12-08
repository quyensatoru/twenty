import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type MyShiftOverview } from '../../types/my-shift-overview';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftRow } from '../../types/shift-row';
import { buildShift } from '../../utils/__tests__/attendance-fixtures';
import { buildShiftMember } from '../../utils/__tests__/timesheet-fixtures';
import { computeShiftInstants } from '../../utils/shift-instant.util';
import myShiftGet from '../my-shift-get';
import { createCrispPageFake } from '../utils/__tests__/crisp-rest-fake';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';
import { page, type QueryArgs } from '../utils/__tests__/timesheet-fake-client';
import { requestCrispPage } from '../utils/request-crisp-page.util';

type Store = {
  shifts: ShiftRow[];
  shiftMembers: ShiftMemberRow[];
  waits: CrispResponseWaitRow[];
  messages: Record<string, unknown>[];
  conversations: Record<string, unknown>[];
  requests: Record<string, unknown>[];
  names: Record<string, string>;
};

let store: Store;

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
          edges: ids
            .filter((memberId) => store.names[memberId] !== undefined)
            .map((memberId) => ({
              node: {
                id: memberId,
                name: { firstName: store.names[memberId], lastName: null },
              },
            })),
        },
      };
    }

    const tables: Record<string, object[]> = {
      shifts: store.shifts,
      shiftMembers: store.shiftMembers,
      crispResponseWaits: store.waits,
      shiftRequests: store.requests,
    };

    // Templates, holidays and settings: none stored, the defaults stand in.
    return { [name]: page(tables[name] ?? [], args) };
  }),
  mutation: vi.fn(async () => ({})),
} as unknown as ApiClient;

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/request-crisp-page.util', () => ({
  requestCrispPage: vi.fn(),
}));
vi.mock('../utils/read-actor.util', () => ({
  readActor: vi.fn(async (workspaceMemberId: string | null) => ({
    workspaceMemberId,
    permissionFlags: [],
  })),
}));

// Design CaCuaToi: Thursday 03/12/2026, Hương on Chiều 14:00–19:00 checked in
// 14:11, about to check out at 18:58.
const THURSDAY = '2026-12-03';
const NOW = new Date(`${THURSDAY}T18:58:00+07:00`);

const at = (time: string, date: string = THURSDAY): string =>
  new Date(`${date}T${time}:00+07:00`).toISOString();

const row = ({
  id,
  memberId,
  date = THURSDAY,
  startTime,
  endTime,
  templateName,
  ...overrides
}: {
  id: string;
  memberId: string | null;
  date?: string;
  startTime: string;
  endTime: string;
  templateName: string;
} & Partial<ShiftRow>): ShiftRow =>
  buildShift({
    id,
    memberId,
    date,
    startTime,
    endTime,
    templateName,
    templateCode: null,
    ...computeShiftInstants({ date, startTime, endTime }),
    ...overrides,
  });

const pendingWait = (
  id: string,
  conversationId: string,
  time: string,
  shiftIds: string[],
): CrispResponseWaitRow => ({
  id,
  name: null,
  crispConversationId: conversationId,
  sessionId: `session_${conversationId}`,
  websiteId: 'website-mida',
  appName: 'MIDA',
  shopDomain: `${conversationId}.myshopify.com`,
  customerMessageAt: at(time),
  endedAt: null,
  endedBy: null,
  waitMinutes: null,
  level: 'PENDING',
  memberIds: ['huong'],
  shiftIds,
  isOutsideShift: false,
  alertSentAt: null,
  ignoredById: null,
  ignoreReason: null,
  ignoredAt: null,
});

const callAs = async (callerId: string) =>
  (await myShiftGet.config.handler(
    {} as never,
    { workspaceMemberId: callerId } as never,
  )) as Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(requestCrispPage).mockImplementation(
    createCrispPageFake(() => ({
      crispMessages: store.messages,
      crispConversations: store.conversations,
    })),
  );
  store = {
    shifts: [
      row({
        id: 'huong-wed',
        memberId: 'huong',
        date: '2026-12-02',
        startTime: '14:00',
        endTime: '19:00',
        templateName: 'Chiều',
        status: 'COMPLETED',
        checkInAt: at('14:01', '2026-12-02'),
        checkOutAt: at('19:00', '2026-12-02'),
        workingMinutes: 300,
      }),
      row({
        id: 'sang',
        memberId: 'vy-vtk',
        startTime: '08:00',
        endTime: '14:00',
        templateName: 'Sáng',
        status: 'COMPLETED',
        checkOutAt: at('14:02'),
        handoverNote: 'Lumen Home: dashboard chậm, đã báo dev.',
      }),
      row({
        id: 'huong-chieu',
        memberId: 'huong',
        startTime: '14:00',
        endTime: '19:00',
        templateName: 'Chiều',
        status: 'IN_PROGRESS',
        checkInAt: at('14:11'),
        checkInLateMinutes: 11,
      }),
      row({
        id: 'toi-vy',
        memberId: 'vy-nmk',
        startTime: '19:00',
        endTime: '24:00',
        templateName: 'Tối',
      }),
      row({
        id: 'toi-linh',
        memberId: 'linh',
        startTime: '19:00',
        endTime: '24:00',
        templateName: 'Tối',
      }),
      row({
        id: 'linh-wed',
        memberId: 'linh',
        date: '2026-12-02',
        startTime: '19:00',
        endTime: '24:00',
        templateName: 'Tối',
        status: 'ABSENT',
      }),
      row({
        id: 'huong-fri',
        memberId: 'huong',
        date: '2026-12-04',
        startTime: '14:00',
        endTime: '19:00',
        templateName: 'Chiều',
      }),
    ],
    shiftMembers: [
      buildShiftMember({ id: 'm-huong', memberId: 'huong' }),
      buildShiftMember({ id: 'm-linh', memberId: 'linh' }),
    ],
    waits: [
      pendingWait('wait-lumen', 'lumen-home', '15:10', ['huong-chieu']),
      pendingWait('wait-greenline', 'greenline-bikes', '18:51', [
        'huong-chieu',
      ]),
      {
        ...pendingWait('wait-slow', 'bloom-basket', '16:00', ['huong-chieu']),
        endedAt: at('16:07'),
        endedBy: 'REPLY',
        waitMinutes: 7,
        level: 'SLOW',
      },
      {
        ...pendingWait('wait-resolved', 'oak-candles', '17:00', [
          'huong-chieu',
        ]),
        endedAt: at('17:02'),
        endedBy: 'REPLY',
        waitMinutes: 2,
        level: 'OK',
      },
    ],
    messages: [
      {
        id: 'note-1',
        conversationId: 'lumen-home',
        messageType: 'note',
        sentAt: at('18:40'),
      },
      {
        id: 'reply-1',
        conversationId: 'greenline-bikes',
        messageType: 'text',
        sentAt: at('18:52'),
      },
    ],
    conversations: [
      { id: 'lumen-home', status: 'UNRESOLVED', lastMessageExcerpt: null },
      { id: 'bloom-basket', status: 'UNRESOLVED', lastMessageExcerpt: null },
      { id: 'oak-candles', status: 'RESOLVED', lastMessageExcerpt: null },
      {
        id: 'greenline-bikes',
        status: 'PENDING',
        lastMessageExcerpt: 'Hỏi về gói Pro',
      },
    ],
    requests: [],
    names: {
      huong: 'Hương ND',
      'vy-vtk': 'Vy VTK',
      'vy-nmk': 'Vy NMK',
      linh: 'Linh LT1',
    },
  };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('my-shift-get', () => {
  it('answers someone outside CS Shift with a 403', async () => {
    expect(await callAs('stranger')).toMatchObject({ status: 403 });
  });

  it("gives a CS their shift being worked, the handover and the shift's Crisp", async () => {
    const result = (await callAs('huong')) as MyShiftOverview & {
      success: boolean;
    };

    expect(result.success).toBe(true);
    expect(result.now).toBe(NOW.toISOString());
    expect(result.card).toMatchObject({
      shiftId: 'huong-chieu',
      phase: 'IN_PROGRESS',
      checkInLateMinutes: 11,
      fullPayCheckOutAt: at('18:50'),
      autoClosesAt: at('20:00'),
    });
    expect(result.handovers).toEqual([
      expect.objectContaining({
        memberName: 'Vy VTK',
        templateName: 'Sáng',
        checkOutAt: at('14:02'),
        note: 'Lumen Home: dashboard chậm, đã báo dev.',
      }),
    ]);
    expect(result.nextTeam).toEqual({
      templateName: 'Tối',
      memberNames: ['Vy NMK', 'Linh LT1'],
    });
    expect(
      result.openConversations.map((conversation) => [
        conversation.crispConversationId,
        conversation.isAwaitingReply,
        conversation.isNoted,
        conversation.excerpt,
      ]),
    ).toEqual([
      ['lumen-home', true, true, null],
      // Answered at 16:07 but still open in Crisp.
      ['bloom-basket', false, false, null],
      ['greenline-bikes', true, false, 'Hỏi về gói Pro'],
    ]);
    expect(result.crisp).toMatchObject({
      shiftId: 'huong-chieu',
      isCurrent: true,
      customerMessageCount: 4,
      slowCount: 1,
      verySlowCount: 0,
    });
    expect(result.rules.requireCrispNoteOnCheckOut).toBe(true);
  });

  it('gives a CS only their own rows for the week, upcoming and history', async () => {
    const huong = (await callAs('huong')) as MyShiftOverview;

    expect(huong.week).toMatchObject({
      workedMinutes: 300,
      registeredMinutes: 900,
      minWeeklyMinutes: 1740,
    });
    expect(huong.upcoming.map((item) => item.id)).toEqual(['huong-fri']);
    expect(huong.history.map((item) => item.id)).toEqual(['huong-wed']);

    const linh = (await callAs('linh')) as MyShiftOverview;

    expect(linh.card).toMatchObject({ shiftId: 'toi-linh', phase: 'BEFORE' });
    expect(linh.history).toEqual([
      expect.objectContaining({ id: 'linh-wed', kind: 'ABSENT' }),
    ]);
    expect(linh.week.registeredMinutes).toBe(600);
    expect(linh.openConversations).toEqual([]);
    // Linh's own Tối shift left no note; Hương's Chiều precedes it.
    expect(linh.handovers).toEqual([]);

    const shiftQueries = vi
      .mocked(fakeClient.query)
      .mock.calls.map(([request]) => request as Record<string, unknown>)
      .filter((request) => 'shifts' in request)
      .map(
        (request) =>
          (request.shifts as { __args: { filter: unknown } }).__args.filter,
      );

    expect(JSON.stringify(shiftQueries)).toContain(
      '{"memberId":{"eq":"linh"}}',
    );
  });

  it('says whether the auto-closed shift already has a pending attendance fix', async () => {
    vi.setSystemTime(new Date(at('20:30')));
    store.shifts = store.shifts.map((shift) =>
      shift.id === 'huong-chieu'
        ? { ...shift, status: 'AUTO_CLOSED', autoClosedAt: at('20:00') }
        : shift,
    );
    const fix = {
      id: 'fix-1',
      shiftId: 'huong-chieu',
      requesterId: 'huong',
      requestType: 'ATTENDANCE_FIX',
      status: 'PENDING',
      deletedAt: null,
    };

    const before = (await callAs('huong')) as MyShiftOverview;

    expect(before.card).toMatchObject({
      shiftId: 'huong-chieu',
      phase: 'AUTO_CLOSED',
    });
    expect(before.hasPendingAttendanceFix).toBe(false);

    store.requests = [{ ...fix, requesterId: 'linh' }];
    expect(
      ((await callAs('huong')) as MyShiftOverview).hasPendingAttendanceFix,
    ).toBe(false);

    store.requests = [{ ...fix, status: 'REJECTED' }];
    expect(
      ((await callAs('huong')) as MyShiftOverview).hasPendingAttendanceFix,
    ).toBe(false);

    store.requests = [fix];
    expect(
      ((await callAs('huong')) as MyShiftOverview).hasPendingAttendanceFix,
    ).toBe(true);
  });
});
