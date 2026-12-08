import { type ShiftRequestRow } from '../../types/shift-request-row';
import { type ShiftRow } from '../../types/shift-row';
import { computeShiftInstants } from '../shift-instant.util';
import { buildShift } from './attendance-fixtures';

// Wednesday 09/12/2026 10:00 ICT: every shift below is still ahead.
export const REQUEST_NOW = new Date('2026-12-09T10:00:00+07:00');
export const THURSDAY = '2026-12-10';
export const SUNDAY = '2026-12-13';

export const buildSegmentRow = ({
  date = THURSDAY,
  startTime = '19:00',
  endTime = '24:00',
  ...overrides
}: Partial<ShiftRow> & {
  date?: string;
  startTime?: string;
  endTime?: string;
} = {}): ShiftRow =>
  buildShift({
    id: 'shift-evening',
    name: 'TC-TT-T',
    date,
    templateCode: 'TC-TT-T',
    templateName: 'Tối',
    startTime,
    endTime,
    ...computeShiftInstants({ date, startTime, endTime }),
    shiftTemplateId: 'template-evening',
    memberId: 'member-requester',
    source: 'FIXED',
    ...overrides,
  });

export const buildRequest = (
  overrides: Partial<ShiftRequestRow> = {},
): ShiftRequestRow => ({
  id: 'request-1',
  requestType: 'LEAVE',
  status: 'OPEN_FOR_COVER',
  requesterId: 'member-requester',
  shiftId: 'shift-evening',
  parentRequestId: null,
  coverMode: 'OPEN_TEAM',
  substituteMemberId: null,
  segmentStartTime: null,
  segmentEndTime: null,
  swapShiftId: null,
  proposedCheckInAt: null,
  proposedCheckOutAt: null,
  reason: 'Ốm',
  warnings: [],
  reviewerId: null,
  reviewedAt: null,
  reviewNote: null,
  createdAt: '2026-12-08T03:00:00.000Z',
  ...overrides,
});

// Renders a message the way the front does, through a locale catalog.
export const renderMessage = (
  catalog: Record<string, unknown>,
  {
    message,
    values = {},
  }: { message: string; values?: Record<string, string | number> },
): string => {
  const entry = catalog[message];

  return (
    typeof entry === 'string' && entry.length > 0 ? entry : message
  ).replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name]));
};
