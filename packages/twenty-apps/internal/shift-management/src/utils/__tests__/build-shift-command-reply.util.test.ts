import { describe, expect, it } from 'vitest';

import { buildShiftCommandReply } from '../build-shift-command-reply.util';
import { buildShift, ictInstant } from './attendance-fixtures';

describe('buildShiftCommandReply', () => {
  it('confirms an on-time check-in with its ICT time', () => {
    const shift = buildShift({
      templateCode: 'TC-TT-C',
      status: 'IN_PROGRESS',
      checkInAt: ictInstant('14:00').toISOString(),
      checkInLateMinutes: null,
    });

    expect(buildShiftCommandReply({ action: 'checkin', shift })).toBe(
      'Đã check-in ca TC-TT-C lúc 14:00.',
    );
  });

  it('adds the late minutes to a late check-in', () => {
    const shift = buildShift({
      templateCode: 'TC-TT-C',
      status: 'IN_PROGRESS',
      checkInAt: ictInstant('14:11').toISOString(),
      checkInLateMinutes: 11,
    });

    expect(buildShiftCommandReply({ action: 'checkin', shift })).toBe(
      'Đã check-in ca TC-TT-C lúc 14:11. Bạn vào muộn 11 phút.',
    );
  });

  it('confirms a check-out with the paid hours', () => {
    const shift = buildShift({
      templateCode: 'TC-TT-C',
      status: 'COMPLETED',
      checkInAt: ictInstant('14:11').toISOString(),
      checkOutAt: ictInstant('19:00').toISOString(),
      workingMinutes: 300,
    });

    expect(buildShiftCommandReply({ action: 'checkout', shift })).toBe(
      'Đã check-out ca TC-TT-C lúc 19:00. Giờ tính công: 5.00h.',
    );
  });

  it('names the shift by its row name when the code is missing', () => {
    const shift = buildShift({
      templateCode: null,
      name: 'Ca chiều',
      checkInAt: ictInstant('14:00').toISOString(),
    });

    expect(buildShiftCommandReply({ action: 'checkin', shift })).toBe(
      'Đã check-in ca Ca chiều lúc 14:00.',
    );
  });

  it('still confirms when the row carries no punch time', () => {
    expect(
      buildShiftCommandReply({
        action: 'checkout',
        shift: buildShift({ checkOutAt: null, workingMinutes: null }),
      }),
    ).toBe('Đã check-out ca SAE-TT-C.');
  });
});
