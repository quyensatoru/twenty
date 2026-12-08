import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type RegistrationShiftRow } from '../../types/registration-shift-row';
import { type ShiftTemplateRow } from '../../types/shift-template-row';
import { type ShiftWeekSubmissionRow } from '../../types/shift-week-submission-row';
import {
  ALL_TEMPLATES,
  buildFixedWeek,
  buildRow,
  CHIEU,
  DEM_THEM,
  OT,
  SATURDAY,
  SUNDAY,
  toDesired,
  WEEK_START,
  WEEKEND_CHIEU,
  WEEKEND_TOI_MUON,
} from '../../utils/__tests__/registration-fixtures';
import { type RegistrationTemplate } from '../../utils/registration-rows.util';
import registrationGet from '../registration-get';
import registrationSave from '../registration-save';
import { ensureWeekShifts } from '../utils/ensure-week-shifts.util';
import { forbidden } from '../utils/http-response.util';
import { notify } from '../utils/notify.util';
import { readShiftAccess } from '../utils/read-shift-access.util';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

type Store = {
  shifts: RegistrationShiftRow[];
  submissions: ShiftWeekSubmissionRow[];
  names: Record<string, string>;
  settingRow?: Record<string, unknown>;
};

let store: Store;
let mutations: Record<string, { __args: Record<string, unknown> }>[];

const toTemplateRow = (template: RegistrationTemplate): ShiftTemplateRow => ({
  ...template,
  earlyCheckInMinutes: null,
  lateCheckOutMinutes: null,
  salaryPerHour: null,
  color: '#3b82f6',
  isActive: true,
  isRequired: true,
  fixedMemberIds: [],
});

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    if ('shiftTemplates' in request) {
      return {
        shiftTemplates: {
          edges: ALL_TEMPLATES.map((template) => ({
            node: toTemplateRow(template),
          })),
        },
      };
    }

    if ('shifts' in request) {
      const { and } = (
        request.shifts as { __args: { filter: { and: object[] } } }
      ).__args.filter;
      const clauses = and as { date?: { gte?: string; lte?: string } }[];
      const gte = clauses.find((clause) => clause.date?.gte)?.date?.gte ?? '';
      const lte = clauses.find((clause) => clause.date?.lte)?.date?.lte ?? '9';

      return {
        shifts: {
          edges: store.shifts
            .filter((shift) => shift.date >= gte && shift.date <= lte)
            .map((node) => ({ node })),
        },
      };
    }

    if ('shiftSettings' in request && store.settingRow !== undefined) {
      return { shiftSettings: { edges: [{ node: store.settingRow }] } };
    }

    if ('shiftWeekSubmissions' in request) {
      return {
        shiftWeekSubmissions: {
          edges: store.submissions.map((node) => ({ node })),
        },
      };
    }

    if ('workspaceMembers' in request) {
      const { id } = (
        request.workspaceMembers as {
          __args: { filter: { id: { in: string[] } } };
        }
      ).__args.filter;

      return {
        workspaceMembers: {
          edges: id.in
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

    // specialDays, shiftSettings: nothing stored, the defaults stand in.
    return Object.fromEntries(
      Object.keys(request).map((name) => [name, { edges: [] }]),
    );
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    mutations.push(request as (typeof mutations)[number]);

    const [name, { __args }] = Object.entries(request)[0] as [
      string,
      { __args: { id?: string; data: Record<string, unknown> } },
    ];

    if (name === 'createShift') {
      const created = {
        ...__args.data,
        id: `created-${store.shifts.length}`,
      } as RegistrationShiftRow;

      store.shifts.push(created);

      return { createShift: created };
    }

    if (name === 'updateShift') {
      const row = store.shifts.find((shift) => shift.id === __args.id);

      Object.assign(row ?? {}, __args.data);

      return { updateShift: row };
    }

    if (name === 'createShiftWeekSubmission') {
      const created = { ...__args.data, id: 'submission-new' };

      store.submissions.push(created as ShiftWeekSubmissionRow);

      return { createShiftWeekSubmission: created };
    }

    if (name === 'updateShiftWeekSubmission') {
      const row = store.submissions.find((entry) => entry.id === __args.id);

      Object.assign(row ?? {}, __args.data);

      return { updateShiftWeekSubmission: row };
    }

    return { [name]: { id: 'log-1' } };
  }),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));
vi.mock('../utils/ensure-week-shifts.util', () => ({
  ensureWeekShifts: vi.fn(async () => []),
}));
vi.mock('../utils/notify.util', () => ({ notify: vi.fn(async () => []) }));
vi.mock('../utils/fetch-shift-member.util', () => ({
  fetchShiftMember: vi.fn(async (_client: unknown, memberId: string) =>
    memberId === 'ghost' ? null : { id: `row-${memberId}`, memberId },
  ),
}));

const CS_ACCESS = { workspaceMemberId: 'member-1', role: 'CS', member: null };
const MANAGER_ACCESS = {
  workspaceMemberId: 'manager-1',
  role: 'MANAGER',
  member: null,
};

// Wednesday 25/11 10:00 ICT: next week's registration is open.
const OPEN_NOW = new Date('2026-11-25T03:00:00Z');
// Sunday 29/11 20:00 ICT: still before the deadline, 4h before the Monday night.
const SUNDAY_EVENING = new Date('2026-11-29T13:00:00Z');
// 00:00:30 Monday 30/11 ICT: the deadline has passed.
const AFTER_DEADLINE = new Date('2026-11-29T17:00:30Z');

// Friday 04/12 13:40 ICT: 30h20m before the Saturday 05/12 20:00 shift.
const FRIDAY_AFTERNOON = new Date('2026-12-04T06:40:00Z');
// Friday 04/12 14:00 ICT: exactly 30h before the Saturday 05/12 20:00 shift.
const THIRTY_HOURS_BEFORE = new Date('2026-12-04T07:00:00Z');
// Wednesday 02/12 20:00 ICT: exactly 72h before the Saturday 05/12 20:00 shift.
const SEVENTY_TWO_HOURS_BEFORE = new Date('2026-12-02T13:00:00Z');

// The extra night of Monday 30/11 starts 00:00 ICT, just after the deadline.
const MONDAY_NIGHT_DATE = '2026-11-30';

const get = async (query: Record<string, string> = {}) =>
  (await registrationGet.config.handler(
    { queryStringParameters: { weekStart: WEEK_START, ...query } } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const save = async (body: Record<string, unknown>) =>
  (await registrationSave.config.handler(
    { body: { weekStart: WEEK_START, ...body } } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  mutations
    .filter((mutation) => name in mutation)
    .map((mutation) => mutation[name].__args);

const givenAccess = (access: typeof CS_ACCESS) => {
  vi.mocked(readShiftAccess).mockResolvedValue(access as never);
};

const validWeek = () => {
  const fixedRows = buildFixedWeek();
  const weekendRow = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });

  return { fixedRows, weekendRow, rows: [...fixedRows, weekendRow] };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(OPEN_NOW);
  store = { shifts: [], submissions: [], names: { 'member-1': 'An' } };
  mutations = [];
  givenAccess(CS_ACCESS);
  vi.mocked(notify).mockClear();
  vi.mocked(ensureWeekShifts).mockClear();
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(fakeClient.mutation).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('registration-get', () => {
  it('answers a role denial as is, touching no data', async () => {
    const denial = forbidden('You do not have access to CS Shift.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await get()).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(
      { workspaceMemberId: 'member-1' },
      'READ',
    );
    expect(fakeClient.query).not.toHaveBeenCalled();
  });

  it('generates the fixed rows of the week before reading it', async () => {
    await get();

    expect(ensureWeekShifts).toHaveBeenCalledWith(
      expect.anything(),
      WEEK_START,
      OPEN_NOW,
    );
  });

  it('defaults to next week, returns fixed rows locked and the totals', async () => {
    const { rows } = validWeek();

    store.shifts = rows;

    const result = await registrationGet.config.handler(
      { queryStringParameters: {} } as never,
      { workspaceMemberId: 'member-1' } as never,
    );

    expect(result).toMatchObject({
      success: true,
      weekStart: WEEK_START,
      memberId: 'member-1',
      memberName: 'An',
      isEditable: true,
      editableUntil: '2026-11-29T16:59:00.000Z',
      submittedAt: null,
      summary: { totalMinutes: 29 * 60, missingMinutes: 0 },
      limits: { minWeeklyHours: 29, lateCancelHours: 48 },
    });
    const { myRows } = result as {
      myRows: { source: string; isLocked: boolean }[];
    };

    expect(myRows).toHaveLength(6);
    expect(
      myRows
        .filter((row) => row.source === 'FIXED')
        .every((row) => row.isLocked),
    ).toBe(true);
    expect(myRows.find((row) => row.source === 'SELF')?.isLocked).toBe(false);
  });

  it('tells which own rows the form echoes and which it only counts', async () => {
    const { fixedRows, weekendRow } = validWeek();
    const takeoverPiece = buildRow({
      template: CHIEU,
      date: SATURDAY,
      source: 'TAKEOVER',
    });
    const otRow = buildRow({ template: OT, date: SUNDAY, source: 'OT' });

    store.shifts = [...fixedRows, weekendRow, takeoverPiece, otRow];

    const { myRows } = (await get()) as {
      myRows: { id: string; kind: string }[];
    };
    const kindById = new Map(myRows.map((row) => [row.id, row.kind]));

    expect(fixedRows.map((row) => kindById.get(row.id))).toEqual(
      fixedRows.map(() => 'FIXED'),
    );
    expect(kindById.get(weekendRow.id)).toBe('EDITABLE');
    expect(kindById.get(takeoverPiece.id)).toBe('CARRIED');
    expect(kindById.get(otRow.id)).toBe('CARRIED');
  });

  it('returns the instants and origin of the slots other members hold', async () => {
    store.names['member-2'] = 'Bình';
    const held = buildRow({
      template: WEEKEND_CHIEU,
      date: SUNDAY,
      memberId: 'member-2',
    });

    store.shifts = [held];

    const { teamRows } = (await get()) as { teamRows: unknown[] };

    expect(teamRows).toEqual([
      expect.objectContaining({
        id: held.id,
        startsAt: held.startsAt,
        endsAt: held.endsAt,
        originShiftId: null,
        memberName: 'Bình',
      }),
    ]);
  });

  it('returns the data of the status line, not the Vietnamese text', async () => {
    store.submissions = [
      {
        id: 'submission-1',
        weekStart: WEEK_START,
        memberId: 'member-1',
        firstSubmittedAt: '2026-11-24T02:00:00.000Z',
        lastSubmittedAt: '2026-11-25T01:00:00.000Z',
      },
    ];

    expect(await get()).toMatchObject({
      submittedAt: '2026-11-25T01:00:00.000Z',
      firstSubmittedAt: '2026-11-24T02:00:00.000Z',
      editableUntil: '2026-11-29T16:59:00.000Z',
    });
  });

  it('is read-only for a CS after the deadline but not for a manager', async () => {
    vi.setSystemTime(AFTER_DEADLINE);

    expect(await get()).toMatchObject({ isEditable: false });

    givenAccess(MANAGER_ACCESS);

    expect(await get({ memberId: 'member-1' })).toMatchObject({
      isEditable: true,
    });
  });

  it('after the deadline serves the week read-only, with the rows a CS can still cancel', async () => {
    const { fixedRows, weekendRow } = validWeek();
    const startedNight = buildRow({
      template: DEM_THEM,
      date: MONDAY_NIGHT_DATE,
      endTime: '03:00',
    });

    store.shifts = [...fixedRows, weekendRow, startedNight];
    vi.setSystemTime(THIRTY_HOURS_BEFORE);

    const result = await get();
    const { myRows } = result as {
      myRows: { id: string; isLocked: boolean; canCancel: boolean }[];
    };
    const canCancelById = new Map(myRows.map((row) => [row.id, row.canCancel]));

    expect(result).toMatchObject({ success: true, isEditable: false });
    expect(canCancelById.get(weekendRow.id)).toBe(true);
    expect(canCancelById.get(startedNight.id)).toBe(false);
    expect(fixedRows.map((row) => canCancelById.get(row.id))).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('lists only the templates the member may register and hides their slots (AC-6)', async () => {
    store.names['member-2'] = 'Bình';
    store.shifts = [
      buildRow({
        template: DEM_THEM,
        date: '2026-12-01',
        memberId: 'member-1',
        endTime: '03:00',
      }),
      buildRow({ template: WEEKEND_CHIEU, date: SUNDAY, memberId: 'member-2' }),
    ];

    const asAllowed = (await get()) as {
      templates: { id: string }[];
      teamRows: { memberName: string }[];
    };

    givenAccess({ ...CS_ACCESS, workspaceMemberId: 'member-2' });
    store.shifts = [
      buildRow({
        template: DEM_THEM,
        date: '2026-12-01',
        memberId: 'member-1',
        endTime: '03:00',
      }),
      buildRow({ template: WEEKEND_CHIEU, date: SUNDAY, memberId: 'member-1' }),
    ];

    const asOutsider = (await registrationGet.config.handler(
      { queryStringParameters: { weekStart: WEEK_START } } as never,
      { workspaceMemberId: 'member-2' } as never,
    )) as {
      templates: { id: string }[];
      teamRows: { shiftTemplateId: string }[];
    };

    expect(asAllowed.templates.map((template) => template.id)).toContain(
      DEM_THEM.id,
    );
    expect(asAllowed.teamRows).toEqual([
      expect.objectContaining({ memberName: 'Bình' }),
    ]);
    expect(asOutsider.templates.map((template) => template.id)).not.toContain(
      DEM_THEM.id,
    );
    expect(asOutsider.templates.map((template) => template.id)).toContain(
      WEEKEND_CHIEU.id,
    );
    expect(asOutsider.teamRows.map((row) => row.shiftTemplateId)).not.toContain(
      DEM_THEM.id,
    );
  });

  it('never returns who is allowed, who is fixed, pay or attendance', async () => {
    store.shifts = [
      buildRow({ template: WEEKEND_CHIEU, date: SUNDAY, memberId: 'member-2' }),
    ];

    const serialized = JSON.stringify(await get());

    expect(serialized).not.toMatch(
      /allowedMemberIds|fixedMemberIds|salaryPerHour|checkInAt|rateMultiplier/,
    );
  });

  it('keeps a CS to their own registration and lets a manager read anyone', async () => {
    expect(await get({ memberId: 'member-2' })).toMatchObject({
      __twentyHttpResponse: true,
      status: 403,
    });

    givenAccess(MANAGER_ACCESS);
    store.names['member-2'] = 'Bình';

    expect(await get({ memberId: 'member-2' })).toMatchObject({
      success: true,
      memberId: 'member-2',
      memberName: 'Bình',
    });
  });

  it('refuses a week that is not a Monday and a person with no CS Shift row', async () => {
    expect(await get({ weekStart: '2026-12-01' })).toEqual({
      success: false,
      error: 'weekStart must be a Monday (YYYY-MM-DD).',
    });

    givenAccess(MANAGER_ACCESS);

    expect(await get({ memberId: 'ghost' })).toEqual({
      success: false,
      error: 'This person is not a CS Shift member.',
    });
  });
});

describe('registration-save', () => {
  it('answers a role denial as is, touching no data', async () => {
    const denial = forbidden('You do not have access to CS Shift.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await save({ slots: [] })).toBe(denial);
    expect(fakeClient.query).not.toHaveBeenCalled();
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('answers 403 and writes nothing when a CS changes a fixed row (AC-7)', async () => {
    const { rows } = validWeek();

    store.shifts = rows;

    const result = await save({
      slots: toDesired(rows).filter((slot) => slot.date !== '2026-12-01'),
    });

    expect(result).toEqual({
      __twentyHttpResponse: true,
      status: 403,
      body: {
        success: false,
        error: 'Fixed shifts cannot be changed. Send a leave request instead.',
      },
    });
    expect(mutations).toEqual([]);
  });

  it('blocks a 28h week with structured errors and writes nothing (AC-9)', async () => {
    const fixedRows = buildFixedWeek().slice(0, 4);

    store.shifts = fixedRows;

    const result = await save({
      slots: [
        ...toDesired(fixedRows),
        { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        { templateId: WEEKEND_CHIEU.id, date: SUNDAY },
      ],
    });

    expect(result).toMatchObject({
      success: false,
      error: 'The registration does not meet the rules.',
      missingMinutes: 60,
      errors: [
        {
          message: 'Missing {missingHours}h of the {minimumHours}h minimum.',
          values: { missingHours: 1, minimumHours: 29 },
        },
        {
          message: 'Need at least {minimum} weekday shifts, you have {actual}.',
          values: { minimum: 5, actual: 4 },
        },
      ],
    });
    expect(mutations).toEqual([]);
  });

  it('creates the picked slots, marks the week submitted and logs it', async () => {
    const fixedRows = buildFixedWeek();

    store.shifts = fixedRows;

    const result = await save({
      slots: [
        ...toDesired(fixedRows),
        { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
      ],
    });

    expect(result).toMatchObject({
      success: true,
      weekStart: WEEK_START,
      memberId: 'member-1',
      createdCount: 1,
      cancelledCount: 0,
      shortenedCount: 0,
      extendedCount: 0,
      totalMinutes: 29 * 60,
      submittedAt: OPEN_NOW.toISOString(),
      firstSubmittedAt: OPEN_NOW.toISOString(),
      notificationFailureCount: 0,
    });
    expect(writesNamed('createShift')).toEqual([
      {
        data: expect.objectContaining({
          memberId: 'member-1',
          shiftTemplateId: WEEKEND_TOI_MUON.id,
          date: SATURDAY,
          startsAt: '2026-12-05T13:00:00.000Z',
          source: 'SELF',
          status: 'UPCOMING',
          savedAt: OPEN_NOW.toISOString(),
        }),
      },
    ]);
    expect(writesNamed('createShiftWeekSubmission')).toEqual([
      {
        data: {
          name: `An · week ${WEEK_START}`,
          weekStart: WEEK_START,
          memberId: 'member-1',
          firstSubmittedAt: OPEN_NOW.toISOString(),
          lastSubmittedAt: OPEN_NOW.toISOString(),
        },
      },
    ]);
    expect(
      writesNamed('createShiftActivityLog').map(
        ({ data }) => (data as { action: string }).action,
      ),
    ).toEqual(['REGISTRATION_SAVE', 'SHIFT_REGISTER']);
    expect(notify).not.toHaveBeenCalled();
  });

  it('generates the fixed rows first, so a first save of a week finds them', async () => {
    await save({ slots: [] });

    expect(ensureWeekShifts).toHaveBeenCalledWith(
      expect.anything(),
      WEEK_START,
      OPEN_NOW,
    );
  });

  it('keeps the first submission time on a resubmit and only moves the last', async () => {
    const { rows } = validWeek();

    store.shifts = rows;
    store.submissions = [
      {
        id: 'submission-1',
        weekStart: WEEK_START,
        memberId: 'member-1',
        firstSubmittedAt: '2026-11-24T02:00:00.000Z',
        lastSubmittedAt: '2026-11-24T02:00:00.000Z',
      },
    ];

    const result = await save({ slots: toDesired(rows) });

    expect(result).toMatchObject({
      success: true,
      firstSubmittedAt: '2026-11-24T02:00:00.000Z',
      submittedAt: OPEN_NOW.toISOString(),
    });
    expect(writesNamed('createShiftWeekSubmission')).toEqual([]);
    expect(writesNamed('updateShiftWeekSubmission')).toEqual([
      {
        id: 'submission-1',
        data: {
          name: `An · week ${WEEK_START}`,
          lastSubmittedAt: OPEN_NOW.toISOString(),
        },
      },
    ]);
  });

  it('refuses a slot another member holds and writes nothing', async () => {
    const fixedRows = buildFixedWeek();

    store.shifts = [
      ...fixedRows,
      buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        memberId: 'member-2',
      }),
    ];

    const result = await save({
      slots: [
        ...toDesired(fixedRows),
        { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
      ],
    });

    expect(result).toMatchObject({
      success: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          message: '{template} on {date} is already taken.',
        }),
      ]),
    });
    expect(mutations).toEqual([]);
  });

  it('refuses a CS save after the deadline', async () => {
    const { rows } = validWeek();

    store.shifts = rows;
    vi.setSystemTime(AFTER_DEADLINE);

    const result = await save({ slots: toDesired(rows) });

    expect(result).toMatchObject({
      success: false,
      errors: [{ message: 'Registration for this week is closed.' }],
    });
    expect(mutations).toEqual([]);
  });

  describe('cancelling a saved row after the deadline', () => {
    const buildRegisteredWeek = () => {
      const { fixedRows, weekendRow } = validWeek();

      store.shifts = [...fixedRows, weekendRow];
      store.submissions = [
        {
          id: 'submission-1',
          weekStart: WEEK_START,
          memberId: 'member-1',
          firstSubmittedAt: '2026-11-24T02:00:00.000Z',
          lastSubmittedAt: '2026-11-25T01:00:00.000Z',
        },
      ];

      return { fixedRows, weekendRow };
    };

    it('AC-10 with corrected timing: a cancel 30h20m before the start is late, tells the managers and offers Nhận thay', async () => {
      const { fixedRows, weekendRow } = buildRegisteredWeek();

      vi.setSystemTime(FRIDAY_AFTERNOON);

      const result = await save({ slots: toDesired(fixedRows) });

      expect(result).toMatchObject({
        success: true,
        cancelledCount: 1,
        createdCount: 0,
        totalMinutes: 25 * 60,
        notificationFailureCount: 0,
      });
      expect(writesNamed('updateShift')).toEqual([
        {
          id: weekendRow.id,
          data: {
            status: 'CANCELLED',
            cancelledAt: FRIDAY_AFTERNOON.toISOString(),
            cancelledById: 'member-1',
            isLateCancel: true,
          },
        },
      ]);
      expect(notify).toHaveBeenCalledTimes(2);
      expect(vi.mocked(notify).mock.calls[0][1]).toMatchObject({
        kind: 'SHIFT_CANCELLED',
        recipients: 'MANAGERS',
        includeCtvGroup: false,
        dedupeKey: `cancel:${weekendRow.id}`,
        link: `#tab=schedule&shift=${weekendRow.id}`,
      });
      expect(vi.mocked(notify).mock.calls[1][1]).toMatchObject({
        recipients: [],
        includeCtvGroup: true,
        dedupeKey: `cancel:${weekendRow.id}`,
        link: `#tab=requests&shift=${weekendRow.id}`,
        body: expect.stringContaining('Nhận thay'),
      });
    });

    it('AC-28: a CS removes a weekend row exactly 30h before it starts', async () => {
      const { fixedRows, weekendRow } = buildRegisteredWeek();

      vi.setSystemTime(THIRTY_HOURS_BEFORE);

      const result = await save({ slots: toDesired(fixedRows) });

      expect(result).toMatchObject({ success: true, cancelledCount: 1 });
      expect(writesNamed('updateShift')[0]).toMatchObject({
        id: weekendRow.id,
        data: { status: 'CANCELLED', isLateCancel: true },
      });
      expect(notify).toHaveBeenCalledTimes(2);
    });

    it('AC-11: a CS removes a row 72h before it starts, so only the managers hear of it', async () => {
      const { fixedRows, weekendRow } = buildRegisteredWeek();

      vi.setSystemTime(SEVENTY_TWO_HOURS_BEFORE);

      const result = await save({ slots: toDesired(fixedRows) });

      expect(result).toMatchObject({ success: true, cancelledCount: 1 });
      expect(writesNamed('updateShift')[0]).toMatchObject({
        id: weekendRow.id,
        data: { status: 'CANCELLED', isLateCancel: false },
      });
      expect(notify).toHaveBeenCalledTimes(1);
      expect(vi.mocked(notify).mock.calls[0][1]).toMatchObject({
        recipients: 'MANAGERS',
        includeCtvGroup: false,
      });
    });

    it('allows a removal that drops the week to 20h', async () => {
      const fourFixedRows = buildFixedWeek().slice(0, 4);
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });

      store.shifts = [...fourFixedRows, weekendRow];
      vi.setSystemTime(THIRTY_HOURS_BEFORE);

      const result = await save({ slots: toDesired(fourFixedRows) });

      expect(result).toMatchObject({
        success: true,
        cancelledCount: 1,
        totalMinutes: 20 * 60,
      });
    });

    it('leaves the week submission as it was and logs the save as after the deadline', async () => {
      const { fixedRows } = buildRegisteredWeek();

      vi.setSystemTime(THIRTY_HOURS_BEFORE);

      const result = await save({ slots: toDesired(fixedRows) });

      expect(result).toMatchObject({
        success: true,
        submittedAt: '2026-11-25T01:00:00.000Z',
        firstSubmittedAt: '2026-11-24T02:00:00.000Z',
      });
      expect(writesNamed('createShiftWeekSubmission')).toEqual([]);
      expect(writesNamed('updateShiftWeekSubmission')).toEqual([]);
      expect(
        writesNamed('createShiftActivityLog').map(
          ({ data }) => (data as { action: string }).action,
        ),
      ).toEqual(['REGISTRATION_SAVE_AFTER_DEADLINE', 'SHIFT_CANCEL']);
    });

    it('logs the save even when the week was never submitted', async () => {
      const { fixedRows, weekendRow } = validWeek();

      store.shifts = [...fixedRows, weekendRow];
      vi.setSystemTime(THIRTY_HOURS_BEFORE);

      const result = await save({ slots: toDesired(fixedRows) });

      expect(result).toMatchObject({
        success: true,
        submittedAt: null,
        firstSubmittedAt: null,
      });
      expect(writesNamed('createShiftWeekSubmission')).toEqual([]);
      expect(writesNamed('createShiftActivityLog')[0]).toMatchObject({
        data: { entityId: `${WEEK_START}:member-1` },
      });
    });

    it('still refuses a CS who adds a slot after the deadline, writing nothing', async () => {
      const { fixedRows, weekendRow } = buildRegisteredWeek();

      vi.setSystemTime(THIRTY_HOURS_BEFORE);

      const result = await save({
        slots: [
          ...toDesired([...fixedRows, weekendRow]),
          { templateId: WEEKEND_CHIEU.id, date: SUNDAY },
        ],
      });

      expect(result).toMatchObject({
        success: false,
        errors: [{ message: 'Registration for this week is closed.' }],
      });
      expect(mutations).toEqual([]);
      expect(notify).not.toHaveBeenCalled();
    });

    it('still answers 403 when a CS drops a fixed row after the deadline', async () => {
      const { fixedRows, weekendRow } = buildRegisteredWeek();

      vi.setSystemTime(THIRTY_HOURS_BEFORE);

      const result = await save({
        slots: toDesired([...fixedRows.slice(1), weekendRow]),
      });

      expect(result).toMatchObject({ status: 403 });
      expect(mutations).toEqual([]);
    });

    it('refuses to cancel a row that has already started', async () => {
      const { fixedRows, weekendRow } = buildRegisteredWeek();

      vi.setSystemTime(new Date('2026-12-05T14:00:00Z'));

      const result = await save({ slots: toDesired(fixedRows) });

      expect(result).toMatchObject({
        success: false,
        errors: [
          {
            message:
              '{template} on {date} has already started and cannot be changed.',
            values: { template: weekendRow.templateName, date: '05/12' },
          },
        ],
      });
      expect(mutations).toEqual([]);
    });
  });

  it('refuses a week that is not open yet, and another member for a CS', async () => {
    expect(await save({ weekStart: '2026-12-14', slots: [] })).toEqual({
      success: false,
      error: 'Registration for this week is not open yet.',
    });
    expect(await save({ memberId: 'member-2', slots: [] })).toMatchObject({
      status: 403,
    });
    expect(await save({ slots: 'all of them' })).toEqual({
      success: false,
      error: 'slots must be a list.',
    });
    expect(mutations).toEqual([]);
  });

  describe('dropping a saved shift', () => {
    const buildSavedWeek = () => {
      const { fixedRows, weekendRow } = validWeek();
      const sundayRow = buildRow({ template: WEEKEND_CHIEU, date: SUNDAY });

      return { fixedRows, weekendRow, sundayRow };
    };

    it('cancels the row, tells the managers, and is not late with notice', async () => {
      const { fixedRows, weekendRow, sundayRow } = buildSavedWeek();

      store.shifts = [...fixedRows, weekendRow, sundayRow];

      const result = await save({
        slots: toDesired([...fixedRows, weekendRow]),
      });

      expect(result).toMatchObject({
        success: true,
        cancelledCount: 1,
        createdCount: 0,
      });
      expect(writesNamed('updateShift')).toEqual([
        {
          id: sundayRow.id,
          data: {
            status: 'CANCELLED',
            cancelledAt: OPEN_NOW.toISOString(),
            cancelledById: 'member-1',
            isLateCancel: false,
          },
        },
      ]);
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          kind: 'SHIFT_CANCELLED',
          recipients: 'MANAGERS',
          includeCtvGroup: false,
          dedupeKey: `cancel:${sundayRow.id}`,
          actorMemberId: 'member-1',
          link: `#tab=schedule&shift=${sundayRow.id}`,
        }),
      );
    });

    it('also asks the CTV group to take over when the cancel is late (AC-28)', async () => {
      const { fixedRows, weekendRow } = buildSavedWeek();
      const night = buildRow({
        template: DEM_THEM,
        date: MONDAY_NIGHT_DATE,
        endTime: '03:00',
      });

      store.shifts = [...fixedRows, weekendRow, night];
      vi.setSystemTime(SUNDAY_EVENING);

      const result = await save({
        slots: toDesired([...fixedRows, weekendRow]),
      });

      expect(result).toMatchObject({ success: true, cancelledCount: 1 });
      expect(writesNamed('updateShift')[0]).toMatchObject({
        data: { status: 'CANCELLED', isLateCancel: true },
      });
      expect(notify).toHaveBeenCalledTimes(2);
      expect(vi.mocked(notify).mock.calls[0][1]).toMatchObject({
        recipients: 'MANAGERS',
        includeCtvGroup: false,
        dedupeKey: `cancel:${night.id}`,
        title: 'Huỷ sát giờ: An bỏ ca Đêm (thêm) 30/11',
      });
      expect(vi.mocked(notify).mock.calls[1][1]).toMatchObject({
        recipients: [],
        includeCtvGroup: true,
        dedupeKey: `cancel:${night.id}`,
        link: `#tab=requests&shift=${night.id}`,
        body: expect.stringContaining('Nhận thay'),
      });
    });

    it('shortens a saved extra night in place and reports the lost hours', async () => {
      const { fixedRows, weekendRow } = buildSavedWeek();
      const night = buildRow({
        template: DEM_THEM,
        date: MONDAY_NIGHT_DATE,
        endTime: '04:00',
      });

      store.shifts = [...fixedRows, weekendRow, night];
      vi.setSystemTime(SUNDAY_EVENING);

      const result = await save({
        slots: [
          ...toDesired([...fixedRows, weekendRow]),
          { templateId: DEM_THEM.id, date: night.date, hours: 2 },
        ],
      });

      expect(result).toMatchObject({ success: true, shortenedCount: 1 });
      expect(writesNamed('updateShift')).toEqual([
        {
          id: night.id,
          data: {
            endTime: '02:00',
            endsAt: '2026-11-29T19:00:00.000Z',
            previousStartTime: '00:00',
            previousEndTime: '04:00',
            cancelledAt: SUNDAY_EVENING.toISOString(),
            cancelledById: 'member-1',
            isLateCancel: true,
          },
        },
      ]);
      expect(notify).toHaveBeenCalledTimes(2);
      expect(vi.mocked(notify).mock.calls[0][1]).toMatchObject({
        title: expect.stringContaining('giảm giờ'),
        dedupeKey: expect.stringMatching(/^shrink:/),
      });
    });

    it('extends a saved extra night without telling anyone', async () => {
      const { fixedRows, weekendRow } = buildSavedWeek();
      const night = buildRow({
        template: DEM_THEM,
        date: MONDAY_NIGHT_DATE,
        endTime: '02:00',
      });

      store.shifts = [...fixedRows, weekendRow, night];

      const result = await save({
        slots: [
          ...toDesired([...fixedRows, weekendRow]),
          { templateId: DEM_THEM.id, date: night.date, hours: 4 },
        ],
      });

      expect(result).toMatchObject({ success: true, extendedCount: 1 });
      expect(writesNamed('updateShift')).toEqual([
        {
          id: night.id,
          data: { endTime: '04:00', endsAt: '2026-11-29T21:00:00.000Z' },
        },
      ]);
      expect(notify).not.toHaveBeenCalled();
    });

    it('keeps the save when a notice cannot be sent', async () => {
      const { fixedRows, weekendRow, sundayRow } = buildSavedWeek();

      store.shifts = [...fixedRows, weekendRow, sundayRow];
      vi.mocked(notify).mockRejectedValueOnce(new Error('Mattermost is down'));

      const result = await save({
        slots: toDesired([...fixedRows, weekendRow]),
      });

      expect(result).toMatchObject({
        success: true,
        cancelledCount: 1,
        notificationFailureCount: 1,
      });
    });

    it('has sent the cancel notice when a later write of the save fails', async () => {
      const { fixedRows, weekendRow, sundayRow } = buildSavedWeek();
      const writeRow = vi.mocked(fakeClient.mutation).getMockImplementation();

      store.shifts = [...fixedRows, weekendRow, sundayRow];
      vi.mocked(fakeClient.mutation)
        .mockImplementationOnce(writeRow!)
        .mockImplementationOnce(async () => {
          throw new Error('The submission write timed out');
        });

      const result = await save({
        slots: toDesired([...fixedRows, weekendRow]),
      });

      expect(result).toMatchObject({ success: false });
      expect(sundayRow.status).toBe('CANCELLED');
      expect(vi.mocked(notify).mock.calls[0][1]).toMatchObject({
        recipients: 'MANAGERS',
        dedupeKey: `cancel:${sundayRow.id}`,
      });
    });

    it('tells no manager when "notify managers on cancel" is off', async () => {
      const { fixedRows, weekendRow, sundayRow } = buildSavedWeek();

      store.shifts = [...fixedRows, weekendRow, sundayRow];
      store.settingRow = { notifyManagerOnCancel: false };

      await save({ slots: toDesired([...fixedRows, weekendRow]) });

      expect(
        vi
          .mocked(notify)
          .mock.calls.filter(([, notice]) => notice.recipients === 'MANAGERS'),
      ).toEqual([]);
    });
  });

  describe('resizing the same extra night more than once', () => {
    // The Monday 30/11 night runs 00:00-04:00 ICT, starting 2026-11-29T17:00Z.
    const SATURDAY_NOON = new Date('2026-11-28T05:00:00Z');
    const SUNDAY_MORNING = new Date('2026-11-29T03:00:00Z');

    const givenSavedNight = () => {
      const { fixedRows, weekendRow } = validWeek();
      const night = buildRow({
        template: DEM_THEM,
        date: MONDAY_NIGHT_DATE,
        endTime: '04:00',
      });

      store.shifts = [...fixedRows, weekendRow, night];

      const keptSlots = toDesired([...fixedRows, weekendRow]);
      const nightSlots = (hours: number) => [
        ...keptSlots,
        { templateId: DEM_THEM.id, date: night.date, hours },
      ];
      const savedNight = () =>
        store.shifts.find((shift) => shift.id === night.id) as typeof night;

      return { keptSlots, nightSlots, savedNight };
    };

    it('keeps the window saved before the first shrink when it is shrunk again', async () => {
      const { nightSlots, savedNight } = givenSavedNight();

      vi.setSystemTime(SATURDAY_NOON);
      await save({ slots: nightSlots(3) });
      vi.setSystemTime(SUNDAY_MORNING);

      const result = await save({ slots: nightSlots(2) });

      expect(result).toMatchObject({ success: true, shortenedCount: 1 });
      expect(savedNight()).toMatchObject({
        startTime: '00:00',
        endTime: '02:00',
        previousStartTime: '00:00',
        previousEndTime: '04:00',
        isLateCancel: true,
        status: 'UPCOMING',
      });
    });

    it('lets the first late shrink decide the flag even after an early one', async () => {
      const { nightSlots, savedNight } = givenSavedNight();

      await save({ slots: nightSlots(3) });

      expect(savedNight()).toMatchObject({
        previousEndTime: '04:00',
        isLateCancel: false,
      });

      vi.setSystemTime(SUNDAY_MORNING);
      await save({ slots: nightSlots(2) });

      expect(savedNight()).toMatchObject({
        endTime: '02:00',
        previousEndTime: '04:00',
        isLateCancel: true,
      });
    });

    it('clears the record and the late flag when it is grown back to the saved window', async () => {
      const { nightSlots, savedNight } = givenSavedNight();

      vi.setSystemTime(SATURDAY_NOON);
      await save({ slots: nightSlots(2) });

      expect(savedNight()).toMatchObject({
        previousEndTime: '04:00',
        isLateCancel: true,
        cancelledAt: SATURDAY_NOON.toISOString(),
      });

      vi.setSystemTime(SUNDAY_MORNING);

      const result = await save({ slots: nightSlots(4) });

      expect(result).toMatchObject({ success: true, extendedCount: 1 });
      expect(savedNight()).toMatchObject({
        endTime: '04:00',
        previousStartTime: null,
        previousEndTime: null,
        isLateCancel: false,
        cancelledAt: null,
        cancelledById: null,
      });
    });

    it('keeps the record and the late flag when it is only partly grown back', async () => {
      const { nightSlots, savedNight } = givenSavedNight();

      vi.setSystemTime(SATURDAY_NOON);
      await save({ slots: nightSlots(2) });
      vi.setSystemTime(SUNDAY_MORNING);
      await save({ slots: nightSlots(3) });

      expect(savedNight()).toMatchObject({
        endTime: '03:00',
        previousStartTime: '00:00',
        previousEndTime: '04:00',
        isLateCancel: true,
        cancelledAt: SATURDAY_NOON.toISOString(),
      });
    });

    it('keeps the saved window when the shrunk night is then cancelled', async () => {
      const { keptSlots, nightSlots, savedNight } = givenSavedNight();

      vi.setSystemTime(SATURDAY_NOON);
      await save({ slots: nightSlots(3) });
      vi.mocked(notify).mockClear();
      vi.setSystemTime(SUNDAY_MORNING);

      const result = await save({ slots: keptSlots });

      expect(result).toMatchObject({ success: true, cancelledCount: 1 });
      expect(savedNight()).toMatchObject({
        status: 'CANCELLED',
        endTime: '03:00',
        previousStartTime: '00:00',
        previousEndTime: '04:00',
        isLateCancel: true,
        cancelledAt: SUNDAY_MORNING.toISOString(),
      });
      expect(vi.mocked(notify).mock.calls[0][1]).toMatchObject({
        body: expect.stringContaining('Số giờ trống: 3h'),
      });
    });
  });

  describe('a manager saving for someone else', () => {
    beforeEach(() => {
      givenAccess(MANAGER_ACCESS);
      store.names['member-2'] = 'Bình';
    });

    it('is allowed after the deadline, records MANAGER rows and logs who did it', async () => {
      const fixedRows = buildFixedWeek('member-2');

      store.shifts = fixedRows;
      vi.setSystemTime(AFTER_DEADLINE);

      const result = await save({
        memberId: 'member-2',
        slots: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(result).toMatchObject({
        success: true,
        memberId: 'member-2',
        createdCount: 1,
      });
      expect(writesNamed('createShift')[0]).toMatchObject({
        data: { memberId: 'member-2', source: 'MANAGER' },
      });
      expect(writesNamed('createShiftWeekSubmission')[0]).toMatchObject({
        data: { name: `Bình · week ${WEEK_START}`, memberId: 'member-2' },
      });
      expect(writesNamed('createShiftActivityLog')[0]).toMatchObject({
        data: {
          actorMemberId: 'manager-1',
          action: 'REGISTRATION_SAVE_FOR_MEMBER',
          entity: 'shiftWeekSubmission',
        },
      });
    });

    it('cancels without notifying anyone, and may drop a fixed row', async () => {
      const fixedRows = buildFixedWeek('member-2');
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        memberId: 'member-2',
      });
      const sundayRow = buildRow({
        template: WEEKEND_CHIEU,
        date: SUNDAY,
        memberId: 'member-2',
      });

      store.shifts = [...fixedRows, weekendRow, sundayRow];

      const result = await save({
        memberId: 'member-2',
        slots: toDesired([...fixedRows, weekendRow]),
      });

      expect(result).toMatchObject({ success: true, cancelledCount: 1 });
      expect(writesNamed('updateShift')[0]).toMatchObject({
        id: sundayRow.id,
        data: {
          status: 'CANCELLED',
          cancelledById: 'manager-1',
          isLateCancel: false,
        },
      });
      expect(notify).not.toHaveBeenCalled();
      expect(
        writesNamed('createShiftActivityLog').map(
          ({ data }) => (data as { action: string }).action,
        ),
      ).toEqual(['REGISTRATION_SAVE_FOR_MEMBER', 'SHIFT_CANCEL_BY_MANAGER']);
    });

    it('answers a person with no CS Shift row', async () => {
      expect(await save({ memberId: 'ghost', slots: [] })).toEqual({
        success: false,
        error: 'This person is not a CS Shift member.',
      });
    });
  });
});
