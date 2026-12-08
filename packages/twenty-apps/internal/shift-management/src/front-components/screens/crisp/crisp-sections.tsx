import { t } from 'twenty-sdk/front-component';
import { IconChevronLeft, IconChevronRight } from 'twenty-ui/icon';

import {
  type CrispOverview,
  type CrispWaitingCustomer,
  type CrispWaitView,
} from '../../../types/crisp-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftExternalLink } from '../../components/shift-external-link';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftStatCard } from '../../components/shift-stat-card';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  ALL_APPS,
  buildCrispAppFilterValues,
  readAppLabel,
} from '../../utils/app-label.util';
import { MyShiftChip } from '../my-shift/my-shift-layout';
import { readStoreLabel } from '../my-shift/utils/my-shift-view.util';
import { readDayHeading } from '../register/register-labels';
import { getIsoWeekNumber } from '../register/utils/registration-status.util';
import { formatDayMonthTime } from '../schedule/utils/schedule-view.util';
import { formatMinutesAndSeconds } from './utils/crisp-view.util';

export const CRISP_LEVEL_COLORS = {
  ok: SHIFT_TOKENS.green,
  slow: SHIFT_TOKENS.orange,
  verySlow: SHIFT_TOKENS.red,
  slowText: 'var(--t-tag-text-orange, #b45309)',
  verySlowText: SHIFT_TOKENS.redText,
} as const;

export const readAppFilterLabel = (app: string): string =>
  app === ALL_APPS
    ? t('App: all apps')
    : t('App: {app}', { app: readAppLabel(app) });

// 'Chiều · T3 01/12', or 'Ngoài ca' for a wait nobody was on shift for.
export const readWaitShiftLabel = (
  wait: Pick<CrispWaitView, 'shifts' | 'isOutsideShift'>,
): string => {
  const [shift] = wait.shifts;

  if (wait.isOutsideShift || shift === undefined) {
    return t('Outside shifts');
  }

  return `${shift.templateName ?? ''} · ${readDayHeading(shift.date)}`;
};

export const readWaitMemberNames = (
  wait: Pick<CrispWaitView, 'members'>,
): string =>
  wait.members.length === 0
    ? '—'
    : wait.members.map((member) => member.name ?? '?').join(', ');

type CrispToolbarProps = {
  overview: CrispOverview;
  app: string;
  onStep: (weeks: number) => void;
  onCurrent: () => void;
  onApp: (app: string) => void;
};

export const CrispToolbar = ({
  overview,
  app,
  onStep,
  onCurrent,
  onApp,
}: CrispToolbarProps) => {
  const { slowReplyMinutes, verySlowReplyMinutes } = overview.thresholds;
  const weekStart = overview.weekStart ?? '';
  const weekEnd = overview.weekEnd ?? '';

  return (
    <div
      style={{
        alignItems: 'center',
        display: 'flex',
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>
        {t('Crisp reply speed')}
      </h1>
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 14 }}>
        {`${t('Week {weekNumber}', { weekNumber: getIsoWeekNumber(weekStart) })} · ${formatDayMonth(weekStart)} – ${formatDayMonth(weekEnd)}`}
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
      <div style={{ width: 200 }}>
        <ShiftSelect
          ariaLabel={t('Filter by app')}
          value={app}
          options={buildCrispAppFilterValues(
            [
              ...overview.waiting,
              ...overview.verySlowWaits,
              ...overview.slowWaits,
              ...overview.outsideShiftWaits,
            ].map((wait) => wait.appName),
            app,
          ).map((value) => ({
            value,
            label: readAppFilterLabel(value),
          }))}
          onChange={onApp}
        />
      </div>
      <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
        {overview.crispSyncedAt === null
          ? t('Synced from Crisp every 5 minutes · not synced yet')
          : t('Synced from Crisp every 5 minutes · last {time}', {
              time: formatDayMonthTime(overview.crispSyncedAt),
            })}
      </span>
      <div style={{ flex: 1 }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <MyShiftChip
          tone="green"
          label={t('Within {minutes} min: on target', {
            minutes: slowReplyMinutes,
          })}
        />
        <MyShiftChip
          tone="orange"
          label={t('{from} – {to} min: slow reply', {
            from: slowReplyMinutes,
            to: verySlowReplyMinutes,
          })}
        />
        <MyShiftChip
          tone="red"
          label={t('Over {minutes} min: very slow reply', {
            minutes: verySlowReplyMinutes,
          })}
        />
      </div>
    </div>
  );
};

type CrispWaitingBannerProps = {
  waiting: CrispWaitingCustomer[];
  verySlowReplyMinutes: number;
};

// Spec 7.2: red while a customer waits, one line per waiting conversation.
export const CrispWaitingBanner = ({
  waiting,
  verySlowReplyMinutes,
}: CrispWaitingBannerProps) => (
  <div
    style={{
      background: SHIFT_TOKENS.redSoft,
      borderRadius: SHIFT_TOKENS.radius,
      color: SHIFT_TOKENS.redText,
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      padding: '10px 14px',
    }}
  >
    {waiting.map((customer, index) => (
      <div
        key={customer.id}
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <span
          style={{
            background: SHIFT_TOKENS.red,
            borderRadius: '50%',
            boxShadow: `0 0 0 3px ${SHIFT_TOKENS.redSoft}`,
            flexShrink: 0,
            height: 8,
            width: 8,
          }}
        />
        <span style={{ fontWeight: 600 }}>
          {t('A customer has been waiting {minutes} min', {
            minutes: customer.waitedMinutes,
          })}
        </span>
        <span>
          {[
            readStoreLabel(customer.shopDomain, customer.appName),
            readAppLabel(customer.appName),
            readWaitShiftLabel(customer),
            readWaitMemberNames(customer),
          ].join(' · ')}
        </span>
        <div style={{ flex: 1 }} />
        {index === 0 ? (
          <span
            key={
              customer.waitedMinutes < verySlowReplyMinutes
                ? 'alert-ahead'
                : 'alert-passed'
            }
            style={{ fontSize: 12 }}
          >
            {customer.waitedMinutes < verySlowReplyMinutes
              ? t(
                  'At {minutes} min Mattermost alerts the CS and the managers',
                  {
                    minutes: verySlowReplyMinutes,
                  },
                )
              : t('Past the {minutes} min Mattermost alert', {
                  minutes: verySlowReplyMinutes,
                })}
          </span>
        ) : null}
        {customer.crispUrl === null ? null : (
          <ShiftExternalLink
            key="open"
            href={customer.crispUrl}
            label={t('Open on Crisp')}
          />
        )}
      </div>
    ))}
  </div>
);

type CrispSummaryCardsProps = { overview: CrispOverview };

export const CrispSummaryCards = ({ overview }: CrispSummaryCardsProps) => {
  const { cards, thresholds } = overview;
  const verySlowNotes = [
    t('Shifts: {count}', { count: cards.verySlowShiftCount }),
    ...(cards.ignoredCount > 0
      ? [t('{count} ignored', { count: cards.ignoredCount })]
      : []),
  ];

  return (
    <div
      style={{
        display: 'grid',
        gap: 12,
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      }}
    >
      <ShiftStatCard
        label={t('Customer messages to answer in shifts')}
        value={cards.customerMessageCount}
        note={
          cards.outsideShiftCount > 0
            ? t('{count} more outside shifts, not counted', {
                count: cards.outsideShiftCount,
              })
            : t('{count} still waiting', { count: cards.pendingCount })
        }
      />
      <ShiftStatCard
        label={t('Reply time (median)')}
        value={
          cards.medianWaitMinutes === null
            ? '—'
            : formatMinutesAndSeconds(cards.medianWaitMinutes)
        }
        note={
          cards.withinSlowPercent === null
            ? t('No reply yet')
            : t('{percent}% answered within {minutes} min', {
                percent: cards.withinSlowPercent,
                minutes: thresholds.slowReplyMinutes,
              })
        }
      />
      <ShiftStatCard
        label={t('Slow replies ({from} – {to} min)', {
          from: thresholds.slowReplyMinutes,
          to: thresholds.verySlowReplyMinutes,
        })}
        value={cards.slowCount}
        valueColor={
          cards.slowCount > 0
            ? CRISP_LEVEL_COLORS.slowText
            : SHIFT_TOKENS.textPrimary
        }
        note={t('{percent}% of messages', {
          percent: cards.slowPercent ?? 0,
        })}
      />
      <ShiftStatCard
        label={t('Very slow replies (over {minutes} min)', {
          minutes: thresholds.verySlowReplyMinutes,
        })}
        value={cards.verySlowCount}
        valueColor={
          cards.verySlowCount > 0
            ? CRISP_LEVEL_COLORS.verySlowText
            : SHIFT_TOKENS.textPrimary
        }
        note={verySlowNotes.join(' · ')}
      />
    </div>
  );
};

type CrispRulesCardProps = { overview: CrispOverview };

export const CrispRulesCard = ({ overview }: CrispRulesCardProps) => (
  <section
    style={{
      background: SHIFT_TOKENS.background,
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radius,
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
      padding: '14px 16px',
    }}
  >
    <span style={{ fontSize: 14, fontWeight: 600 }}>
      {t('How it is counted')}
    </span>
    <ul
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        lineHeight: 1.45,
        margin: 0,
        paddingLeft: 18,
      }}
    >
      <li>
        {t(
          'Messages from all 4 Crisp websites are pooled, then assigned by shift.',
        )}
      </li>
      <li>
        {t(
          'Counted from the first unanswered customer message to the CS reply. Bot messages, automated messages and internal notes are not replies.',
        )}
      </li>
      <li>
        {t(
          'A message that arrives during a shift counts for the CS of that shift, even when someone else replies.',
        )}
      </li>
      <li>
        {t(
          'A shift with 2 CS counts for the one assigned to the conversation; unassigned, it counts for both.',
        )}
      </li>
      <li>
        {t(
          'A message that arrives when nobody is on shift counts for nobody and shows under Outside shifts.',
        )}
      </li>
      <li>
        {t(
          'A manager presses Ignore this once when the customer only says thanks or hello. A reason is required and kept in the log.',
        )}
      </li>
      <li>
        {t(
          'Levels: up to {slow} min on target, over {slow} min slow, over {verySlow} min very slow (set in Settings).',
          {
            slow: overview.thresholds.slowReplyMinutes,
            verySlow: overview.thresholds.verySlowReplyMinutes,
          },
        )}
      </li>
    </ul>
  </section>
);
