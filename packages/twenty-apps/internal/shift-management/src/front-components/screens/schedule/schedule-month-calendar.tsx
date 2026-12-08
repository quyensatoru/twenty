import { t } from 'twenty-sdk/front-component';

import {
  type ScheduleHoliday,
  type ScheduleMonthDay,
} from '../../../types/schedule-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { SCHEDULE_CARD_STYLE, SCHEDULE_TONE_STYLES } from './schedule-layout';
import {
  buildMonthWeeks,
  filterScheduleItems,
  readScheduleItemTone,
} from './utils/schedule-view.util';

const ITEMS_LISTED = 4;

const readWeekdayHeadings = () => [
  t('Mon'),
  t('Tue'),
  t('Wed'),
  t('Thu'),
  t('Fri'),
  t('Sat'),
  t('Sun'),
];

const MonthDayCell = ({
  day,
  isToday,
  holiday,
  memberFilter,
}: {
  day: ScheduleMonthDay;
  isToday: boolean;
  holiday: ScheduleHoliday | undefined;
  memberFilter: string | null;
}) => {
  const items = filterScheduleItems(day.items, memberFilter);
  const listed = items.slice(0, ITEMS_LISTED);
  const isShort = day.filledSlots < day.requiredSlots;

  return (
    <div
      style={{
        background: isToday
          ? SHIFT_TOKENS.backgroundTransparentLighter
          : SHIFT_TOKENS.background,
        boxShadow: isToday ? `inset 0 0 0 1px ${SHIFT_TOKENS.accent}` : 'none',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minHeight: 108,
        padding: 8,
      }}
    >
      <div style={{ alignItems: 'center', display: 'flex', gap: 6 }}>
        <span
          style={{
            color: isToday ? SHIFT_TOKENS.accent : SHIFT_TOKENS.textPrimary,
            fontWeight: 600,
          }}
        >
          {Number(day.date.slice(8))}
        </span>
        {holiday === undefined ? null : (
          <span
            key="holiday"
            title={holiday.name}
            style={{
              color: 'var(--t-tag-text-orange, #b45309)',
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            {`×${holiday.multiplier}`}
          </span>
        )}
        {day.requiredSlots === 0 ? null : (
          <span
            key="coverage"
            style={{
              color: isShort ? SHIFT_TOKENS.redText : SHIFT_TOKENS.textTertiary,
              fontSize: 11,
              fontWeight: 500,
              marginLeft: 'auto',
            }}
          >
            {`${day.filledSlots}/${day.requiredSlots}`}
          </span>
        )}
      </div>
      {listed.map((item) => {
        const tone = SCHEDULE_TONE_STYLES[readScheduleItemTone(item.state)];

        return (
          <div
            key={item.key}
            style={{
              ...tone.box,
              alignItems: 'center',
              borderRadius: 4,
              display: 'flex',
              fontSize: 11,
              gap: 4,
              minWidth: 0,
              padding: '2px 4px',
            }}
          >
            <ShiftAvatar
              name={item.memberName ?? '?'}
              seed={item.memberId ?? item.key}
            />
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {`${item.startTime ?? ''} ${item.memberName ?? ''}`}
            </span>
          </div>
        );
      })}
      {items.length > listed.length ? (
        <span
          key="more"
          style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 11 }}
        >
          {t('+{count} more', { count: items.length - listed.length })}
        </span>
      ) : null}
    </div>
  );
};

type ScheduleMonthCalendarProps = {
  month: string;
  monthDays: ScheduleMonthDay[];
  today: string;
  holidayByDate: Map<string, ScheduleHoliday>;
  memberFilter: string | null;
};

export const ScheduleMonthCalendar = ({
  month,
  monthDays,
  today,
  holidayByDate,
  memberFilter,
}: ScheduleMonthCalendarProps) => (
  <section style={{ ...SCHEDULE_CARD_STYLE, overflow: 'hidden' }}>
    <div style={{ overflowX: 'auto' }}>
      <div
        style={{
          background: SHIFT_TOKENS.borderLight,
          display: 'grid',
          gap: 1,
          gridTemplateColumns: 'repeat(7, minmax(110px, 1fr))',
          minWidth: 790,
        }}
      >
        {readWeekdayHeadings().map((heading) => (
          <div
            key={heading}
            style={{
              background: SHIFT_TOKENS.backgroundSecondary,
              color: SHIFT_TOKENS.textSecondary,
              fontSize: 12,
              fontWeight: 500,
              padding: '8px 10px',
            }}
          >
            {heading}
          </div>
        ))}
        {buildMonthWeeks(month, monthDays).flatMap((week, weekIndex) =>
          week.map((day, dayIndex) =>
            day === null ? (
              <div
                key={`blank-${weekIndex}-${dayIndex}`}
                style={{ background: SHIFT_TOKENS.backgroundSecondary }}
              />
            ) : (
              <MonthDayCell
                key={day.date}
                day={day}
                isToday={day.date === today}
                holiday={holidayByDate.get(day.date)}
                memberFilter={memberFilter}
              />
            ),
          ),
        )}
      </div>
    </div>
  </section>
);
