import { t } from 'twenty-sdk/front-component';
import { IconMessage } from 'twenty-ui/icon';

import {
  type ScheduleMemberHours,
  type ScheduleMemberOption,
  type ScheduleRegistrationCard,
} from '../../../types/schedule-overview';
import { getTodayIct } from '../../../utils/shift-time.util';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readWeekdayLabel } from '../register/register-labels';
import {
  formatHours,
  getIsoWeekNumber,
} from '../register/utils/registration-status.util';
import { SCHEDULE_CARD_STYLE, SCHEDULE_LABEL_STYLE } from './schedule-layout';
import {
  buildMemberHoursBars,
  formatDayMonthTime,
  readLeadTime,
} from './utils/schedule-view.util';

const SIDE_CARD_STYLE = {
  ...SCHEDULE_CARD_STYLE,
  gap: 12,
  padding: '14px 16px',
};

type MemberHoursCardProps = {
  memberHours: ScheduleMemberHours[];
  minWeeklyHours: number;
  showsWarnings: boolean;
};

export const MemberHoursCard = ({
  memberHours,
  minWeeklyHours,
  showsWarnings,
}: MemberHoursCardProps) => {
  const bars = buildMemberHoursBars({ memberHours, minWeeklyHours });

  return (
    <section style={SIDE_CARD_STYLE}>
      <div style={{ alignItems: 'center', display: 'flex' }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>
          {t('Registered hours this week')}
        </span>
        <span
          style={{
            color: SHIFT_TOKENS.textSecondary,
            fontSize: 12,
            marginLeft: 'auto',
          }}
        >
          {t('Minimum {hours}h', { hours: minWeeklyHours })}
        </span>
      </div>
      {bars.rows.map((row) => {
        const isShort = row.missingMinutes > 0;

        return (
          <div
            key={row.memberId}
            style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
          >
            <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
              <ShiftAvatar name={row.memberName ?? '?'} seed={row.memberId} />
              <span style={{ fontWeight: 500 }}>{row.memberName ?? '?'}</span>
              <span
                style={{
                  color: isShort
                    ? SHIFT_TOKENS.redText
                    : SHIFT_TOKENS.textPrimary,
                  fontWeight: 600,
                  marginLeft: 'auto',
                }}
              >
                {t('{hours}h', { hours: formatHours(row.minutes) })}
              </span>
            </div>
            <div
              style={{
                background: SHIFT_TOKENS.backgroundTertiary,
                borderRadius: 3,
                height: 6,
                position: 'relative',
              }}
            >
              <div
                style={{
                  background: isShort ? SHIFT_TOKENS.red : SHIFT_TOKENS.accent,
                  borderRadius: 3,
                  height: 6,
                  width: `${row.percent}%`,
                }}
              />
              <div
                style={{
                  background: SHIFT_TOKENS.textPrimary,
                  height: 12,
                  left: `${bars.markPercent}%`,
                  position: 'absolute',
                  top: -3,
                  width: 2,
                }}
              />
            </div>
            {showsWarnings && isShort ? (
              <span
                key="warning"
                style={{ color: SHIFT_TOKENS.redText, fontSize: 12 }}
              >
                {t(
                  'Missing {hours}h of the minimum. Ask them to add weekend shifts.',
                  { hours: formatHours(row.missingMinutes) },
                )}
              </span>
            ) : null}
          </div>
        );
      })}
      <span style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 11 }}>
        {t('Black line = {minimum}h. Full bar = {full}h.', {
          minimum: formatHours(bars.minimumMinutes),
          full: formatHours(bars.fullMinutes),
        })}
      </span>
    </section>
  );
};

type RegistrationSideCardProps = {
  registration: ScheduleRegistrationCard;
  notSubmitted: ScheduleMemberOption[];
  isBusy: boolean;
  onRemind: () => void;
};

const SideLine = ({ label, value }: { label: string; value: string }) => (
  <div
    style={{
      color: SHIFT_TOKENS.textSecondary,
      display: 'flex',
      fontSize: 12,
      gap: 8,
      justifyContent: 'space-between',
    }}
  >
    <span>{label}</span>
    <span style={{ color: SHIFT_TOKENS.textPrimary, fontWeight: 600 }}>
      {value}
    </span>
  </div>
);

export const RegistrationSideCard = ({
  registration,
  notSubmitted,
  isBusy,
  onRemind,
}: RegistrationSideCardProps) => {
  const leadTime = readLeadTime(
    new Date().toISOString(),
    registration.deadline,
  );
  const deadline = `${readWeekdayLabel(getTodayIct(new Date(registration.deadline)))} ${formatDayMonthTime(registration.deadline)}`;

  return (
    <section style={{ ...SIDE_CARD_STYLE, gap: 10 }}>
      <span style={{ fontSize: 14, fontWeight: 600 }}>
        {t('Registration, week {weekNumber}', {
          weekNumber: getIsoWeekNumber(registration.weekStart),
        })}
      </span>
      <SideLine
        label={t('Deadline')}
        value={
          leadTime === null
            ? t('{deadline} (closed)', { deadline })
            : leadTime.days > 0
              ? t('{deadline} ({days} days left)', {
                  deadline,
                  days: leadTime.days,
                })
              : t('{deadline} ({hours} hours left)', {
                  deadline,
                  hours: leadTime.hours,
                })
        }
      />
      <SideLine
        label={t('Shifts with someone')}
        value={`${registration.filledSlots}/${registration.requiredSlots}`}
      />
      <div
        style={{
          borderTop: `1px solid ${SHIFT_TOKENS.borderLight}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          paddingTop: 10,
        }}
      >
        <span style={SCHEDULE_LABEL_STYLE}>{t('Not submitted')}</span>
        {notSubmitted.length === 0 ? (
          <span
            key="everyone"
            style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
          >
            {t('Every CS has submitted.')}
          </span>
        ) : (
          notSubmitted.map((member) => (
            <div
              key={member.memberId}
              style={{ alignItems: 'center', display: 'flex', gap: 8 }}
            >
              <ShiftAvatar
                name={member.memberName ?? '?'}
                seed={member.memberId}
              />
              {member.memberName ?? '?'}
            </div>
          ))
        )}
      </div>
      {notSubmitted.length > 0 && leadTime !== null ? (
        <ShiftButton
          key="remind"
          isFullWidth
          isDisabled={isBusy}
          startIcon={<IconMessage size={14} />}
          onClick={onRemind}
        >
          {t('Remind {count} CS on Mattermost', { count: notSubmitted.length })}
        </ShiftButton>
      ) : null}
    </section>
  );
};
