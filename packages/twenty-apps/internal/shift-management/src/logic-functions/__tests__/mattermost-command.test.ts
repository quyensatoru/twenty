import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftRow } from '../../types/shift-row';
import {
  buildNightShift,
  buildShift,
  ictInstant,
  NIGHT_SHIFT_DATE,
  SHIFT_DATE,
} from '../../utils/__tests__/attendance-fixtures';
import { computeShiftInstants } from '../../utils/shift-instant.util';
import mattermostCommand from '../mattermost-command';
import { forbidden } from '../utils/http-response.util';
import {
  type AttendanceMutation,
  type AttendanceStore,
  createAttendanceFakeClient,
  emptyAttendanceStore,
} from '../utils/__tests__/attendance-fake-client';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

const COMMAND_TOKEN = 'mm-command-token';
const MATTERMOST_USER_ID = 'mm-user-1';
// The route is public: there is no caller, so no member in the context.
const PUBLIC_CONTEXT = { workspaceMemberId: null };
const NOT_LINKED_REPLY =
  'Tài khoản Mattermost này chưa được liên kết với CS Shift. Nhờ quản lý liên kết trong Cài đặt › Thành viên.';

let store: AttendanceStore;
let settingRows: Record<string, unknown>[];
const recorded: AttendanceMutation[] = [];

const storeClient = createAttendanceFakeClient(() => store, recorded);
const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) =>
    'shiftSettings' in request
      ? { shiftSettings: { edges: settingRows.map((node) => ({ node })) } }
      : storeClient.query(request),
  ),
  mutation: storeClient.mutation,
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));

const buildMember = (
  overrides: Partial<ShiftMemberRow> = {},
): ShiftMemberRow => ({
  id: 'shift-member-1',
  memberId: 'member-1',
  memberRole: 'CS',
  crispName: null,
  mattermostUserId: MATTERMOST_USER_ID,
  isActive: true,
  leftAt: null,
  ...overrides,
});

const buildAfternoon = (overrides: Partial<ShiftRow> = {}) =>
  buildShift({ templateCode: 'TC-TT-C', ...overrides });

const send = async (
  text: string,
  body: Record<string, unknown> = {},
): Promise<unknown> =>
  mattermostCommand.config.handler(
    {
      body: {
        token: COMMAND_TOKEN,
        user_id: MATTERMOST_USER_ID,
        user_name: 'cs.one',
        text,
        ...body,
      },
    } as never,
    PUBLIC_CONTEXT as never,
  );

const at = (time: string, date?: string) => {
  vi.setSystemTime(ictInstant(time, date));
};

const writesNamed = (name: string) =>
  recorded.filter((mutation) => mutation.name === name).map(({ args }) => args);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubEnv('MATTERMOST_COMMAND_TOKEN', COMMAND_TOKEN);
  store = {
    ...emptyAttendanceStore(),
    shiftMembers: [buildMember()],
    shifts: [buildAfternoon()],
  };
  settingRows = [];
  recorded.length = 0;
  vi.mocked(fakeClient.query).mockClear();
  at('14:11');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the token gate', () => {
  it.each([
    ['a wrong token', { token: 'not-the-token' }],
    ['no token', { token: undefined }],
    ['a token that is not text', { token: 12345 }],
    ['an empty token', { token: '' }],
  ])('answers 403 for %s, touching no data', async (_label, body) => {
    expect(await send('!shift checkin TC-TT-C', body)).toEqual(
      forbidden('Forbidden.'),
    );
    expect(fakeClient.query).not.toHaveBeenCalled();
    expect(recorded).toEqual([]);
  });

  it('answers 403 when the request has no body', async () => {
    expect(
      await mattermostCommand.config.handler(
        { body: null } as never,
        PUBLIC_CONTEXT as never,
      ),
    ).toEqual(forbidden('Forbidden.'));
  });

  it.each([undefined, '', '   '])(
    'answers 403 to every request while the token is %j',
    async (configured) => {
      vi.stubEnv('MATTERMOST_COMMAND_TOKEN', configured);

      expect(await send('!shift checkin TC-TT-C', { token: '' })).toEqual(
        forbidden('Forbidden.'),
      );
      expect(await send('!shift checkin TC-TT-C')).toEqual(
        forbidden('Forbidden.'),
      );
      expect(fakeClient.query).not.toHaveBeenCalled();
    },
  );

  it('never echoes the token', async () => {
    const refusal = await send('!shift checkin TC-TT-C', { token: 'guess' });
    const reply = await send('!shift foo');

    expect(JSON.stringify(refusal)).not.toContain(COMMAND_TOKEN);
    expect(JSON.stringify(refusal)).not.toContain('guess');
    expect(JSON.stringify(reply)).not.toContain(COMMAND_TOKEN);
  });
});

describe('the command text', () => {
  it('answers the usage for a command it does not know, touching no data', async () => {
    expect(await send('!shift foo')).toEqual({
      text: 'Sai cú pháp. Dùng: !shift checkin [mã ca] hoặc !shift checkout [mã ca].',
    });
    expect(fakeClient.query).not.toHaveBeenCalled();
  });
});

describe('the Mattermost account', () => {
  it('refuses an account no member is linked to, writing nothing', async () => {
    expect(
      await send('!shift checkin TC-TT-C', { user_id: 'someone-else' }),
    ).toEqual({ text: NOT_LINKED_REPLY });
    expect(recorded).toEqual([]);
  });

  it.each([undefined, '', '   ', 42])(
    'refuses a request whose user id is %j without matching blank links',
    async (userId) => {
      store.shiftMembers = [buildMember({ mattermostUserId: '' })];

      expect(await send('!shift checkin TC-TT-C', { user_id: userId })).toEqual(
        { text: NOT_LINKED_REPLY },
      );
      expect(recorded).toEqual([]);
    },
  );

  it('refuses an inactive member, writing nothing', async () => {
    store.shiftMembers = [buildMember({ isActive: false })];

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Tài khoản của bạn không còn hoạt động trong CS Shift nên lệnh không được ghi nhận.',
    });
    expect(recorded).toEqual([]);
    expect(store.shifts[0].checkInAt).toBeNull();
  });

  it('uses the active row when an old inactive one holds the same id', async () => {
    store.shiftMembers = [
      buildMember({ id: 'old-row', memberId: 'member-9', isActive: false }),
      buildMember(),
    ];

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Đã check-in ca TC-TT-C lúc 14:11. Bạn vào muộn 11 phút.',
    });
  });

  it('refuses a linked row that has no workspace member', async () => {
    store.shiftMembers = [buildMember({ memberId: null })];

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: NOT_LINKED_REPLY,
    });
    expect(recorded).toEqual([]);
  });
});

describe('!shift checkin', () => {
  it('records the check-in as a Mattermost punch (AC-4)', async () => {
    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Đã check-in ca TC-TT-C lúc 14:11. Bạn vào muộn 11 phút.',
    });
    expect(store.shifts[0]).toMatchObject({
      status: 'IN_PROGRESS',
      checkInAt: ictInstant('14:11').toISOString(),
      checkInLateMinutes: 11,
      attendanceSource: 'MATTERMOST',
    });
    expect(writesNamed('createShiftActivityLog')).toEqual([
      {
        data: expect.objectContaining({
          actorMemberId: 'member-1',
          action: 'CHECK_IN',
          entityId: 'shift-1',
          newValue: expect.objectContaining({ source: 'MATTERMOST' }),
        }),
      },
    ]);
  });

  it('matches the code whatever case it was typed in', async () => {
    expect(await send('!shift checkin tc-tt-c')).toMatchObject({
      text: expect.stringContaining('Đã check-in ca TC-TT-C'),
    });
  });

  it('answers a code that is none of the member shifts without writing (edge 2)', async () => {
    expect(await send('!shift checkin TC-TT-X')).toEqual({
      text: 'Bạn không có ca `TC-TT-X` hôm nay nên lệnh không được ghi nhận.',
    });
    expect(recorded).toEqual([]);
    expect(store.shifts[0].checkInAt).toBeNull();
  });

  it('keeps a typed code from notifying anyone', async () => {
    expect(await send('!shift checkin @channel`')).toEqual({
      text: 'Bạn không có ca `@channel` hôm nay nên lệnh không được ghi nhận.',
    });
  });

  it("never punches another member's row of the same code", async () => {
    store.shifts = [buildAfternoon({ memberId: 'member-2' })];

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Bạn không có ca `TC-TT-C` hôm nay nên lệnh không được ghi nhận.',
    });
    expect(recorded).toEqual([]);
    expect(store.shifts[0].checkInAt).toBeNull();
  });

  it('does not use a cancelled row', async () => {
    store.shifts = [buildAfternoon({ status: 'CANCELLED' })];

    expect(await send('!shift checkin TC-TT-C')).toMatchObject({
      text: expect.stringContaining('Bạn không có ca'),
    });
    expect(recorded).toEqual([]);
  });

  it('keeps the first check-in and says so in Vietnamese (edge 10)', async () => {
    store.shifts = [
      buildAfternoon({
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('14:00').toISOString(),
        attendanceSource: 'CRM',
      }),
    ];

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Bạn đã check-in ca này rồi.',
    });
    expect(recorded).toEqual([]);
    expect(store.shifts[0]).toMatchObject({
      checkInAt: ictInstant('14:00').toISOString(),
      attendanceSource: 'CRM',
    });
  });

  it('renders a rejection with its values in Vietnamese', async () => {
    at('13:30');

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Chưa tới giờ check-in — mở lúc 13:45.',
    });
    expect(recorded).toEqual([]);
  });

  it('reads the window from the saved setting', async () => {
    settingRows = [{ checkInOpensBeforeMinutes: 30 }];
    at('13:30');

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Đã check-in ca TC-TT-C lúc 13:30.',
    });
  });

  describe('the 00:00 shift of the next day', () => {
    beforeEach(() => {
      store.shifts = [
        buildNightShift({ templateCode: 'TC-TT-D' }),
        buildAfternoon({ status: 'COMPLETED' }),
      ];
    });

    it('opens from 23:45 (edge 11)', async () => {
      at('23:45');

      expect(await send('!shift checkin TC-TT-D')).toEqual({
        text: 'Đã check-in ca TC-TT-D lúc 23:45.',
      });
      expect(store.shifts[0]).toMatchObject({
        status: 'IN_PROGRESS',
        attendanceSource: 'MATTERMOST',
      });
    });

    it('is not offered before 23:45', async () => {
      at('23:44');

      expect(await send('!shift checkin TC-TT-D')).toEqual({
        text: 'Bạn không có ca `TC-TT-D` hôm nay nên lệnh không được ghi nhận.',
      });
      expect(recorded).toEqual([]);
    });
  });

  describe('two templates share one code (Đêm and Đêm thêm)', () => {
    it("punches the member's own row, whichever template it came from", async () => {
      store.shifts = [
        buildNightShift({
          id: 'night-other',
          templateCode: 'TC-TT-D',
          shiftTemplateId: 'template-night',
          memberId: 'member-2',
        }),
        buildNightShift({
          id: 'night-extra-own',
          templateCode: 'TC-TT-D',
          shiftTemplateId: 'template-night-extra',
          endTime: '04:00',
          ...computeShiftInstants({
            date: NIGHT_SHIFT_DATE,
            startTime: '00:00',
            endTime: '04:00',
          }),
        }),
      ];
      at('00:03', NIGHT_SHIFT_DATE);

      expect(await send('!shift checkin TC-TT-D')).toEqual({
        text: 'Đã check-in ca TC-TT-D lúc 00:03.',
      });
      expect(
        store.shifts.map(({ id, checkInAt }) => [id, checkInAt !== null]),
      ).toEqual([
        ['night-other', false],
        ['night-extra-own', true],
      ]);
    });

    it('picks the row whose window is open when the member holds two of them', async () => {
      store.shifts = [
        buildAfternoon({
          id: 'first-piece',
          templateCode: 'TC-TT-T',
          startTime: '19:00',
          endTime: '21:00',
          ...computeShiftInstants({
            date: SHIFT_DATE,
            startTime: '19:00',
            endTime: '21:00',
          }),
        }),
        buildAfternoon({
          id: 'second-piece',
          templateCode: 'TC-TT-T',
          startTime: '22:00',
          endTime: '24:00',
          ...computeShiftInstants({
            date: SHIFT_DATE,
            startTime: '22:00',
            endTime: '24:00',
          }),
        }),
      ];
      at('21:50');

      expect(await send('!shift checkin TC-TT-T')).toEqual({
        text: 'Đã check-in ca TC-TT-T lúc 21:50.',
      });
      expect(
        store.shifts.map(({ id, checkInAt }) => [id, checkInAt !== null]),
      ).toEqual([
        ['first-piece', false],
        ['second-piece', true],
      ]);
    });
  });
});

describe('!shift checkout', () => {
  beforeEach(() => {
    store.shifts = [
      buildAfternoon({
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('14:11').toISOString(),
        checkInLateMinutes: 11,
        attendanceSource: 'MATTERMOST',
      }),
    ];
    at('19:00');
  });

  it('checks out without the Crisp confirmation, leaving it unticked', async () => {
    expect(await send('!shift checkout TC-TT-C')).toEqual({
      text: 'Đã check-out ca TC-TT-C lúc 19:00. Giờ tính công: 5.00h.',
    });
    expect(store.shifts[0]).toMatchObject({
      status: 'COMPLETED',
      workingMinutes: 300,
      crispNotesConfirmed: false,
    });
    expect(writesNamed('createShiftActivityLog')).toEqual([
      {
        data: expect.objectContaining({
          actorMemberId: 'member-1',
          action: 'CHECK_OUT',
          newValue: expect.objectContaining({ source: 'MATTERMOST' }),
        }),
      },
    ]);
  });

  it('pays up to an early check-out (edge 12)', async () => {
    at('18:40');

    expect(await send('!shift checkout TC-TT-C')).toEqual({
      text: 'Đã check-out ca TC-TT-C lúc 18:40. Giờ tính công: 4.67h.',
    });
  });

  it('finishes a shift that ran past midnight with the previous day row', async () => {
    store.shifts = [
      buildAfternoon({
        templateCode: 'TC-TT-T',
        startTime: '19:00',
        endTime: '24:00',
        ...computeShiftInstants({
          date: SHIFT_DATE,
          startTime: '19:00',
          endTime: '24:00',
        }),
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('19:00').toISOString(),
      }),
    ];
    at('00:03', NIGHT_SHIFT_DATE);

    expect(await send('!shift checkout TC-TT-T')).toEqual({
      text: 'Đã check-out ca TC-TT-T lúc 00:03. Giờ tính công: 5.00h.',
    });
  });

  it('still refuses a check-out without a check-in', async () => {
    store.shifts = [buildAfternoon()];

    expect(await send('!shift checkout TC-TT-C')).toEqual({
      text: 'Chưa check-in.',
    });
    expect(recorded).toEqual([]);
  });

  it('refuses a second check-out', async () => {
    await send('!shift checkout TC-TT-C');
    at('19:01');
    recorded.length = 0;

    expect(await send('!shift checkout TC-TT-C')).toEqual({
      text: 'Bạn đã check-out ca này rồi.',
    });
    expect(recorded).toEqual([]);
  });
});

describe('a failure of the data layer', () => {
  it('answers a generic Vietnamese message and logs the cause', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.mocked(fakeClient.query).mockRejectedValueOnce(new Error('db down'));

    expect(await send('!shift checkin TC-TT-C')).toEqual({
      text: 'Có lỗi khi xử lý lệnh. Hãy thử lại sau hoặc chấm công trên CRM.',
    });
    expect(logged).toHaveBeenCalledWith('Mattermost command failed: db down');
  });
});
