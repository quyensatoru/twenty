import { type ShiftRow } from '../../types/shift-row';
import { type ShiftSettings } from '../../types/shift-settings';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import { computeShiftInstants } from '../shift-instant.util';

export const SETTINGS: ShiftSettings = mergeShiftSettings(null);

// A Tuesday: the afternoon shift runs 14:00-19:00 ICT.
export const SHIFT_DATE = '2026-12-08';
// The night shift of the next day starts 00:00 ICT, so it opens the evening before.
export const NIGHT_SHIFT_DATE = '2026-12-09';

// An explicit +07:00 wall-clock instant, so no test depends on the machine zone.
export const ictInstant = (time: string, date: string = SHIFT_DATE): Date =>
  new Date(`${date}T${time}:00+07:00`);

export const buildShift = (overrides: Partial<ShiftRow> = {}): ShiftRow => ({
  id: 'shift-1',
  name: 'SAE-TT-C',
  date: SHIFT_DATE,
  status: 'UPCOMING',
  templateCode: 'SAE-TT-C',
  templateName: 'Ca chiều',
  startTime: '14:00',
  endTime: '19:00',
  checkInAt: null,
  checkOutAt: null,
  checkInLateMinutes: null,
  workingMinutes: null,
  rateMultiplier: null,
  handoverNote: null,
  cancelReason: null,
  cancelCategory: null,
  cancelledAt: null,
  memberId: 'member-1',
  shiftTemplateId: 'template-1',
  ...computeShiftInstants({
    date: SHIFT_DATE,
    startTime: '14:00',
    endTime: '19:00',
  }),
  source: 'FIXED',
  attendanceSource: null,
  needsCover: false,
  requestId: null,
  originShiftId: null,
  savedAt: null,
  cancelledById: null,
  cancelledViaRequest: false,
  isLateCancel: false,
  previousStartTime: null,
  previousEndTime: null,
  cancelSeenAt: null,
  isManuallyEdited: false,
  crispNotesConfirmed: false,
  autoClosedAt: null,
  ...overrides,
});

export const buildNightShift = (overrides: Partial<ShiftRow> = {}): ShiftRow =>
  buildShift({
    date: NIGHT_SHIFT_DATE,
    templateCode: 'SAE-TT-D',
    templateName: 'Đêm',
    startTime: '00:00',
    endTime: '05:00',
    ...computeShiftInstants({
      date: NIGHT_SHIFT_DATE,
      startTime: '00:00',
      endTime: '05:00',
    }),
    ...overrides,
  });
