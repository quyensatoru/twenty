import { type RegistrationShiftRow } from '../../types/registration-shift-row';
import { type ShiftSettings } from '../../types/shift-settings';
import { type RegistrationTemplate } from '../registration-rows.util';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import { computeShiftInstants } from '../shift-instant.util';

// Week of Monday 30/11/2026: Saturday is 05/12, Sunday 06/12.
export const WEEK_START = '2026-11-30';
export const WEEKDAY_DATES = [
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
];
export const SATURDAY = '2026-12-05';
export const SUNDAY = '2026-12-06';

export const SETTINGS: ShiftSettings = mergeShiftSettings(null);

const buildTemplate = (
  overrides: Partial<RegistrationTemplate> &
    Pick<RegistrationTemplate, 'id' | 'name' | 'startTime' | 'endTime'>,
): RegistrationTemplate => ({
  code: 'TC',
  dayKind: 'WEEKDAY',
  headcount: 1,
  allowedMemberIds: [],
  minHours: null,
  maxHours: null,
  ...overrides,
});

export const CHIEU = buildTemplate({
  id: 'tpl-chieu',
  name: 'Chiều',
  code: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
});
export const SANG_SOM = buildTemplate({
  id: 'tpl-sang-som',
  name: 'Sáng sớm',
  code: 'TC-TT-SS',
  startTime: '05:00',
  endTime: '09:00',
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
  allowedMemberIds: ['member-1'],
  minHours: 2,
  maxHours: 4,
});
export const WEEKEND_TOI_MUON = buildTemplate({
  id: 'tpl-we-toi-muon',
  name: 'Tối muộn',
  code: 'TC-CT-TM',
  dayKind: 'WEEKEND',
  startTime: '20:00',
  endTime: '24:00',
});
export const WEEKEND_CHIEU = buildTemplate({
  id: 'tpl-we-chieu',
  name: 'Chiều cuối tuần',
  code: 'TC-CT-C',
  dayKind: 'WEEKEND',
  startTime: '12:00',
  endTime: '16:00',
});
export const WEEKEND_TOI = buildTemplate({
  id: 'tpl-we-toi',
  name: 'Tối cuối tuần',
  code: 'TC-CT-T',
  dayKind: 'WEEKEND',
  startTime: '16:00',
  endTime: '20:00',
});
export const WEEKEND_SANG = buildTemplate({
  id: 'tpl-we-sang',
  name: 'Sáng cuối tuần',
  code: 'TC-CT-S',
  dayKind: 'WEEKEND',
  startTime: '08:00',
  endTime: '12:00',
});
export const OT = buildTemplate({
  id: 'tpl-ot',
  name: 'OT',
  code: 'TC-OT-0/3',
  dayKind: 'HOLIDAY_OT',
  startTime: '00:00',
  endTime: '03:00',
});

export const ALL_TEMPLATES: RegistrationTemplate[] = [
  CHIEU,
  SANG_SOM,
  DEM,
  DEM_THEM,
  WEEKEND_TOI_MUON,
  WEEKEND_CHIEU,
  WEEKEND_TOI,
  WEEKEND_SANG,
  OT,
];

let nextRowNumber = 0;

export const buildRow = ({
  template,
  date,
  memberId = 'member-1',
  source = 'SELF',
  status = 'UPCOMING',
  endTime = template.endTime,
}: {
  template: RegistrationTemplate;
  date: string;
  memberId?: string | null;
  source?: string;
  status?: string;
  endTime?: string;
}): RegistrationShiftRow => {
  nextRowNumber += 1;

  return {
    id: `row-${nextRowNumber}`,
    date,
    status,
    memberId,
    shiftTemplateId: template.id,
    templateCode: template.code,
    templateName: template.name,
    startTime: template.startTime,
    endTime,
    ...computeShiftInstants({
      date,
      startTime: template.startTime,
      endTime,
    }),
    source,
    savedAt: null,
    previousStartTime: null,
    previousEndTime: null,
    isLateCancel: false,
    originShiftId: null,
    cancelledAt: null,
    cancelledViaRequest: false,
  };
};

// Five Chiều rows Monday to Friday (25h), the fixed week of a CS.
export const buildFixedWeek = (memberId = 'member-1'): RegistrationShiftRow[] =>
  WEEKDAY_DATES.map((date) =>
    buildRow({ template: CHIEU, date, memberId, source: 'FIXED' }),
  );

export const toDesired = (
  rows: RegistrationShiftRow[],
): { templateId: string; date: string; hours?: number }[] =>
  rows.map((row) => ({
    templateId: row.shiftTemplateId ?? '',
    date: row.date,
  }));
