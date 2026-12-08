// Spec 3.1, the starting rota. Codes follow the old SAE system so the
// Mattermost `!shift` command keeps working. The extra night template shares
// TC-TT-D with the main one on purpose: a member working it checks in with the
// same code.
export type DefaultTemplate = {
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  dayKind: 'WEEKDAY' | 'WEEKEND' | 'HOLIDAY_OT';
  headcount: number;
  isRequired: boolean;
  minHours: number | null;
  maxHours: number | null;
  color: string;
};

const WEEKDAY_COLOR = '#3b82f6';
const WEEKEND_COLOR = '#14b8a6';
const HOLIDAY_OT_COLOR = '#f97316';

const buildWeekdayTemplate = (
  overrides: Pick<DefaultTemplate, 'name' | 'code' | 'startTime' | 'endTime'> &
    Partial<DefaultTemplate>,
): DefaultTemplate => ({
  dayKind: 'WEEKDAY',
  headcount: 1,
  isRequired: true,
  minHours: null,
  maxHours: null,
  color: WEEKDAY_COLOR,
  ...overrides,
});

const buildWeekendTemplate = (
  overrides: Pick<DefaultTemplate, 'name' | 'code' | 'startTime' | 'endTime'>,
): DefaultTemplate => ({
  dayKind: 'WEEKEND',
  headcount: 1,
  isRequired: true,
  minHours: null,
  maxHours: null,
  color: WEEKEND_COLOR,
  ...overrides,
});

const WEEKDAY_TEMPLATES: DefaultTemplate[] = [
  buildWeekdayTemplate({
    name: 'Đêm',
    code: 'TC-TT-D',
    startTime: '00:00',
    endTime: '05:00',
  }),
  buildWeekdayTemplate({
    name: 'Đêm (thêm)',
    code: 'TC-TT-D',
    startTime: '00:00',
    endTime: '05:00',
    isRequired: false,
    minHours: 2,
    maxHours: 4,
  }),
  buildWeekdayTemplate({
    name: 'Sáng sớm',
    code: 'TC-TT-SS',
    startTime: '05:00',
    endTime: '09:00',
  }),
  buildWeekdayTemplate({
    name: 'Sáng',
    code: 'TC-TT-TR',
    startTime: '09:00',
    endTime: '14:00',
  }),
  buildWeekdayTemplate({
    name: 'Chiều',
    code: 'TC-TT-C',
    startTime: '14:00',
    endTime: '19:00',
  }),
  buildWeekdayTemplate({
    name: 'Tối',
    code: 'TC-TT-T',
    startTime: '19:00',
    endTime: '24:00',
    headcount: 2,
  }),
];

const WEEKEND_TEMPLATES: DefaultTemplate[] = [
  buildWeekendTemplate({
    name: 'Đêm',
    code: 'TC-CT-D',
    startTime: '00:00',
    endTime: '04:00',
  }),
  buildWeekendTemplate({
    name: 'Sáng sớm',
    code: 'TC-CT-SS',
    startTime: '04:00',
    endTime: '08:00',
  }),
  buildWeekendTemplate({
    name: 'Sáng',
    code: 'TC-CT-S',
    startTime: '08:00',
    endTime: '12:00',
  }),
  buildWeekendTemplate({
    name: 'Chiều',
    code: 'TC-CT-C',
    startTime: '12:00',
    endTime: '16:00',
  }),
  buildWeekendTemplate({
    name: 'Tối',
    code: 'TC-CT-T',
    startTime: '16:00',
    endTime: '20:00',
  }),
  buildWeekendTemplate({
    name: 'Tối muộn',
    code: 'TC-CT-TM',
    startTime: '20:00',
    endTime: '24:00',
  }),
];

const OT_SLOT_HOURS = 3;

// Eight 3-hour slots, 00-03 to 21-24. Nobody has to cover them, and the spec
// gives no headcount, so one person per slot.
const HOLIDAY_OT_TEMPLATES: DefaultTemplate[] = Array.from(
  { length: 24 / OT_SLOT_HOURS },
  (_, slotIndex) => {
    const startHour = slotIndex * OT_SLOT_HOURS;
    const endHour = startHour + OT_SLOT_HOURS;
    const formatHour = (hour: number) => String(hour).padStart(2, '0');

    return {
      name: `OT ${formatHour(startHour)}–${formatHour(endHour)}`,
      code: `TC-OT-${startHour}/${endHour}`,
      startTime: `${formatHour(startHour)}:00`,
      endTime: `${formatHour(endHour)}:00`,
      dayKind: 'HOLIDAY_OT',
      headcount: 1,
      isRequired: false,
      minHours: null,
      maxHours: null,
      color: HOLIDAY_OT_COLOR,
    };
  },
);

export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  ...WEEKDAY_TEMPLATES,
  ...WEEKEND_TEMPLATES,
  ...HOLIDAY_OT_TEMPLATES,
];
