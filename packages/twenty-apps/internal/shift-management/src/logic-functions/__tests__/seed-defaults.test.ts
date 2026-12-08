import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type ShiftTemplateRow } from '../../types/shift-template-row';
import { type SpecialDayRow } from '../../types/special-day-row';
import seedDefaults from '../seed-defaults';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(async () => ({
    workspaceMemberId: 'admin-1',
    role: 'ADMIN',
    member: null,
  })),
}));

let templates: ShiftTemplateRow[];
let holidays: SpecialDayRow[];
let settingRows: { id: string }[];
let mutationNames: string[];
let settingRowData: Record<string, unknown>[];

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    if ('shiftTemplates' in request) {
      return { shiftTemplates: { edges: templates.map((node) => ({ node })) } };
    }

    if ('specialDays' in request) {
      return { specialDays: { edges: holidays.map((node) => ({ node })) } };
    }

    return { shiftSettings: { edges: settingRows.map((node) => ({ node })) } };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const [name, body] = Object.entries(request)[0] as [
      string,
      { __args: { data: Record<string, unknown> } },
    ];

    mutationNames.push(name);

    if (name === 'createShiftTemplate') {
      templates.push({
        id: `template-${templates.length}`,
        ...body.__args.data,
      } as ShiftTemplateRow);
    } else if (name === 'createSpecialDay') {
      holidays.push({
        id: `holiday-${holidays.length}`,
        month: null,
        day: null,
        ...body.__args.data,
      } as SpecialDayRow);
    } else if (name === 'createShiftSetting') {
      settingRowData.push(body.__args.data);
      settingRows.push({ id: 'setting-1' });
    }

    return { [name]: { id: 'new-row' } };
  }),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));

const runSeed = async () =>
  (await seedDefaults.config.handler(
    {} as never,
    { workspaceMemberId: 'admin-1' } as never,
  )) as { success: boolean; created: Record<string, number> };

const buildOldTemplate = (code: string): ShiftTemplateRow => ({
  id: `old-${code}`,
  name: code,
  code,
  startTime: '00:00',
  endTime: '05:00',
  dayKind: 'WEEKDAY',
  earlyCheckInMinutes: null,
  lateCheckOutMinutes: null,
  salaryPerHour: null,
  color: null,
  isActive: true,
  headcount: 1,
  isRequired: true,
  fixedMemberIds: null,
  allowedMemberIds: null,
  minHours: null,
  maxHours: null,
});

beforeEach(() => {
  templates = [];
  holidays = [];
  settingRows = [];
  mutationNames = [];
  settingRowData = [];
});

describe('seed-defaults', () => {
  it('creates the 20 templates, the 4 holidays and the settings row on an empty workspace', async () => {
    expect(await runSeed()).toEqual({
      success: true,
      created: { templates: 20, holidays: 4, settingRows: 1 },
    });
  });

  it('creates nothing the second time (idempotent)', async () => {
    await runSeed();
    mutationNames = [];

    expect(await runSeed()).toEqual({
      success: true,
      created: { templates: 0, holidays: 0, settingRows: 0 },
    });
    expect(mutationNames).toEqual([]);
  });

  it('adds only what is missing and never edits or deletes an existing row', async () => {
    templates = [buildOldTemplate('SAE-TT-D'), buildOldTemplate('TC-TT-C')];
    holidays = [
      {
        id: 'holiday-existing',
        name: 'Quốc khánh (đã sửa tên)',
        kind: 'SPECIFIC',
        month: null,
        day: null,
        date: '2026-09-02',
        multiplier: 2,
        isActive: false,
      },
    ];
    settingRows = [{ id: 'setting-existing' }];

    expect(await runSeed()).toEqual({
      success: true,
      created: { templates: 19, holidays: 3, settingRows: 0 },
    });
    expect(mutationNames.filter((name) => !name.startsWith('create'))).toEqual(
      [],
    );
    expect(
      mutationNames.filter((name) => name === 'createShiftSetting'),
    ).toEqual([]);
  });

  it('seeds the second TC-TT-D template the first run could not tell apart', async () => {
    await runSeed();

    const nightTemplates = templates.filter(
      (template) => template.code === 'TC-TT-D',
    );

    expect(nightTemplates.map((template) => template.name)).toEqual([
      'Đêm',
      'Đêm (thêm)',
    ]);
  });

  it('writes the holidays as dated specific days', async () => {
    await runSeed();

    expect(
      holidays.map((holiday) => [
        holiday.date,
        holiday.kind,
        holiday.multiplier,
      ]),
    ).toEqual([
      ['2026-09-01', 'SPECIFIC', 1.5],
      ['2026-09-02', 'SPECIFIC', 2],
      ['2026-11-24', 'SPECIFIC', 2],
      ['2027-01-01', 'SPECIFIC', 2],
    ]);
  });

  it('titles the settings row it creates', async () => {
    await runSeed();

    expect(settingRowData).toEqual([{ name: 'CS Shift settings' }]);
  });

  it('logs one summary of what it created', async () => {
    await runSeed();

    expect(
      mutationNames.filter((name) => name === 'createShiftActivityLog'),
    ).toHaveLength(1);
  });
});
