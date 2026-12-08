import { describe, expect, it } from 'vitest';

import {
  countWeeklyWeekendShifts,
  describeTemplateStaffing,
  formatShortWindow,
  formatTemplateHeadcount,
  formatTemplateHours,
  groupTemplates,
  listExtraNightTemplates,
  summarizeHolidayOt,
} from '../template-table.util';
import { buildTemplate } from './settings-fixtures';

const NIGHT = buildTemplate({
  id: 'night',
  name: 'Đêm',
  code: 'TC-TT-D',
  startTime: '00:00',
  endTime: '05:00',
});
const NIGHT_EXTRA = buildTemplate({
  id: 'night-extra',
  name: 'Đêm (thêm)',
  code: 'TC-TT-D',
  startTime: '00:00',
  endTime: '05:00',
  isRequired: false,
  minHours: 2,
  maxHours: 4,
  allowedMemberIds: ['linh'],
});

describe('groupTemplates', () => {
  it('orders weekday, weekend, holiday OT, then anything else', () => {
    const groups = groupTemplates([
      buildTemplate({ id: 'ot', dayKind: 'HOLIDAY_OT' }),
      buildTemplate({ id: 'old', dayKind: null }),
      buildTemplate({ id: 'weekend', dayKind: 'WEEKEND' }),
      buildTemplate({ id: 'weekday' }),
    ]);

    expect(groups.map((group) => group.kind)).toEqual([
      'WEEKDAY',
      'WEEKEND',
      'HOLIDAY_OT',
      'OTHER',
    ]);
  });

  it('sorts by start, the required one before its optional twin, switched-off last', () => {
    const [weekday] = groupTemplates([
      buildTemplate({ id: 'off', startTime: '05:00', isActive: false }),
      buildTemplate({ id: 'morning', startTime: '09:00' }),
      NIGHT_EXTRA,
      NIGHT,
    ]);

    expect(weekday.templates.map((template) => template.id)).toEqual([
      'night',
      'night-extra',
      'morning',
      'off',
    ]);
  });
});

describe('formatting', () => {
  it('shows fixed hours, a range, the headcount and a short window', () => {
    expect(formatTemplateHours(NIGHT)).toBe('5h');
    expect(formatTemplateHours(NIGHT_EXTRA)).toBe('2 – 4h');
    expect(
      formatTemplateHours(
        buildTemplate({ startTime: '19:00', endTime: '24:00' }),
      ),
    ).toBe('5h');
    expect(formatTemplateHeadcount(buildTemplate({ headcount: 2 }))).toBe('2');
    expect(formatTemplateHeadcount(NIGHT_EXTRA)).toBe('0 – 1');
    expect(formatShortWindow(NIGHT)).toBe('00–05');
    expect(
      formatShortWindow(
        buildTemplate({ startTime: '09:30', endTime: '14:00' }),
      ),
    ).toBe('09:30–14');
  });
});

describe('describeTemplateStaffing', () => {
  it('names fixed members on a weekday template', () => {
    expect(
      describeTemplateStaffing(buildTemplate({ fixedMemberIds: ['xuan'] })),
    ).toEqual({ kind: 'FIXED', memberIds: ['xuan'] });
  });

  it('names the allowed list when there is no fixed member', () => {
    expect(describeTemplateStaffing(NIGHT_EXTRA)).toEqual({
      kind: 'ALLOWED',
      memberIds: ['linh'],
    });
  });

  it('flags a required weekday template with nobody fixed', () => {
    expect(describeTemplateStaffing(buildTemplate())).toEqual({
      kind: 'UNASSIGNED',
    });
  });

  it('reads weekend templates as open registration', () => {
    expect(
      describeTemplateStaffing(buildTemplate({ dayKind: 'WEEKEND' })),
    ).toEqual({ kind: 'FREE' });
  });
});

describe('summarizeHolidayOt', () => {
  it('sums the eight 3-hour windows up as one line', () => {
    const templates = [0, 3, 6, 9, 12, 15, 18, 21].map((hour) =>
      buildTemplate({
        id: `ot-${hour}`,
        dayKind: 'HOLIDAY_OT',
        code: `TC-OT-${hour}/${hour + 3}`,
        startTime: `${String(hour).padStart(2, '0')}:00`,
        endTime: `${String(hour + 3).padStart(2, '0')}:00`,
      }),
    );

    expect(summarizeHolidayOt(templates)).toEqual({
      count: 8,
      hoursEach: 3,
      firstWindow: '00–03',
      lastWindow: '21–24',
      firstCode: 'TC-OT-0/3',
      lastCode: 'TC-OT-21/24',
    });
  });

  it('is null when every holiday template is off', () => {
    expect(
      summarizeHolidayOt([
        buildTemplate({ dayKind: 'HOLIDAY_OT', isActive: false }),
      ]),
    ).toBeNull();
  });
});

describe('Rules helpers', () => {
  it('lists the active optional variable-length templates', () => {
    expect(
      listExtraNightTemplates([
        NIGHT,
        NIGHT_EXTRA,
        { ...NIGHT_EXTRA, id: 'off', isActive: false },
      ]).map((template) => template.id),
    ).toEqual(['night-extra']);
  });

  it('counts weekend seats over Saturday and Sunday', () => {
    expect(
      countWeeklyWeekendShifts([
        buildTemplate({ dayKind: 'WEEKEND' }),
        buildTemplate({ dayKind: 'WEEKEND', headcount: 2 }),
        buildTemplate({ dayKind: 'WEEKEND', isActive: false }),
        buildTemplate(),
      ]),
    ).toBe(6);
  });
});
