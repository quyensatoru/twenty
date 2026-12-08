import { t } from 'twenty-sdk/front-component';

import { type ScheduleOverview } from '../../../types/schedule-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { addDaysToIsoDate } from '../../../utils/shift-calendar.util';
import { getTodayIct } from '../../../utils/shift-time.util';
import { ShiftAvatar } from '../../components/shift-avatar';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readWeekdayLabel } from '../register/register-labels';
import { getIsoWeekNumber } from '../register/utils/registration-status.util';
import {
  SCHEDULE_CARD_STYLE,
  SCHEDULE_LABEL_STYLE,
  ScheduleLinkButton,
  ScheduleProgressBar,
} from './schedule-layout';
import {
  formatDayMonthTime,
  formatIctTime,
  percentOf,
} from './utils/schedule-view.util';

const LAST_DAY_OFFSET = 6;

const CARD_STYLE = { ...SCHEDULE_CARD_STYLE, gap: 6, padding: '14px 16px' };

const Figure = ({
  value,
  note,
  isAlert = false,
}: {
  value: string;
  note: string;
  isAlert?: boolean;
}) => (
  <div
    style={{
      alignItems: 'baseline',
      display: 'flex',
      flexWrap: 'wrap',
      gap: 6,
    }}
  >
    <span style={{ fontSize: 22, fontWeight: 600 }}>{value}</span>
    <span
      style={{
        color: isAlert ? SHIFT_TOKENS.redText : SHIFT_TOKENS.textSecondary,
        fontSize: 12,
        fontWeight: isAlert ? 500 : 400,
      }}
    >
      {note}
    </span>
  </div>
);

const OnDutyCard = ({ overview }: { overview: ScheduleOverview }) => {
  const [first, ...others] = overview.onDuty;
  const next = overview.nextShift;

  if (first === undefined) {
    return (
      <div style={CARD_STYLE}>
        <span style={SCHEDULE_LABEL_STYLE}>{t('On duty')}</span>
        <span style={{ fontSize: 15, fontWeight: 600 }}>
          {t('Nobody right now')}
        </span>
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {next === null
            ? t('No shift coming up')
            : t('Next: {name}, {template} at {time} {date}', {
                name: next.memberName ?? '?',
                template: next.templateName ?? '',
                time: next.startTime ?? '',
                date:
                  next.startsAt === null
                    ? ''
                    : formatDayMonth(getTodayIct(new Date(next.startsAt))),
              })}
        </span>
      </div>
    );
  }

  const window = `${first.templateName ?? ''} ${first.startTime ?? ''}–${first.endTime ?? ''}`;
  const checkIn = formatIctTime(first.checkInAt);

  return (
    <div style={CARD_STYLE}>
      <span style={SCHEDULE_LABEL_STYLE}>{t('On duty')}</span>
      <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
        <ShiftAvatar
          name={first.memberName ?? '?'}
          seed={first.memberId ?? first.shiftId}
        />
        <span style={{ fontSize: 15, fontWeight: 600 }}>
          {first.memberName ?? '?'}
        </span>
        {others.length > 0 ? (
          <span
            key="others"
            style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
          >
            {t('+{count} more', { count: others.length })}
          </span>
        ) : null}
      </div>
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {checkIn === null
          ? `${window} · ${t('Not checked in')}`
          : `${window} · ${t('in {time}', { time: checkIn })}`}
        {(first.lateMinutes ?? 0) > 0 ? (
          <span
            key="late"
            style={{
              color: 'var(--t-tag-text-orange, #8f4300)',
              fontWeight: 600,
            }}
          >
            {` ${t('(late {minutes} min)', { minutes: first.lateMinutes ?? 0 })}`}
          </span>
        ) : null}
      </span>
    </div>
  );
};

type ScheduleSummaryCardsProps = {
  overview: ScheduleOverview;
  onOpenAttendance: (() => void) | null;
};

export const ScheduleSummaryCards = ({
  overview,
  onOpenAttendance,
}: ScheduleSummaryCardsProps) => {
  const { coverage, incidents, registration } = overview;
  const missingSeats = Math.max(
    0,
    coverage.requiredSlots - coverage.filledSlots,
  );
  const deadline = new Date(registration.deadline);
  const incidentParts = [
    t('{count} late', { count: incidents.late }),
    t('{count} forgot check-out', { count: incidents.forgotCheckOut }),
    ...(incidents.absent > 0
      ? [t('{count} no-show', { count: incidents.absent })]
      : []),
  ];

  return (
    <div
      style={{
        display: 'grid',
        gap: 12,
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
      }}
    >
      <div style={CARD_STYLE}>
        <span style={SCHEDULE_LABEL_STYLE}>
          {overview.mode === 'WEEK'
            ? t('Coverage this week')
            : t('Coverage this month')}
        </span>
        <Figure
          value={`${coverage.filledSlots}/${coverage.requiredSlots}`}
          note={
            missingSeats > 0
              ? t('{count} empty shifts', { count: missingSeats })
              : t('Every shift is covered')
          }
          isAlert={missingSeats > 0}
        />
        <ScheduleProgressBar
          percent={percentOf(coverage.filledSlots, coverage.requiredSlots)}
        />
      </div>
      <OnDutyCard overview={overview} />
      <div style={CARD_STYLE}>
        <span style={SCHEDULE_LABEL_STYLE}>
          {overview.mode === 'WEEK'
            ? t('Attendance incidents this week')
            : t('Attendance incidents this month')}
        </span>
        <Figure
          value={String(incidents.total)}
          note={incidentParts.join(' · ')}
        />
        {onOpenAttendance === null ? null : (
          <ScheduleLinkButton
            key="attendance"
            label={t('See attendance')}
            onClick={onOpenAttendance}
          />
        )}
      </div>
      <div style={CARD_STYLE}>
        <span style={SCHEDULE_LABEL_STYLE}>
          {t('Registration, week {weekNumber} ({from} – {to})', {
            weekNumber: getIsoWeekNumber(registration.weekStart),
            from: formatDayMonth(registration.weekStart),
            to: formatDayMonth(
              addDaysToIsoDate(registration.weekStart, LAST_DAY_OFFSET),
            ),
          })}
        </span>
        <Figure
          value={`${registration.submittedCount}/${registration.memberCount}`}
          note={t('CS submitted · due {weekday} {deadline}', {
            weekday: readWeekdayLabel(getTodayIct(deadline)),
            deadline: formatDayMonthTime(deadline.toISOString()),
          })}
        />
        <ScheduleProgressBar
          percent={percentOf(
            registration.submittedCount,
            registration.memberCount,
          )}
        />
      </div>
    </div>
  );
};
