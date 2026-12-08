import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type SpecialDayRow } from '../../types/special-day-row';
import holidaysSave from '../holidays-save';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(async () => ({
    workspaceMemberId: 'admin-1',
    role: 'ADMIN',
    member: null,
  })),
}));

const buildHoliday = (
  overrides: Partial<SpecialDayRow> = {},
): SpecialDayRow => ({
  id: 'holiday-1',
  name: 'Quốc khánh',
  kind: 'SPECIFIC',
  month: null,
  day: null,
  date: '2026-09-02',
  multiplier: 2,
  isActive: true,
  ...overrides,
});

type StampedShift = {
  id: string;
  date: string;
  rateMultiplier: number | null;
};

let holidays: SpecialDayRow[];
let shifts: StampedShift[];
let lockedMonths: string[];
let mutations: Record<string, { __args: Record<string, unknown> }>[];

const readFilterValue = (
  filter: { and: Record<string, Record<string, string>>[] },
  key: string,
): string | undefined => {
  const clause = filter.and.find((item) => key in item)?.[key];

  return clause === undefined ? undefined : Object.values(clause)[0];
};

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    const [name, body] = Object.entries(request)[0] as [
      string,
      {
        __args?: { filter?: { and: Record<string, Record<string, string>>[] } };
      },
    ];

    if (name === 'shifts') {
      const date = readFilterValue(body.__args!.filter!, 'date');

      return {
        shifts: {
          edges: shifts
            .filter((shift) => shift.date === date)
            .map((node) => ({ node })),
        },
      };
    }

    if (name === 'monthlyTimesheets') {
      const month = readFilterValue(body.__args!.filter!, 'month');

      return {
        monthlyTimesheets: {
          edges: lockedMonths.includes(month ?? '')
            ? [{ node: { id: 'locked' } }]
            : [],
        },
      };
    }

    return { specialDays: { edges: holidays.map((node) => ({ node })) } };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    mutations.push(request as (typeof mutations)[number]);

    const [name, body] = Object.entries(request)[0] as [
      string,
      { __args: { id?: string; data?: Record<string, unknown> } },
    ];

    return {
      [name]: {
        ...buildHoliday(),
        id: body.__args.id ?? 'holiday-new',
        ...body.__args.data,
      },
    };
  }),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));

const save = async (body: Record<string, unknown>) =>
  (await holidaysSave.config.handler(
    { body } as never,
    { workspaceMemberId: 'admin-1' } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  mutations
    .filter((mutation) => name in mutation)
    .map((mutation) => mutation[name].__args);

beforeEach(() => {
  mutations = [];
  holidays = [buildHoliday()];
  shifts = [];
  lockedMonths = [];
});

describe('holidays-save rate stamps', () => {
  it('stamps the new rate on rows already written for that date', async () => {
    shifts = [
      { id: 'on-day', date: '2027-01-01', rateMultiplier: null },
      { id: 'other-day', date: '2027-01-02', rateMultiplier: null },
    ];

    await save({ name: 'Tết Dương lịch', date: '2027-01-01', multiplier: 2 });

    expect(writesNamed('updateShift')).toEqual([
      { id: 'on-day', data: { rateMultiplier: 2 } },
    ]);
  });

  it('clears the stamp when a holiday is switched off, and restamps a moved date', async () => {
    shifts = [
      { id: 'old-day', date: '2026-09-02', rateMultiplier: 2 },
      { id: 'new-day', date: '2026-09-03', rateMultiplier: null },
    ];

    await save({ id: 'holiday-1', date: '2026-09-03' });

    expect(writesNamed('updateShift')).toEqual([
      { id: 'old-day', data: { rateMultiplier: null } },
      { id: 'new-day', data: { rateMultiplier: 2 } },
    ]);
  });

  it('leaves the rows of a locked month alone', async () => {
    shifts = [{ id: 'paid', date: '2026-09-02', rateMultiplier: 2 }];
    lockedMonths = ['2026-09'];

    await save({ id: 'holiday-1', isActive: false });

    expect(writesNamed('updateShift')).toEqual([]);
  });
});

describe('holidays-save', () => {
  it('adds a dated holiday of kind SPECIFIC and logs it', async () => {
    const result = await save({
      name: 'Tết Dương lịch',
      date: '2027-01-01',
      multiplier: 2,
    });

    expect(result).toMatchObject({ success: true });
    expect(writesNamed('createSpecialDay')).toEqual([
      {
        data: {
          name: 'Tết Dương lịch',
          date: '2027-01-01',
          multiplier: 2,
          isActive: true,
          kind: 'SPECIFIC',
        },
      },
    ]);
    expect(writesNamed('createShiftActivityLog')[0]).toEqual({
      data: expect.objectContaining({
        action: 'HOLIDAY_CREATE',
        entity: 'specialDay',
        oldValue: null,
      }),
    });
  });

  it('accepts only the multipliers 1.5 and 2', async () => {
    expect(
      await save({ name: 'X', date: '2027-01-01', multiplier: 3 }),
    ).toEqual({ success: false, error: 'Multiplier must be 1.5 or 2.' });
    expect(mutations).toEqual([]);
  });

  it('refuses a second active holiday on the same date', async () => {
    expect(
      await save({ name: 'Trùng', date: '2026-09-02', multiplier: 1.5 }),
    ).toEqual({
      success: false,
      error: 'A holiday already exists on this date.',
    });
    expect(mutations).toEqual([]);
  });

  it('lets a holiday be switched off, then another take its date', async () => {
    const off = await save({ id: 'holiday-1', isActive: false });

    expect(off).toMatchObject({ success: true });
    expect(writesNamed('updateSpecialDay')).toEqual([
      { id: 'holiday-1', data: { isActive: false } },
    ]);
    expect(writesNamed('createShiftActivityLog')[0]).toEqual({
      data: expect.objectContaining({
        action: 'HOLIDAY_UPDATE',
        oldValue: { isActive: true },
        newValue: { isActive: false },
      }),
    });

    holidays = [buildHoliday({ isActive: false })];

    expect(
      await save({ name: 'Mới', date: '2026-09-02', multiplier: 1.5 }),
    ).toMatchObject({ success: true });
  });

  it('edits the multiplier of an existing holiday without a duplicate-date clash with itself', async () => {
    const result = await save({ id: 'holiday-1', multiplier: 1.5 });

    expect(result).toMatchObject({ success: true });
    expect(writesNamed('updateSpecialDay')).toEqual([
      { id: 'holiday-1', data: { multiplier: 1.5 } },
    ]);
  });

  it('turns an old yearly row into a dated holiday when saved over', async () => {
    holidays = [buildHoliday({ kind: 'YEARLY', month: 9, day: 2, date: null })];

    await save({ id: 'holiday-1', date: '2026-09-02' });

    expect(writesNamed('updateSpecialDay')).toEqual([
      {
        id: 'holiday-1',
        data: { date: '2026-09-02', kind: 'SPECIFIC', month: null, day: null },
      },
    ]);
  });

  it('writes nothing when the save changes nothing', async () => {
    await save({ id: 'holiday-1', multiplier: 2 });

    expect(mutations).toEqual([]);
  });

  it('answers an id that matches no holiday', async () => {
    expect(await save({ id: 'missing', multiplier: 2 })).toEqual({
      success: false,
      error: 'Holiday not found.',
    });
  });
});
