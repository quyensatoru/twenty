import { describe, expect, it } from 'vitest';

import { SHIFT_SETTING_DEFAULTS } from '../../constants/shift-setting-defaults';
import { mergeShiftSettings } from '../merge-shift-settings.util';

describe('mergeShiftSettings', () => {
  it('returns the defaults when there is no row', () => {
    expect(mergeShiftSettings(null)).toEqual(SHIFT_SETTING_DEFAULTS);
  });

  it('fills a column the row leaves null or absent with its default', () => {
    const merged = mergeShiftSettings({
      minWeeklyHours: null,
      lateAfterMinutes: undefined,
    });

    expect(merged.minWeeklyHours).toBe(SHIFT_SETTING_DEFAULTS.minWeeklyHours);
    expect(merged.lateAfterMinutes).toBe(
      SHIFT_SETTING_DEFAULTS.lateAfterMinutes,
    );
  });

  it('lets a stored value win, including zero and false', () => {
    const merged = mergeShiftSettings({
      minWeeklyHours: 32,
      weekendShiftsMin: 0,
      autoApproveValidClaims: false,
      registrationDeadlineTime: '22:00',
    });

    expect(merged.minWeeklyHours).toBe(32);
    expect(merged.weekendShiftsMin).toBe(0);
    expect(merged.autoApproveValidClaims).toBe(false);
    expect(merged.registrationDeadlineTime).toBe('22:00');
  });

  it('treats an empty string as missing, so the default stands', () => {
    const merged = mergeShiftSettings({
      registrationDeadlineTime: '',
      weeklyReportTime: '09:00',
    });

    expect(merged.registrationDeadlineTime).toBe(
      SHIFT_SETTING_DEFAULTS.registrationDeadlineTime,
    );
    expect(merged.weeklyReportTime).toBe('09:00');
  });

  it('keeps the other defaults when one column is overridden', () => {
    const merged = mergeShiftSettings({ slowReplyMinutes: 7 });

    expect(merged).toEqual({ ...SHIFT_SETTING_DEFAULTS, slowReplyMinutes: 7 });
  });

  it('ignores columns that are not rules, such as the Crisp cursor', () => {
    const merged = mergeShiftSettings({
      id: 'row-1',
      crispCursorAt: '2026-12-07T00:00:00.000Z',
    } as never);

    expect(merged).toEqual(SHIFT_SETTING_DEFAULTS);
  });
});
