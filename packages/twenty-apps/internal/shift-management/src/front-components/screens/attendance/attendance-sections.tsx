import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';
import {
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconPlus,
} from 'twenty-ui/icon';

import {
  type AttendanceOverview,
  type AttendancePendingFix,
} from '../../../types/attendance-overview';
import { type ScheduleOnDutyEntry } from '../../../types/schedule-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import {
  ATTENDANCE_FILTERS,
  type AttendanceFilter,
} from '../../../utils/filter-attendance-rows.util';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { ShiftSegmentedControl } from '../../components/shift-segmented-control';
import { ShiftSelect } from '../../components/shift-select';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_CARD_STYLE, MyShiftChip } from '../my-shift/my-shift-layout';
import {
  formatCompactWindow,
  formatIctClock,
} from '../my-shift/utils/my-shift-view.util';
import { readDayHeading } from '../register/register-labels';
import { getIsoWeekNumber } from '../register/utils/registration-status.util';
import {
  readAttendanceChip,
  readAttendanceFilterLabel,
  readAttendanceSourceLabel,
  readWorkingText,
} from './attendance-labels';
import {
  formatPunchTime,
  readAttendanceWorkingState,
} from './utils/attendance-view.util';

export const ALL_OPTION = 'all';

type AttendanceToolbarProps = {
  fromDate: string;
  toDate: string;
  canManage: boolean;
  isBusy: boolean;
  onStep: (weeks: number) => void;
  onCurrent: () => void;
  onExport: () => void;
  onAddManual: () => void;
  // The download link of the last export, shown next to its button.
  download: ReactNode;
};

export const AttendanceToolbar = ({
  fromDate,
  toDate,
  canManage,
  isBusy,
  onStep,
  onCurrent,
  onExport,
  onAddManual,
  download,
}: AttendanceToolbarProps) => (
  <div
    style={{ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 12 }}
  >
    <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>
      {t('Attendance')}
    </h1>
    <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 14 }}>
      {`${t('Week {weekNumber}', { weekNumber: getIsoWeekNumber(fromDate) })} · ${formatDayMonth(fromDate)} – ${formatDayMonth(toDate)}`}
    </span>
    <div style={{ display: 'flex', gap: 4 }}>
      <ShiftButton
        ariaLabel={t('Previous week')}
        startIcon={<IconChevronLeft size={14} />}
        onClick={() => onStep(-1)}
      />
      <ShiftButton onClick={onCurrent}>{t('This week')}</ShiftButton>
      <ShiftButton
        ariaLabel={t('Next week')}
        startIcon={<IconChevronRight size={14} />}
        onClick={() => onStep(1)}
      />
    </div>
    <div style={{ flex: 1 }} />
    {canManage ? (
      <div
        key="manage"
        style={{ alignItems: 'center', display: 'flex', gap: 8 }}
      >
        {download}
        <ShiftButton
          isDisabled={isBusy}
          startIcon={<IconDownload size={14} />}
          onClick={onExport}
        >
          {t('Export CSV')}
        </ShiftButton>
        <ShiftButton
          variant="primary"
          isDisabled={isBusy}
          startIcon={<IconPlus size={14} />}
          onClick={onAddManual}
        >
          {t('Add a manual record')}
        </ShiftButton>
      </div>
    ) : null}
  </div>
);

type OnDutyStripProps = {
  now: string;
  onDuty: ScheduleOnDutyEntry[];
  nextShifts: ScheduleOnDutyEntry[];
};

export const AttendanceOnDutyStrip = ({
  now,
  onDuty,
  nextShifts,
}: OnDutyStripProps) => (
  <div
    style={{
      alignItems: 'center',
      background: SHIFT_TOKENS.backgroundBlue,
      border: `1px solid ${SHIFT_TOKENS.accentSoft}`,
      borderRadius: SHIFT_TOKENS.radius,
      display: 'flex',
      flexWrap: 'wrap',
      gap: 16,
      padding: '10px 14px',
    }}
  >
    <span
      style={{
        color: SHIFT_TOKENS.accent,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: 0.4,
        textTransform: 'uppercase',
      }}
    >
      {t('On duty · {time}', { time: formatIctClock(now) })}
    </span>
    {onDuty.length === 0 ? (
      <span key="nobody" style={{ color: SHIFT_TOKENS.textSecondary }}>
        {t('Nobody is on duty right now.')}
      </span>
    ) : (
      onDuty.map((entry) => (
        <span
          key={entry.shiftId}
          style={{ alignItems: 'center', display: 'inline-flex', gap: 8 }}
        >
          <ShiftAvatar
            name={entry.memberName ?? '?'}
            seed={entry.memberId ?? entry.shiftId}
          />
          <span style={{ fontWeight: 600 }}>{entry.memberName ?? '—'}</span>
          <span style={{ color: SHIFT_TOKENS.textSecondary }}>
            {entry.checkInAt === null
              ? `${entry.templateName ?? ''} ${entry.startTime ?? ''}–${entry.endTime ?? ''}`
              : t('{shift} · in {time}', {
                  shift: `${entry.templateName ?? ''} ${entry.startTime ?? ''}–${entry.endTime ?? ''}`,
                  time: formatIctClock(entry.checkInAt),
                })}
          </span>
          {entry.lateMinutes === null ? null : (
            <MyShiftChip
              key="late"
              tone="orange"
              hasDot={false}
              label={t('Late {minutes} min', { minutes: entry.lateMinutes })}
            />
          )}
        </span>
      ))
    )}
    <div style={{ flex: 1 }} />
    {nextShifts.length === 0 ? null : (
      <span key="next" style={{ color: SHIFT_TOKENS.textSecondary }}>
        {t('Next shift {time}:', {
          time:
            nextShifts[0].startsAt === null
              ? (nextShifts[0].startTime ?? '')
              : formatIctClock(nextShifts[0].startsAt),
        })}{' '}
        <span style={{ color: SHIFT_TOKENS.textPrimary, fontWeight: 600 }}>
          {nextShifts.map((entry) => entry.memberName ?? '—').join(', ')}
        </span>
      </span>
    )}
  </div>
);

type AttendanceFiltersProps = {
  overview: AttendanceOverview;
  memberFilter: string;
  templateFilter: string;
  onFilter: (filter: AttendanceFilter) => void;
  onMemberFilter: (memberId: string) => void;
  onTemplateFilter: (templateId: string) => void;
};

export const AttendanceFilters = ({
  overview,
  memberFilter,
  templateFilter,
  onFilter,
  onMemberFilter,
  onTemplateFilter,
}: AttendanceFiltersProps) => (
  <div
    style={{ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 8 }}
  >
    <ShiftSegmentedControl
      ariaLabel={t('Filter attendance')}
      value={overview.filter}
      options={ATTENDANCE_FILTERS.map((filter) => ({
        value: filter,
        label: readAttendanceFilterLabel(filter),
        count: overview.counts[filter],
      }))}
      onChange={onFilter}
    />
    <div style={{ flex: 1 }} />
    <div style={{ width: 180 }}>
      <ShiftSelect
        ariaLabel={t('Filter by CS')}
        value={memberFilter}
        options={[
          { value: ALL_OPTION, label: t('CS: all') },
          ...overview.members.map((member) => ({
            value: member.memberId,
            label: member.memberName ?? member.memberId,
          })),
        ]}
        onChange={onMemberFilter}
      />
    </div>
    <div style={{ width: 200 }}>
      <ShiftSelect
        ariaLabel={t('Filter by shift')}
        value={templateFilter}
        options={[
          { value: ALL_OPTION, label: t('Shift: all') },
          ...overview.templates.map((template) => ({
            value: template.id,
            label: `${template.name} ${formatCompactWindow(template.startTime, template.endTime)}`,
          })),
        ]}
        onChange={onTemplateFilter}
      />
    </div>
  </div>
);

const HEAD_CELL_STYLE = {
  borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
  color: SHIFT_TOKENS.textTertiary,
  fontSize: 11,
  fontWeight: 600,
  padding: '8px 10px',
  textAlign: 'left',
  whiteSpace: 'nowrap',
} as const;

const BODY_CELL_STYLE = {
  borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
  padding: '8px 10px',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
} as const;

const MONO_STYLE = {
  fontFamily: 'ui-monospace, Menlo, monospace',
  fontSize: 12,
} as const;

type AttendanceTableProps = {
  overview: AttendanceOverview;
  visibleCount: number;
  selectedShiftId: string | null;
  onSelect: (shiftId: string) => void;
  onShowMore: () => void;
};

export const AttendanceTable = ({
  overview,
  visibleCount,
  selectedShiftId,
  onSelect,
  onShowMore,
}: AttendanceTableProps) => {
  const fixByShiftId = new Map<string, AttendancePendingFix>(
    overview.pendingFixes.map((fix) => [fix.shiftId, fix]),
  );
  const rows = overview.rows.slice(0, visibleCount);

  return (
    <div style={{ ...MY_SHIFT_CARD_STYLE, overflowX: 'auto' }}>
      <table
        style={{
          borderCollapse: 'collapse',
          fontSize: 13,
          minWidth: 760,
          width: '100%',
        }}
      >
        <thead>
          <tr>
            <th style={HEAD_CELL_STYLE}>{t('Date')}</th>
            <th style={HEAD_CELL_STYLE}>{t('Shift')}</th>
            <th style={HEAD_CELL_STYLE}>CS</th>
            <th style={HEAD_CELL_STYLE}>{t('Check-in')}</th>
            <th style={HEAD_CELL_STYLE}>{t('Check-out')}</th>
            <th style={HEAD_CELL_STYLE}>{t('Counted hours')}</th>
            <th style={HEAD_CELL_STYLE}>{t('Status')}</th>
            <th style={HEAD_CELL_STYLE}>{t('Source')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const hasFix = fixByShiftId.has(row.id);
            const chip = readAttendanceChip(row, hasFix);
            const isSelected = row.id === selectedShiftId;
            const isMissing = row.status === 'AUTO_CLOSED';

            return (
              <tr
                key={row.id}
                onClick={() => onSelect(row.id)}
                style={{
                  background: isSelected
                    ? SHIFT_TOKENS.backgroundBlue
                    : 'transparent',
                  boxShadow: isSelected
                    ? `inset 3px 0 0 ${SHIFT_TOKENS.accent}`
                    : 'none',
                  cursor: 'pointer',
                }}
              >
                <td style={BODY_CELL_STYLE}>{readDayHeading(row.date)}</td>
                <td style={BODY_CELL_STYLE}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span>
                      {`${row.templateName ?? row.templateCode ?? ''} ${formatCompactWindow(row.startTime, row.endTime)}`}
                    </span>
                    <span
                      style={{
                        ...MONO_STYLE,
                        color: SHIFT_TOKENS.textTertiary,
                      }}
                    >
                      {row.templateCode ?? ''}
                    </span>
                  </div>
                </td>
                <td style={BODY_CELL_STYLE}>
                  <span
                    style={{
                      alignItems: 'center',
                      display: 'inline-flex',
                      gap: 6,
                    }}
                  >
                    <ShiftAvatar
                      name={row.memberName ?? '?'}
                      seed={row.memberId ?? row.id}
                    />
                    {row.memberName ?? '—'}
                  </span>
                </td>
                <td
                  style={{
                    ...BODY_CELL_STYLE,
                    ...MONO_STYLE,
                    color:
                      row.checkInLateMinutes === null
                        ? SHIFT_TOKENS.textPrimary
                        : SHIFT_TOKENS.orange,
                  }}
                >
                  {row.checkInAt === null
                    ? '—'
                    : formatPunchTime(row.checkInAt, row.date)}
                </td>
                <td
                  style={{
                    ...BODY_CELL_STYLE,
                    ...MONO_STYLE,
                    color: isMissing
                      ? SHIFT_TOKENS.redText
                      : SHIFT_TOKENS.textPrimary,
                  }}
                >
                  {row.checkOutAt !== null
                    ? formatPunchTime(row.checkOutAt, row.date)
                    : isMissing
                      ? t('none')
                      : '—'}
                </td>
                <td style={BODY_CELL_STYLE}>
                  {readWorkingText(readAttendanceWorkingState(row, hasFix))}
                </td>
                <td style={BODY_CELL_STYLE}>
                  <MyShiftChip label={chip.label} tone={chip.tone} />
                </td>
                <td
                  style={{
                    ...BODY_CELL_STYLE,
                    color: SHIFT_TOKENS.textSecondary,
                  }}
                >
                  {readAttendanceSourceLabel(row)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {overview.rows.length === 0 ? (
        <span
          key="empty"
          style={{
            color: SHIFT_TOKENS.textSecondary,
            padding: 16,
            textAlign: 'center',
          }}
        >
          {t('No attendance in this range.')}
        </span>
      ) : (
        <div
          key="footer"
          style={{
            alignItems: 'center',
            color: SHIFT_TOKENS.textSecondary,
            display: 'flex',
            fontSize: 12,
            gap: 8,
            justifyContent: 'center',
            padding: 10,
          }}
        >
          {t('Showing {shown} / {total} records', {
            shown: rows.length,
            total: overview.rows.length,
          })}
          {rows.length < overview.rows.length ? (
            <ShiftButton key="more" variant="ghost" onClick={onShowMore}>
              {t('Load more')}
            </ShiftButton>
          ) : null}
        </div>
      )}
    </div>
  );
};
