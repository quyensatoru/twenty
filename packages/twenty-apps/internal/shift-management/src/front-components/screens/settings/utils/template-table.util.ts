import { type SettingsTemplate } from '../../../../types/settings-overview';
import { getScheduledMinutes } from '../../../../utils/shift-time.util';

export type TemplateGroupKind = 'WEEKDAY' | 'WEEKEND' | 'HOLIDAY_OT' | 'OTHER';

export type TemplateGroup = {
  kind: TemplateGroupKind;
  templates: SettingsTemplate[];
};

// Who may work a template, for the "CS cố định" column.
export type TemplateStaffing =
  | { kind: 'FIXED'; memberIds: string[] }
  | { kind: 'ALLOWED'; memberIds: string[] }
  | { kind: 'UNASSIGNED' }
  | { kind: 'FREE' };

export type HolidayOtSummary = {
  count: number;
  hoursEach: number | null;
  firstWindow: string;
  lastWindow: string;
  firstCode: string;
  lastCode: string;
};

const GROUP_ORDER: TemplateGroupKind[] = [
  'WEEKDAY',
  'WEEKEND',
  'HOLIDAY_OT',
  'OTHER',
];

const readGroupKind = (dayKind: string | null): TemplateGroupKind =>
  dayKind === 'WEEKDAY' || dayKind === 'WEEKEND' || dayKind === 'HOLIDAY_OT'
    ? dayKind
    : 'OTHER';

// Switched-off templates sink to the end of their group; the main template
// sorts before its optional twin on the same hours (Đêm before Đêm (thêm)).
const compareTemplates = (
  left: SettingsTemplate,
  right: SettingsTemplate,
): number =>
  Number(right.isActive) - Number(left.isActive) ||
  left.startTime.localeCompare(right.startTime) ||
  Number(right.isRequired) - Number(left.isRequired) ||
  left.name.localeCompare(right.name);

export const groupTemplates = (
  templates: SettingsTemplate[],
): TemplateGroup[] =>
  GROUP_ORDER.map((kind) => ({
    kind,
    templates: templates
      .filter((template) => readGroupKind(template.dayKind) === kind)
      .sort(compareTemplates),
  })).filter((group) => group.templates.length > 0);

const getTemplateLengthHours = (template: SettingsTemplate): number =>
  getScheduledMinutes(template.startTime, template.endTime) / 60;

export const formatTemplateTime = (template: SettingsTemplate): string =>
  `${template.startTime} – ${template.endTime}`;

export const formatTemplateHours = (template: SettingsTemplate): string =>
  template.minHours !== null && template.maxHours !== null
    ? `${template.minHours} – ${template.maxHours}h`
    : `${getTemplateLengthHours(template)}h`;

export const formatTemplateHeadcount = (template: SettingsTemplate): string =>
  template.isRequired
    ? String(template.headcount)
    : `0 – ${template.headcount}`;

// '05:00'-'09:00' -> '05–09'; minutes are kept only when there are some.
export const formatShortWindow = (template: SettingsTemplate): string => {
  const shorten = (time: string) =>
    time.endsWith(':00') ? time.slice(0, 2) : time;

  return `${shorten(template.startTime)}–${shorten(template.endTime)}`;
};

export const describeTemplateStaffing = (
  template: SettingsTemplate,
): TemplateStaffing => {
  if (template.dayKind === 'WEEKDAY' && template.fixedMemberIds.length > 0) {
    return { kind: 'FIXED', memberIds: template.fixedMemberIds };
  }

  if (template.allowedMemberIds.length > 0) {
    return { kind: 'ALLOWED', memberIds: template.allowedMemberIds };
  }

  return template.dayKind === 'WEEKDAY' && template.isRequired
    ? { kind: 'UNASSIGNED' }
    : { kind: 'FREE' };
};

// The eight 3-hour holiday templates read as one line, as in the design.
export const summarizeHolidayOt = (
  templates: SettingsTemplate[],
): HolidayOtSummary | null => {
  const active = templates
    .filter((template) => template.isActive)
    .sort(compareTemplates);

  if (active.length === 0) {
    return null;
  }

  const first = active[0];
  const last = active[active.length - 1];
  const lengths = new Set(active.map(getTemplateLengthHours));

  return {
    count: active.length,
    hoursEach: lengths.size === 1 ? getTemplateLengthHours(first) : null,
    firstWindow: formatShortWindow(first),
    lastWindow: formatShortWindow(last),
    firstCode: first.code,
    lastCode: last.code,
  };
};

// The variable-length optional templates (Đêm (thêm)) the Rules list shows.
export const listExtraNightTemplates = (
  templates: SettingsTemplate[],
): SettingsTemplate[] =>
  templates
    .filter(
      (template) =>
        template.isActive &&
        !template.isRequired &&
        template.minHours !== null &&
        template.maxHours !== null,
    )
    .sort(compareTemplates);

const WEEKEND_DAYS_PER_WEEK = 2;

// Seats the team must fill each weekend: required weekend templates times
// their headcount, on Saturday and Sunday.
export const countWeeklyWeekendShifts = (
  templates: SettingsTemplate[],
): number =>
  templates
    .filter(
      (template) =>
        template.isActive &&
        template.isRequired &&
        template.dayKind === 'WEEKEND',
    )
    .reduce((total, template) => total + template.headcount, 0) *
  WEEKEND_DAYS_PER_WEEK;
