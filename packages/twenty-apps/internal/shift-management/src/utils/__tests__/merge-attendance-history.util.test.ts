import { describe, expect, it } from 'vitest';

import { mergeAttendanceHistory } from '../merge-attendance-history.util';

const log = (
  id: string,
  entity: string,
  action: string,
  createdAt: string,
  actorMemberId: string | null = 'manager-1',
) => ({ id, entity, action, createdAt, actorMemberId });

describe('mergeAttendanceHistory', () => {
  it('shows one line for an approval that logged the shift and the request', () => {
    const merged = mergeAttendanceHistory([
      log(
        'request-log',
        'shiftRequest',
        'REQUEST_APPROVE',
        '2026-12-08T03:00:01.000Z',
      ),
      log('shift-log', 'shift', 'REQUEST_APPROVE', '2026-12-08T03:00:00.500Z'),
      log('check-in', 'shift', 'CHECK_IN', '2026-12-08T02:00:00.000Z', 'cs-1'),
    ]);

    expect(merged.map((entry) => entry.id)).toEqual([
      'check-in',
      'request-log',
    ]);
  });

  it('keeps two approvals of the same manager as two lines', () => {
    const merged = mergeAttendanceHistory([
      log('shift-1', 'shift', 'REQUEST_APPROVE', '2026-12-08T03:00:00.000Z'),
      log(
        'request-1',
        'shiftRequest',
        'REQUEST_APPROVE',
        '2026-12-08T03:00:00.100Z',
      ),
      log('shift-2', 'shift', 'REQUEST_APPROVE', '2026-12-08T03:00:20.000Z'),
      log(
        'request-2',
        'shiftRequest',
        'REQUEST_APPROVE',
        '2026-12-08T03:00:20.100Z',
      ),
    ]);

    expect(merged.map((entry) => entry.id)).toEqual(['request-1', 'request-2']);
  });

  it('keeps a shift log with no request twin, and a different actor apart', () => {
    const merged = mergeAttendanceHistory([
      log('shift-log', 'shift', 'REQUEST_APPROVE', '2026-12-08T03:00:00.000Z'),
      log(
        'request-log',
        'shiftRequest',
        'REQUEST_APPROVE',
        '2026-12-08T03:00:00.100Z',
        'manager-2',
      ),
    ]);

    expect(merged).toHaveLength(2);
  });
});
