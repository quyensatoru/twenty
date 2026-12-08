import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type ShiftTemplateRow } from '../../types/shift-template-row';
import templatesDelete from '../templates-delete';
import templatesSave from '../templates-save';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(async () => ({
    workspaceMemberId: 'admin-1',
    role: 'ADMIN',
    member: null,
  })),
}));

const buildTemplate = (
  overrides: Partial<ShiftTemplateRow> = {},
): ShiftTemplateRow => ({
  id: 'template-1',
  name: 'Chiều',
  code: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
  dayKind: 'WEEKDAY',
  earlyCheckInMinutes: null,
  lateCheckOutMinutes: null,
  salaryPerHour: null,
  color: '#3b82f6',
  isActive: true,
  headcount: 1,
  isRequired: true,
  fixedMemberIds: null,
  allowedMemberIds: null,
  minHours: null,
  maxHours: null,
  ...overrides,
});

type FakeShift = { id: string; status: string; startsAt: string | null };

let templates: ShiftTemplateRow[];
let shifts: FakeShift[];
let mutations: Record<string, { __args: Record<string, unknown> }>[];

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    if ('shiftTemplates' in request) {
      const { filter } = (
        request.shiftTemplates as {
          __args: { filter?: { id: { eq: string } } };
        }
      ).__args;

      return {
        shiftTemplates: {
          edges: templates
            .filter(
              (template) =>
                filter === undefined || template.id === filter.id.eq,
            )
            .map((node) => ({ node })),
        },
      };
    }

    const clauses = (
      request.shifts as {
        __args: { filter: { and: Record<string, unknown>[] } };
      }
    ).__args.filter.and as { startsAt?: { gte: string } }[];
    const startsAtClause = clauses.find((clause) => clause.startsAt);

    return {
      shifts: {
        edges: shifts
          .filter(
            (shift) =>
              shift.startsAt !== null &&
              shift.startsAt >= (startsAtClause?.startsAt?.gte ?? ''),
          )
          .map((node) => ({ node })),
      },
    };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    mutations.push(request as (typeof mutations)[number]);

    const [name, body] = Object.entries(request)[0] as [
      string,
      { __args: { id?: string; data?: Record<string, unknown> } },
    ];

    return {
      [name]: {
        ...buildTemplate(),
        id: body.__args.id ?? 'template-new',
        ...body.__args.data,
      },
    };
  }),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));

const call = async (
  route: typeof templatesSave | typeof templatesDelete,
  body: Record<string, unknown>,
) =>
  (await route.config.handler(
    { body } as never,
    { workspaceMemberId: 'admin-1' } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  mutations
    .filter((mutation) => name in mutation)
    .map((mutation) => mutation[name].__args);

beforeEach(() => {
  mutations = [];
  templates = [buildTemplate()];
  shifts = [];
});

describe('templates-delete (edge 5)', () => {
  it('refuses a template that future shifts use and says how many', async () => {
    shifts = [
      { id: 's1', status: 'UPCOMING', startsAt: '2999-01-01T00:00:00.000Z' },
      { id: 's2', status: 'OPEN', startsAt: '2999-01-02T00:00:00.000Z' },
      { id: 's3', status: 'CANCELLED', startsAt: '2999-01-03T00:00:00.000Z' },
    ];

    expect(await call(templatesDelete, { id: 'template-1' })).toEqual({
      success: false,
      error: 'Cannot delete: {count} shifts still use this template.',
      values: { count: 2 },
      futureActiveShiftCount: 2,
    });
    expect(writesNamed('deleteShiftTemplate')).toEqual([]);
  });

  it('deletes a template only past or cancelled shifts used, and logs it', async () => {
    shifts = [
      { id: 'old', status: 'COMPLETED', startsAt: '2020-01-01T00:00:00.000Z' },
      {
        id: 'cancelled',
        status: 'CANCELLED',
        startsAt: '2999-01-01T00:00:00.000Z',
      },
    ];

    expect(await call(templatesDelete, { id: 'template-1' })).toEqual({
      success: true,
    });
    expect(writesNamed('deleteShiftTemplate')).toEqual([{ id: 'template-1' }]);
    expect(writesNamed('createShiftActivityLog')).toEqual([
      {
        data: expect.objectContaining({
          actorMemberId: 'admin-1',
          action: 'TEMPLATE_DELETE',
          entity: 'shiftTemplate',
          entityId: 'template-1',
          oldValue: expect.objectContaining({ code: 'TC-TT-C' }),
          newValue: null,
        }),
      },
    ]);
  });

  it('answers a template that does not exist', async () => {
    expect(await call(templatesDelete, { id: 'missing' })).toEqual({
      success: false,
      error: 'Template not found.',
    });
  });
});

describe('templates-save', () => {
  it('creates a template and logs null to the saved values', async () => {
    const result = await call(templatesSave, {
      name: 'Đêm (thêm)',
      code: 'TC-TT-D',
      startTime: '00:00',
      endTime: '05:00',
      dayKind: 'WEEKDAY',
      isRequired: false,
      minHours: 2,
      maxHours: 4,
    });

    expect(result).toMatchObject({ success: true });
    expect(writesNamed('createShiftTemplate')[0]).toEqual({
      data: expect.objectContaining({
        code: 'TC-TT-D',
        headcount: 1,
        isRequired: false,
        minHours: 2,
        maxHours: 4,
        fixedMemberIds: [],
        allowedMemberIds: [],
      }),
    });
    expect(writesNamed('createShiftActivityLog')[0]).toEqual({
      data: expect.objectContaining({
        action: 'TEMPLATE_CREATE',
        oldValue: null,
      }),
    });
  });

  it('edits only what changed, logs old to new, and never touches shift rows (edge 4)', async () => {
    const result = await call(templatesSave, {
      id: 'template-1',
      startTime: '15:00',
      endTime: '20:00',
    });

    expect(result).toMatchObject({ success: true });
    expect(writesNamed('updateShiftTemplate')).toEqual([
      {
        id: 'template-1',
        data: { startTime: '15:00', endTime: '20:00' },
      },
    ]);
    expect(writesNamed('createShiftActivityLog')).toEqual([
      {
        data: expect.objectContaining({
          action: 'TEMPLATE_UPDATE',
          entityId: 'template-1',
          oldValue: { startTime: '14:00', endTime: '19:00' },
          newValue: { startTime: '15:00', endTime: '20:00' },
        }),
      },
    ]);
    expect(
      mutations.some((mutation) =>
        Object.keys(mutation).some((name) => name.endsWith('Shift')),
      ),
    ).toBe(false);
  });

  it('writes nothing when the save changes nothing', async () => {
    const result = await call(templatesSave, {
      id: 'template-1',
      name: 'Chiều',
      fixedMemberIds: [],
    });

    expect(result).toMatchObject({
      success: true,
      template: { id: 'template-1', fixedMemberIds: [] },
    });
    expect(mutations).toEqual([]);
  });

  it('rejects a variable-length template longer than the shift', async () => {
    const result = await call(templatesSave, {
      id: 'template-1',
      minHours: 2,
      maxHours: 6,
    });

    expect(result).toMatchObject({
      success: false,
      error:
        'Maximum hours cannot be more than the template length ({hours} hours).',
      values: { hours: 5 },
    });
    expect(mutations).toEqual([]);
  });

  it('rejects an id that is not text instead of creating a template', async () => {
    expect(await call(templatesSave, { id: 5, name: 'X', code: 'X' })).toEqual({
      success: false,
      error: 'Template id must be text.',
    });
    expect(mutations).toEqual([]);
  });

  it('answers an id that matches no template', async () => {
    expect(await call(templatesSave, { id: 'missing', name: 'X' })).toEqual({
      success: false,
      error: 'Template not found.',
    });
  });

  it('ignores columns that are not writable from Settings', async () => {
    await call(templatesSave, {
      id: 'template-1',
      headcount: 2,
      salaryPerHour: 99999,
      deletedAt: 'now',
    });

    expect(writesNamed('updateShiftTemplate')).toEqual([
      { id: 'template-1', data: { headcount: 2 } },
    ]);
  });
});
