import { describe, expect, it } from 'vitest';

import {
  buildCrispResponseWaitName,
  buildMonthlyTimesheetName,
  buildShiftRequestName,
  buildWeekSubmissionName,
  readMemberLabel,
} from '../build-record-names.util';

describe('readMemberLabel', () => {
  it('keeps a known name and never falls back to an id', () => {
    expect(readMemberLabel('Nguyen Lan')).toBe('Nguyen Lan');
    expect(readMemberLabel(null)).toBe('Unknown member');
  });
});

describe('buildMonthlyTimesheetName', () => {
  it('reads "<member> · <month>"', () => {
    expect(
      buildMonthlyTimesheetName({ memberName: 'Nguyen Lan', month: '2026-11' }),
    ).toBe('Nguyen Lan · 2026-11');
  });

  it('still names the month of a member without a name', () => {
    expect(
      buildMonthlyTimesheetName({ memberName: null, month: '2026-11' }),
    ).toBe('Unknown member · 2026-11');
  });
});

describe('buildWeekSubmissionName', () => {
  it('reads "<member> · week <Monday>"', () => {
    expect(
      buildWeekSubmissionName({
        memberName: 'Nguyen Lan',
        weekStart: '2026-12-07',
      }),
    ).toBe('Nguyen Lan · week 2026-12-07');
  });
});

describe('buildShiftRequestName', () => {
  const SHIFT = {
    date: '2026-12-10',
    templateCode: 'TC-TT-D',
    templateName: 'Sáng',
  };

  it('reads "<requester> · <type> · <shift code> <date>"', () => {
    expect(
      buildShiftRequestName({
        requestType: 'LEAVE',
        requesterName: 'Nguyen Lan',
        shift: SHIFT,
      }),
    ).toBe('Nguyen Lan · Leave · TC-TT-D 2026-12-10');
  });

  it('uses the label of the request type', () => {
    expect(
      buildShiftRequestName({
        requestType: 'ATTENDANCE_FIX',
        requesterName: 'Nguyen Lan',
        shift: SHIFT,
      }),
    ).toBe('Nguyen Lan · Attendance fix · TC-TT-D 2026-12-10');
  });

  it('falls back to the template name, then to the date alone', () => {
    expect(
      buildShiftRequestName({
        requestType: 'CLAIM',
        requesterName: null,
        shift: { ...SHIFT, templateCode: null },
      }),
    ).toBe('Unknown member · Claim · Sáng 2026-12-10');
    expect(
      buildShiftRequestName({
        requestType: 'SWAP',
        requesterName: 'Nguyen Lan',
        shift: { date: '2026-12-10', templateCode: null, templateName: null },
      }),
    ).toBe('Nguyen Lan · Swap · 2026-12-10');
  });
});

describe('buildCrispResponseWaitName', () => {
  const WROTE_AT = new Date('2026-12-08T14:20:00+07:00').toISOString();

  it('reads "<app> · <shop> · <time in ICT>"', () => {
    expect(
      buildCrispResponseWaitName({
        appName: 'MIDA',
        shopDomain: 'blue-kettle.myshopify.com',
        sessionId: 'session_1',
        customerMessageAt: WROTE_AT,
      }),
    ).toBe('MIDA · blue-kettle.myshopify.com · 14:20 08/12');
  });

  it('names the session when the shop is unknown', () => {
    expect(
      buildCrispResponseWaitName({
        appName: 'BLOY',
        shopDomain: null,
        sessionId: 'session_1',
        customerMessageAt: WROTE_AT,
      }),
    ).toBe('BLOY · session_1 · 14:20 08/12');
  });

  it('keeps the time when nothing else is known', () => {
    expect(
      buildCrispResponseWaitName({
        appName: null,
        shopDomain: null,
        sessionId: null,
        customerMessageAt: WROTE_AT,
      }),
    ).toBe('14:20 08/12');
  });
});
