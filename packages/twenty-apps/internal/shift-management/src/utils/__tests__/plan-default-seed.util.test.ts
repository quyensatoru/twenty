import { describe, expect, it } from 'vitest';

import { DEFAULT_HOLIDAYS } from '../../constants/default-holidays';
import { DEFAULT_TEMPLATES } from '../../constants/default-templates';
import { planDefaultSeed } from '../plan-default-seed.util';
import { validateTemplateInput } from '../validate-template-change.util';

const emptyWorkspace = {
  existingTemplateCodes: [],
  existingHolidayDates: [],
  hasSettingRow: false,
};

describe('DEFAULT_TEMPLATES (spec 3.1)', () => {
  const byCode = (code: string) =>
    DEFAULT_TEMPLATES.filter((template) => template.code === code);

  it('has 6 weekday, 6 weekend and 8 holiday OT templates', () => {
    const countOf = (dayKind: string) =>
      DEFAULT_TEMPLATES.filter((template) => template.dayKind === dayKind)
        .length;

    expect(countOf('WEEKDAY')).toBe(6);
    expect(countOf('WEEKEND')).toBe(6);
    expect(countOf('HOLIDAY_OT')).toBe(8);
  });

  it('seeds the extra night template as optional, 2 to 4 hours, one person', () => {
    const [mainNight, extraNight] = byCode('TC-TT-D');

    expect(mainNight).toMatchObject({
      name: 'Đêm',
      startTime: '00:00',
      endTime: '05:00',
      headcount: 1,
      isRequired: true,
      minHours: null,
      maxHours: null,
    });
    expect(extraNight).toMatchObject({
      name: 'Đêm (thêm)',
      startTime: '00:00',
      endTime: '05:00',
      headcount: 1,
      isRequired: false,
      minHours: 2,
      maxHours: 4,
    });
  });

  it('needs two people on the weekday evening and one on every other', () => {
    expect(byCode('TC-TT-T')[0]).toMatchObject({
      startTime: '19:00',
      endTime: '24:00',
      headcount: 2,
    });
    expect(
      DEFAULT_TEMPLATES.filter((template) => template.code !== 'TC-TT-T').every(
        (template) => template.headcount === 1,
      ),
    ).toBe(true);
  });

  it('uses the spec codes and hours for the weekend templates', () => {
    expect(
      DEFAULT_TEMPLATES.filter(
        (template) => template.dayKind === 'WEEKEND',
      ).map((template) => [
        template.code,
        template.startTime,
        template.endTime,
      ]),
    ).toEqual([
      ['TC-CT-D', '00:00', '04:00'],
      ['TC-CT-SS', '04:00', '08:00'],
      ['TC-CT-S', '08:00', '12:00'],
      ['TC-CT-C', '12:00', '16:00'],
      ['TC-CT-T', '16:00', '20:00'],
      ['TC-CT-TM', '20:00', '24:00'],
    ]);
  });

  it('names the holiday OT slots TC-OT-0/3 to TC-OT-21/24, three hours each', () => {
    const otTemplates = DEFAULT_TEMPLATES.filter(
      (template) => template.dayKind === 'HOLIDAY_OT',
    );

    expect(otTemplates.map((template) => template.code)).toEqual([
      'TC-OT-0/3',
      'TC-OT-3/6',
      'TC-OT-6/9',
      'TC-OT-9/12',
      'TC-OT-12/15',
      'TC-OT-15/18',
      'TC-OT-18/21',
      'TC-OT-21/24',
    ]);
    expect(otTemplates[0]).toMatchObject({
      startTime: '00:00',
      endTime: '03:00',
    });
    expect(otTemplates[7]).toMatchObject({
      startTime: '21:00',
      endTime: '24:00',
    });
  });

  it('passes the same validation a template saved from Settings goes through', () => {
    for (const template of DEFAULT_TEMPLATES) {
      expect(validateTemplateInput({ ...template }).ok).toBe(true);
    }
  });
});

describe('DEFAULT_HOLIDAYS (spec 3.3)', () => {
  it('lists the four starting holidays with their multipliers', () => {
    expect(
      DEFAULT_HOLIDAYS.map((holiday) => [holiday.date, holiday.multiplier]),
    ).toEqual([
      ['2026-09-01', 1.5],
      ['2026-09-02', 2],
      ['2026-11-24', 2],
      ['2027-01-01', 2],
    ]);
  });
});

describe('planDefaultSeed', () => {
  it('plans everything on an empty workspace', () => {
    const plan = planDefaultSeed(emptyWorkspace);

    expect(plan.templates).toEqual(DEFAULT_TEMPLATES);
    expect(plan.holidays).toEqual(DEFAULT_HOLIDAYS);
    expect(plan.createSettingRow).toBe(true);
  });

  it('plans nothing when every default exists (a second run)', () => {
    const plan = planDefaultSeed({
      existingTemplateCodes: DEFAULT_TEMPLATES.map((template) => template.code),
      existingHolidayDates: DEFAULT_HOLIDAYS.map((holiday) => holiday.date),
      hasSettingRow: true,
    });

    expect(plan).toEqual({
      templates: [],
      holidays: [],
      createSettingRow: false,
    });
  });

  it('skips a template whose code exists and keeps the others', () => {
    const plan = planDefaultSeed({
      ...emptyWorkspace,
      existingTemplateCodes: ['TC-TT-C', 'TC-OT-0/3'],
    });

    const plannedCodes = plan.templates.map((template) => template.code);

    expect(plannedCodes).not.toContain('TC-TT-C');
    expect(plannedCodes).not.toContain('TC-OT-0/3');
    expect(plan.templates).toHaveLength(DEFAULT_TEMPLATES.length - 2);
  });

  it('still adds the extra night template when only TC-TT-D exists once', () => {
    const plan = planDefaultSeed({
      ...emptyWorkspace,
      existingTemplateCodes: ['TC-TT-D'],
    });

    const nightTemplates = plan.templates.filter(
      (template) => template.code === 'TC-TT-D',
    );

    expect(nightTemplates.map((template) => template.name)).toEqual([
      'Đêm (thêm)',
    ]);
  });

  it('ignores the old SAE templates', () => {
    const plan = planDefaultSeed({
      ...emptyWorkspace,
      existingTemplateCodes: ['SAE-TT-D', 'SAE-TT-C'],
    });

    expect(plan.templates).toEqual(DEFAULT_TEMPLATES);
  });

  it('skips a holiday whose date exists, whatever it is called', () => {
    const plan = planDefaultSeed({
      ...emptyWorkspace,
      existingHolidayDates: ['2026-09-02'],
    });

    expect(plan.holidays.map((holiday) => holiday.date)).toEqual([
      '2026-09-01',
      '2026-11-24',
      '2027-01-01',
    ]);
  });

  it('creates the settings row only when it is missing', () => {
    expect(
      planDefaultSeed({ ...emptyWorkspace, hasSettingRow: true })
        .createSettingRow,
    ).toBe(false);
    expect(planDefaultSeed(emptyWorkspace).createSettingRow).toBe(true);
  });
});
