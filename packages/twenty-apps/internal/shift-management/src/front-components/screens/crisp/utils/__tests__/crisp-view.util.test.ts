import { describe, expect, it } from 'vitest';

import { type CrispResponseWaitRow } from '../../../../../types/crisp-response-wait-row';
import { type CrispShiftRow } from '../../../../../types/crisp-shift-row';
import { buildCrispOverview } from '../../../../../utils/build-crisp-overview.util';
import {
  formatMinutesAndSeconds,
  isLiveWindow,
  readCrispCellLook,
  readLevelBar,
  readWeekMonth,
} from '../crisp-view.util';

const at = (time: string): string =>
  new Date(`2026-12-08T${time}:00+07:00`).toISOString();

const CHIEU: CrispShiftRow = {
  id: 'shift-chieu',
  date: '2026-12-08',
  memberId: 'cs-chieu',
  status: 'COMPLETED',
  templateName: 'Chiều',
  templateCode: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
  startsAt: at('14:00'),
  endsAt: at('19:00'),
};

const waitsAt = (levels: string[]): CrispResponseWaitRow[] =>
  levels.map((level, index) => ({
    id: `wait-${index}`,
    name: null,
    crispConversationId: `conversation-${index}`,
    sessionId: `session_${index}`,
    websiteId: 'website-1',
    appName: 'MIDA',
    shopDomain: 'blue-kettle.myshopify.com',
    customerMessageAt: at('14:20'),
    endedAt: at('14:24'),
    endedBy: 'REPLY',
    waitMinutes: 4,
    level,
    memberIds: ['cs-chieu'],
    shiftIds: ['shift-chieu'],
    isOutsideShift: false,
    alertSentAt: null,
    ignoredById: null,
    ignoreReason: null,
    ignoredAt: null,
  }));

// The look of the Tue 08/12 Chiều cell for these waits.
const lookOf = (levels: string[]) => {
  const overview = buildCrispOverview({
    days: ['2026-12-07', '2026-12-08'],
    includeShiftGrid: true,
    waits: waitsAt(levels),
    waitingNow: [],
    shifts: [CHIEU],
    memberNameById: new Map([['cs-chieu', 'Hương ND']]),
    now: new Date(at('22:00')),
  });
  const cell = overview.shiftGrid?.slots[0].cells[1];

  return cell === undefined
    ? null
    : readCrispCellLook({
        tone: cell.tone,
        hasShift: cell.shiftIds.length > 0,
        isLive: false,
      });
};

describe('crisp grid colours (spec 7.2)', () => {
  it('turns red with one wait over 20 minutes', () => {
    expect(lookOf(['OK', 'OK', 'VERY_SLOW'])).toBe('VERY_SLOW');
  });

  it('turns orange when slow replies pass 10% of the shift messages', () => {
    expect(lookOf(['SLOW', 'SLOW', ...Array(8).fill('OK')])).toBe('SLOW');
  });

  it('stays normal at exactly 10% slow', () => {
    expect(lookOf(['SLOW', ...Array(9).fill('OK')])).toBe('OK');
  });

  it('marks a day without a shift and lets red outrank on duty', () => {
    expect(
      readCrispCellLook({ tone: 'NORMAL', hasShift: false, isLive: true }),
    ).toBe('NO_SHIFT');
    expect(
      readCrispCellLook({ tone: 'RED', hasShift: true, isLive: true }),
    ).toBe('VERY_SLOW');
    expect(
      readCrispCellLook({ tone: 'NORMAL', hasShift: true, isLive: true }),
    ).toBe('LIVE');
  });
});

describe('readLevelBar', () => {
  it('splits a CS row into the three levels', () => {
    expect(
      readLevelBar({
        waitCount: 100,
        okCount: 90,
        slowCount: 9,
        verySlowCount: 1,
      }),
    ).toEqual({ okPercent: 90, slowPercent: 9, verySlowPercent: 1 });
  });

  it('draws nothing without a message', () => {
    expect(
      readLevelBar({
        waitCount: 0,
        okCount: 0,
        slowCount: 0,
        verySlowCount: 0,
      }),
    ).toEqual({ okPercent: 0, slowPercent: 0, verySlowPercent: 0 });
  });
});

describe('isLiveWindow', () => {
  it('is live inside the window, the evening shift included up to 24:00', () => {
    expect(
      isLiveWindow({
        date: '2026-12-08',
        startTime: '19:00',
        endTime: '24:00',
        now: Date.parse(at('23:59')),
      }),
    ).toBe(true);
    expect(
      isLiveWindow({
        date: '2026-12-08',
        startTime: '14:00',
        endTime: '19:00',
        now: Date.parse(at('19:00')),
      }),
    ).toBe(false);
  });

  it('is never live without times', () => {
    expect(
      isLiveWindow({
        date: '2026-12-08',
        startTime: null,
        endTime: '19:00',
        now: Date.parse(at('15:00')),
      }),
    ).toBe(false);
  });
});

describe('readWeekMonth', () => {
  it('takes the month of the Thursday', () => {
    expect(readWeekMonth('2026-11-30')).toBe('2026-12');
    expect(readWeekMonth('2026-12-28')).toBe('2026-12');
  });
});

describe('formatMinutesAndSeconds', () => {
  it('reads a half minute as seconds', () => {
    expect(formatMinutesAndSeconds(1.5)).toBe(`1'30"`);
    expect(formatMinutesAndSeconds(4)).toBe(`4'`);
  });
});
