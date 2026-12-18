import { t } from 'twenty-sdk/front-component';

import {
  type MyShiftCrispSummary,
  type MyShiftHistoryItem,
  type MyShiftRules,
  type MyShiftUpcomingItem,
  type MyShiftWeek,
} from '../../../types/my-shift-overview';
import { readMyWeekBar } from '../../../utils/my-shift-state.util';
import { ShiftTag } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { formatDuration } from '../../utils/format-duration.util';
import { readDayHeading } from '../register/register-labels';
import { RegisterLinkButton } from '../register/register-layout';
import {
  formatHours,
  getIsoWeekNumber,
} from '../register/utils/registration-status.util';
import { readHistoryChip } from './my-shift-labels';
import {
  MY_SHIFT_LABEL_STYLE,
  MY_SHIFT_MONO_STYLE,
  MyShiftChip,
  MyShiftSideCard,
} from './my-shift-layout';
import {
  formatCompactWindow,
  formatIctClock,
  readStoreLabel,
} from './utils/my-shift-view.util';

const DIVIDER_STYLE = {
  borderTop: `1px solid ${SHIFT_TOKENS.borderLight}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  paddingTop: 10,
} as const;

type MyShiftCrispCardProps = {
  crisp: MyShiftCrispSummary | null;
  rules: MyShiftRules;
  nowMilliseconds: number;
  onOpenTeam: () => void;
};

const CrispFigure = ({
  value,
  label,
  color,
}: {
  value: number;
  label: string;
  color: string;
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <span style={{ color, fontSize: 18, fontWeight: 600 }}>{value}</span>
    <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
      {label}
    </span>
  </div>
);

// Spec 7.3: customers waiting now, then the shift's counts.
export const MyShiftCrispCard = ({
  crisp,
  rules,
  nowMilliseconds,
  onOpenTeam,
}: MyShiftCrispCardProps) => (
  <MyShiftSideCard
    title={t('Chatwoot replies this shift')}
    aside={
      <RegisterLinkButton
        label={t('See the whole team')}
        onClick={onOpenTeam}
      />
    }
  >
    {crisp === null ? (
      <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
        {t('No shift has started yet.')}
      </span>
    ) : (
      <div
        key={crisp.shiftId}
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        {crisp.isCurrent ? null : (
          <span
            key="last"
            style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
          >
            {t('Last shift: {day} · {shiftName}', {
              day: readDayHeading(crisp.date),
              shiftName: crisp.templateName ?? '',
            })}
          </span>
        )}
        {crisp.waiting.map((customer) => (
          <div
            key={customer.id}
            style={{
              alignItems: 'center',
              background: SHIFT_TOKENS.backgroundOrange,
              borderRadius: 6,
              color: 'var(--t-tag-text-orange, #b45309)',
              display: 'flex',
              gap: 10,
              padding: '8px 10px',
            }}
          >
            <span
              style={{
                background: SHIFT_TOKENS.orange,
                borderRadius: '50%',
                flexShrink: 0,
                height: 8,
                width: 8,
              }}
            />
            <span style={{ minWidth: 0 }}>
              <b style={{ fontWeight: 600 }}>
                {readStoreLabel(customer.shopDomain, customer.appName)}
              </b>{' '}
              {t('waiting {minutes} minutes', {
                minutes: Math.max(
                  0,
                  Math.floor(
                    (nowMilliseconds - Date.parse(customer.customerMessageAt)) /
                      60_000,
                  ),
                ),
              })}
            </span>
            {customer.crispUrl === null ? null : (
              <a
                key="open"
                href={customer.crispUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  alignItems: 'center',
                  background: SHIFT_TOKENS.background,
                  border: `1px solid ${SHIFT_TOKENS.border}`,
                  borderRadius: SHIFT_TOKENS.radiusSmall,
                  color: SHIFT_TOKENS.textSecondary,
                  display: 'inline-flex',
                  flexShrink: 0,
                  fontSize: 13,
                  fontWeight: 500,
                  height: 28,
                  marginLeft: 'auto',
                  padding: '0 10px',
                  textDecoration: 'none',
                }}
              >
                {t('Open conversation')}
              </a>
            )}
          </div>
        ))}
        <div
          style={{
            display: 'grid',
            gap: 8,
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            textAlign: 'center',
          }}
        >
          <CrispFigure
            value={crisp.customerMessageCount}
            label={t('customer messages')}
            color={SHIFT_TOKENS.textPrimary}
          />
          <CrispFigure
            value={crisp.slowCount}
            label={t('slow >{minutes} min', {
              minutes: rules.slowReplyMinutes,
            })}
            color={
              crisp.slowCount > 0
                ? 'var(--t-tag-text-orange, #b45309)'
                : SHIFT_TOKENS.textSecondary
            }
          />
          <CrispFigure
            value={crisp.verySlowCount}
            label={t('very slow >{minutes} min', {
              minutes: rules.verySlowReplyMinutes,
            })}
            color={
              crisp.verySlowCount > 0
                ? SHIFT_TOKENS.redText
                : SHIFT_TOKENS.textSecondary
            }
          />
        </div>
      </div>
    )}
    <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
      {t(
        'A customer waiting over {minutes} minutes: the system tells you and the manager.',
        { minutes: rules.verySlowReplyMinutes },
      )}
    </span>
  </MyShiftSideCard>
);

type MyShiftWeekCardProps = {
  week: MyShiftWeek;
  upcoming: MyShiftUpcomingItem[];
};

export const MyShiftWeekCard = ({ week, upcoming }: MyShiftWeekCardProps) => {
  const bar = readMyWeekBar(week);

  return (
    <MyShiftSideCard
      title={t('My week')}
      aside={
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
          {t('Week {weekNumber}', {
            weekNumber: getIsoWeekNumber(week.weekStart),
          })}
        </span>
      }
    >
      <div style={{ alignItems: 'baseline', display: 'flex', gap: 6 }}>
        <span style={{ fontSize: 22, fontWeight: 600 }}>
          {formatDuration(week.workedMinutes)}
        </span>
        <span style={{ color: SHIFT_TOKENS.textSecondary }}>
          {t('worked / {duration} registered', {
            duration: formatDuration(week.registeredMinutes),
          })}
        </span>
      </div>
      {week.otWorkedMinutes === 0 ? null : (
        <span
          key="ot"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {t('Plus {duration} OT, outside the weekly minimum', {
            duration: formatDuration(week.otWorkedMinutes),
          })}
        </span>
      )}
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
            background: SHIFT_TOKENS.accent,
            borderRadius: 3,
            height: 6,
            width: `${bar.workedPercent}%`,
          }}
        />
        <div
          style={{
            background: SHIFT_TOKENS.textPrimary,
            height: 12,
            left: `${bar.markPercent}%`,
            position: 'absolute',
            top: -3,
            width: 2,
          }}
        />
      </div>
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {t('Black mark: at least {hours}h', {
          hours: formatHours(week.minWeeklyMinutes),
        })}
      </span>
      <div style={DIVIDER_STYLE}>
        <span style={MY_SHIFT_LABEL_STYLE}>{t('Upcoming shifts')}</span>
        {upcoming.length === 0 ? (
          <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
            {t('No upcoming shift.')}
          </span>
        ) : (
          upcoming.map((item) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                gap: 8,
                justifyContent: 'space-between',
              }}
            >
              <span>
                {`${readDayHeading(item.date)} · ${item.templateName ?? ''} ${formatCompactWindow(item.startTime, item.endTime)}`}
              </span>
              <span style={{ color: SHIFT_TOKENS.textSecondary }}>
                {t('{hours}h', { hours: formatHours(item.minutes) })}
              </span>
            </div>
          ))
        )}
      </div>
    </MyShiftSideCard>
  );
};

type MyShiftHistoryCardProps = {
  history: MyShiftHistoryItem[];
  onRequestAttendanceFix: () => void;
  onRequestLeave: () => void;
};

export const MyShiftHistoryCard = ({
  history,
  onRequestAttendanceFix,
  onRequestLeave,
}: MyShiftHistoryCardProps) => (
  <MyShiftSideCard title={t('Attendance history')}>
    {history.length === 0 ? (
      <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
        {t('No finished shift yet.')}
      </span>
    ) : (
      history.map((item) => {
        const chip = readHistoryChip(item.kind, item.lateMinutes);

        return (
          <div
            key={item.id}
            style={{ alignItems: 'center', display: 'flex', gap: 8 }}
          >
            <span>{`${readDayHeading(item.date)} · ${item.templateName ?? ''}`}</span>
            <span style={MY_SHIFT_MONO_STYLE}>
              {`${item.checkInAt === null ? '--:--' : formatIctClock(item.checkInAt)}–${
                item.checkOutAt === null
                  ? '--:--'
                  : formatIctClock(item.checkOutAt)
              }`}
            </span>
            <div
              style={{
                alignItems: 'center',
                display: 'flex',
                gap: 4,
                marginLeft: 'auto',
              }}
            >
              {item.isManuallyEdited ? (
                <ShiftTag key="edited" label={t('Edited')} tone="gray" />
              ) : null}
              <MyShiftChip hasDot={false} label={chip.label} tone={chip.tone} />
            </div>
          </div>
        );
      })
    )}
    <div style={{ ...DIVIDER_STYLE, gap: 6 }}>
      <RegisterLinkButton
        label={t('Forgot to check in or out? Send an attendance fix')}
        onClick={onRequestAttendanceFix}
      />
      <RegisterLinkButton
        label={t('Request leave / ask someone to cover')}
        onClick={onRequestLeave}
      />
    </div>
  </MyShiftSideCard>
);
