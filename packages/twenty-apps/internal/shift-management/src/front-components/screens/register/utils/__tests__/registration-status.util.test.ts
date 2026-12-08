import { describe, expect, it } from 'vitest';

import {
  formatHours,
  getIsoWeekNumber,
  readRegistrationStatus,
} from '../registration-status.util';
import {
  AFTER_DEADLINE,
  buildOverview,
  OPEN_NOW,
} from './registration-overview-fixtures';

describe('getIsoWeekNumber', () => {
  it.each([
    ['2026-11-30', 49],
    ['2026-12-07', 50],
    ['2026-12-28', 53],
    ['2027-01-04', 1],
    ['2025-12-29', 1],
  ])('week of %s is %i', (weekStart, weekNumber) => {
    expect(getIsoWeekNumber(weekStart)).toBe(weekNumber);
  });
});

describe('readRegistrationStatus', () => {
  it('gives the "Chưa nộp" inputs before the first submission', () => {
    expect(readRegistrationStatus(buildOverview(), OPEN_NOW)).toEqual({
      weekNumber: 49,
      firstDate: '30/11',
      lastDate: '06/12',
      year: '2026',
      submittedDate: null,
      deadlineDate: '29/11',
      deadlineTime: '23:59',
      isFirstSubmission: true,
      // Wednesday 10:00 to Sunday 23:59.
      timeLeft: { days: 4, hours: 13, minutes: 59 },
    });
  });

  it('dates the last submission in ICT', () => {
    const status = readRegistrationStatus(
      buildOverview({
        // 01:30 ICT on Thursday 26/11.
        submittedAt: '2026-11-25T18:30:00.000Z',
        firstSubmittedAt: '2026-11-24T02:00:00.000Z',
      }),
      OPEN_NOW,
    );

    expect(status).toMatchObject({
      submittedDate: '26/11',
      isFirstSubmission: false,
    });
  });

  it('has no time left once the deadline has passed', () => {
    expect(
      readRegistrationStatus(buildOverview(), AFTER_DEADLINE).timeLeft,
    ).toBeNull();
  });
});

describe('formatHours', () => {
  it('keeps at most two decimals', () => {
    expect(formatHours(29 * 60)).toBe('29');
    expect(formatHours(90)).toBe('1.5');
    expect(formatHours(100)).toBe('1.67');
  });
});
