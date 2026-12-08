import { type ShiftRow } from '../../types/shift-row';
import { type ScheduleTemplate } from '../build-schedule-grid.util';
import { computeShiftInstants } from '../shift-instant.util';

// Week 49 of the design: Monday 30/11/2026 to Sunday 06/12/2026. "Now" is
// Thursday 03/12 14:20 ICT, during the Chiều shift.
export const WEEK_START = '2026-11-30';
export const THURSDAY = '2026-12-03';
export const FRIDAY = '2026-12-04';
export const SATURDAY = '2026-12-05';
export const SUNDAY = '2026-12-06';
export const NOW = new Date('2026-12-03T14:20:00+07:00');

export const ictInstant = (date: string, time: string): string =>
  new Date(`${date}T${time}:00+07:00`).toISOString();

const buildTemplate = (
  overrides: Partial<ScheduleTemplate> &
    Pick<ScheduleTemplate, 'id' | 'name' | 'code' | 'startTime' | 'endTime'>,
): ScheduleTemplate => ({
  dayKind: 'WEEKDAY',
  isActive: true,
  isRequired: true,
  headcount: 1,
  minHours: null,
  maxHours: null,
  allowedMemberIds: [],
  ...overrides,
});

export const DEM = buildTemplate({
  id: 'tpl-dem',
  name: 'Đêm',
  code: 'TC-TT-D',
  startTime: '00:00',
  endTime: '05:00',
});
export const DEM_THEM = buildTemplate({
  id: 'tpl-dem-them',
  name: 'Đêm (thêm)',
  code: 'TC-TT-D',
  startTime: '00:00',
  endTime: '05:00',
  isRequired: false,
  minHours: 2,
  maxHours: 4,
  allowedMemberIds: ['linh'],
});
export const CHIEU = buildTemplate({
  id: 'tpl-chieu',
  name: 'Chiều',
  code: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
});
export const TOI = buildTemplate({
  id: 'tpl-toi',
  name: 'Tối',
  code: 'TC-TT-T',
  startTime: '19:00',
  endTime: '24:00',
  headcount: 2,
});
export const WEEKEND_SANG_SOM = buildTemplate({
  id: 'tpl-we-sang-som',
  name: 'Sáng sớm',
  code: 'TC-CT-SS',
  dayKind: 'WEEKEND',
  startTime: '04:00',
  endTime: '08:00',
});
export const WEEKEND_TOI_MUON = buildTemplate({
  id: 'tpl-we-toi-muon',
  name: 'Tối muộn',
  code: 'TC-CT-TM',
  dayKind: 'WEEKEND',
  startTime: '20:00',
  endTime: '24:00',
});
export const OT_TEMPLATE = buildTemplate({
  id: 'tpl-ot-21',
  name: 'OT 21–24',
  code: 'TC-OT-21/24',
  dayKind: 'HOLIDAY_OT',
  startTime: '21:00',
  endTime: '24:00',
  isRequired: false,
});

export const TEMPLATES: ScheduleTemplate[] = [
  CHIEU,
  TOI,
  DEM_THEM,
  DEM,
  WEEKEND_SANG_SOM,
  WEEKEND_TOI_MUON,
  OT_TEMPLATE,
];

export const NAMES = new Map<string, string | null>([
  ['huong', 'Hương ND'],
  ['vy', 'Vy NMK'],
  ['linh', 'Linh LT1'],
  ['xuan', 'Xuân PNT'],
  ['huyen', 'Huyền NN1'],
]);

let nextRowNumber = 0;

export const buildScheduleRow = ({
  template,
  date,
  memberId = 'huong',
  startTime = template?.startTime ?? '00:00',
  endTime = template?.endTime ?? '03:00',
  ...overrides
}: {
  template: ScheduleTemplate | null;
  date: string;
  memberId?: string | null;
  startTime?: string;
  endTime?: string;
} & Partial<ShiftRow>): ShiftRow => {
  nextRowNumber += 1;

  return {
    id: `row-${nextRowNumber}`,
    name: `${template?.code ?? 'OT'} ${date}`,
    date,
    status: 'UPCOMING',
    memberId,
    shiftTemplateId: template?.id ?? null,
    templateCode: template?.code ?? 'OT',
    templateName: template?.name ?? 'OT',
    startTime,
    endTime,
    ...computeShiftInstants({ date, startTime, endTime }),
    source: 'FIXED',
    checkInAt: null,
    checkOutAt: null,
    checkInLateMinutes: null,
    needsCover: false,
    originShiftId: null,
    savedAt: null,
    cancelledAt: null,
    cancelledById: null,
    cancelledViaRequest: false,
    isLateCancel: false,
    previousStartTime: null,
    previousEndTime: null,
    cancelSeenAt: null,
    workingMinutes: null,
    rateMultiplier: null,
    handoverNote: null,
    cancelReason: null,
    cancelCategory: null,
    attendanceSource: null,
    requestId: null,
    isManuallyEdited: false,
    crispNotesConfirmed: false,
    autoClosedAt: null,
    ...overrides,
  };
};

// Sat 20–24, one seat. Vy's registration was split at 22:00, then she dropped
// her 20–22 piece. Case A: Linh holds 22–24. Case B: 22–24 is still open.
export const buildSplitLateSaturday = (rest: 'HELD' | 'OPEN'): ShiftRow[] => [
  buildScheduleRow({
    id: 'vy-root',
    template: WEEKEND_TOI_MUON,
    date: SATURDAY,
    memberId: 'vy',
    source: 'SELF',
    status: 'CANCELLED',
    endTime: '22:00',
    savedAt: ictInstant('2026-11-29', '10:00'),
    cancelledAt: ictInstant(THURSDAY, '13:40'),
    isLateCancel: true,
  }),
  rest === 'HELD'
    ? buildScheduleRow({
        id: 'linh-piece',
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        memberId: 'linh',
        source: 'TAKEOVER',
        startTime: '22:00',
        originShiftId: 'vy-root',
      })
    : buildScheduleRow({
        id: 'open-piece',
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        memberId: null,
        status: 'OPEN',
        source: null,
        startTime: '22:00',
        originShiftId: 'vy-root',
      }),
];
