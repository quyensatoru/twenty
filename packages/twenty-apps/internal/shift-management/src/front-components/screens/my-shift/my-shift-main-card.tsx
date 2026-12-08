import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconAlertCircle, IconCheck } from 'twenty-ui/icon';

import {
  type MyShiftCard,
  type MyShiftNextTeam,
  type MyShiftPhase,
  type MyShiftRules,
} from '../../../types/my-shift-overview';
import { type MyShiftClock } from '../../../utils/my-shift-state.util';
import { ShiftButton } from '../../components/shift-button';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { formatDuration } from '../../utils/format-duration.util';
import {
  readLongWeekdayLabel,
  readMyShiftChip,
  readMyShiftHeading,
} from './my-shift-labels';
import { MY_SHIFT_CARD_STYLE, MyShiftChip } from './my-shift-layout';
import {
  formatCountdown,
  formatHoursMinutes,
  formatIctClock,
  readMidTime,
} from './utils/my-shift-view.util';

type MyShiftMainCardProps = {
  card: MyShiftCard;
  clock: MyShiftClock & { phase: MyShiftPhase };
  now: string;
  rules: MyShiftRules;
  nextTeam: MyShiftNextTeam | null;
  isBusy: boolean;
  hasPendingAttendanceFix: boolean;
  // Set while the check-out panel replaces the on-duty block.
  checkOutPanel: ReactNode | null;
  onCheckIn: () => void;
  onOpenCheckOut: () => void;
  onCannotAttend: () => void;
  onRequestAttendanceFix: () => void;
};

const BIG_NUMBER_STYLE = {
  fontSize: 40,
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
  lineHeight: 1.1,
} as const;

const BLOCK_STYLE = {
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
} as const;

const ACTIONS_STYLE = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 10,
} as const;

const NOTE_STYLE = {
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
} as const;

const formatDateLine = (card: MyShiftCard): string => {
  const [year, month, day] = card.date.split('-');

  return [
    `${readLongWeekdayLabel(card.date)}, ${day}/${month}/${year}`,
    card.templateCode,
    formatDuration(card.scheduledMinutes),
  ]
    .filter((part) => part !== null && part !== '')
    .join(' · ');
};

const formatRemaining = (minutes: number): string =>
  t('{hours} h {minutes} min', {
    hours: Math.floor(minutes / 60),
    minutes: minutes % 60,
  });

const ShiftProgress = ({
  card,
  clock,
}: {
  card: MyShiftCard;
  clock: MyShiftClock;
}) => (
  <div
    key="progress"
    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
  >
    <div
      style={{
        background: SHIFT_TOKENS.backgroundTertiary,
        borderRadius: 4,
        height: 8,
      }}
    >
      <div
        style={{
          background: SHIFT_TOKENS.accent,
          borderRadius: 4,
          height: 8,
          marginLeft: `${clock.checkInPercent}%`,
          width: `${Math.max(0, clock.nowPercent - clock.checkInPercent)}%`,
        }}
      />
    </div>
    <div
      style={{
        color: SHIFT_TOKENS.textSecondary,
        display: 'flex',
        fontSize: 12,
        justifyContent: 'space-between',
      }}
    >
      <span>{card.startTime ?? formatIctClock(card.startsAt)}</span>
      <span>{readMidTime(card)}</span>
      <span>{card.endTime ?? formatIctClock(card.endsAt)}</span>
    </div>
  </div>
);

export const MyShiftMainCard = ({
  card,
  clock,
  now,
  rules,
  nextTeam,
  isBusy,
  hasPendingAttendanceFix,
  checkOutPanel,
  onCheckIn,
  onOpenCheckOut,
  onCannotAttend,
  onRequestAttendanceFix,
}: MyShiftMainCardProps) => {
  const chip = readMyShiftChip(clock.phase, card.checkInLateMinutes);

  const renderBody = () => {
    if (checkOutPanel !== null) {
      return checkOutPanel;
    }

    switch (clock.phase) {
      case 'BEFORE':
        return (
          <div key="before" style={BLOCK_STYLE}>
            <div
              style={{
                alignItems: 'baseline',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span style={BIG_NUMBER_STYLE}>
                {formatCountdown(clock.secondsToStart)}
              </span>
              <span style={{ color: SHIFT_TOKENS.textSecondary }}>
                {t('until the shift starts · now {time}', {
                  time: formatIctClock(now),
                })}
              </span>
            </div>
            <div style={ACTIONS_STYLE}>
              <ShiftButton
                variant="primary"
                size="large"
                isDisabled={!clock.canCheckIn || isBusy}
                onClick={onCheckIn}
              >
                {t('Check-in')}
              </ShiftButton>
              <span style={NOTE_STYLE}>
                {t('Opens at {time} ({minutes} minutes before the shift)', {
                  time: formatIctClock(card.checkInOpensAt),
                  minutes: rules.checkInOpensBeforeMinutes,
                })}
              </span>
            </div>
          </div>
        );
      case 'LATE':
        return (
          <div key="late" style={BLOCK_STYLE}>
            <div
              role="alert"
              style={{
                alignItems: 'center',
                background: SHIFT_TOKENS.backgroundOrange,
                borderRadius: SHIFT_TOKENS.radius,
                color: 'var(--t-tag-text-orange, #b45309)',
                display: 'flex',
                gap: 10,
                padding: '12px 14px',
              }}
            >
              <IconAlertCircle size={18} />
              <span>
                <b style={{ fontWeight: 600 }}>
                  {t('Late {minutes} min.', {
                    minutes: clock.lateMinutes,
                  })}
                </b>{' '}
                {clock.lateMinutes < rules.noCheckInAlertMinutes
                  ? t(
                      'After {minutes} minutes the system tells the manager on Mattermost.',
                      { minutes: rules.noCheckInAlertMinutes },
                    )
                  : t('The manager has been told on Mattermost.')}
              </span>
            </div>
            <div style={ACTIONS_STYLE}>
              <ShiftButton
                variant="primary"
                size="large"
                isDisabled={isBusy}
                onClick={onCheckIn}
              >
                {t('Check in now')}
              </ShiftButton>
              <ShiftButton size="large" onClick={onCannotAttend}>
                {t('I cannot make this shift')}
              </ShiftButton>
            </div>
          </div>
        );
      case 'IN_PROGRESS':
      case 'CHECK_OUT_DUE':
        return (
          <div key="on-duty" style={BLOCK_STYLE}>
            <div
              style={{
                alignItems: 'baseline',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span style={BIG_NUMBER_STYLE}>
                {formatHoursMinutes(clock.onDutyMinutes)}
              </span>
              <span style={{ color: SHIFT_TOKENS.textSecondary }}>
                {clock.phase === 'IN_PROGRESS'
                  ? t('on duty · checked in at {time} · {remaining} left', {
                      time:
                        card.checkInAt === null
                          ? ''
                          : formatIctClock(card.checkInAt),
                      remaining: formatRemaining(clock.remainingMinutes),
                    })
                  : t(
                      'on duty · checked in at {time} · the shift ended at {endTime}',
                      {
                        time:
                          card.checkInAt === null
                            ? ''
                            : formatIctClock(card.checkInAt),
                        endTime: formatIctClock(card.endsAt),
                      },
                    )}
              </span>
            </div>
            <ShiftProgress card={card} clock={clock} />
            <div style={ACTIONS_STYLE}>
              <ShiftButton
                size="large"
                isDisabled={isBusy}
                onClick={onOpenCheckOut}
              >
                {t('Check-out')}
              </ShiftButton>
              <span style={NOTE_STYLE}>
                {t(
                  'Check out from {time} to be paid the full shift. Forget to check out and the shift closes itself at {closesAt} and needs an attendance fix.',
                  {
                    time: formatIctClock(card.fullPayCheckOutAt),
                    closesAt: formatIctClock(card.autoClosesAt),
                  },
                )}
              </span>
            </div>
          </div>
        );
      case 'AUTO_CLOSED':
        return (
          <div key="auto-closed" style={BLOCK_STYLE}>
            <div
              style={{
                alignItems: 'center',
                background: SHIFT_TOKENS.redSoft,
                borderRadius: SHIFT_TOKENS.radius,
                color: SHIFT_TOKENS.redText,
                display: 'flex',
                gap: 12,
                padding: '14px 16px',
              }}
            >
              <IconAlertCircle size={20} />
              <span>
                <b style={{ fontWeight: 600 }}>
                  {t('Closed by the system at {time}.', {
                    time:
                      card.autoClosedAt === null
                        ? ''
                        : formatIctClock(card.autoClosedAt),
                  })}
                </b>{' '}
                {t(
                  'There was no check-out, so the shift counts 0h until an attendance fix is approved.',
                )}
              </span>
            </div>
            {hasPendingAttendanceFix ? (
              <div
                key="fix-pending"
                style={{ color: SHIFT_TOKENS.textSecondary }}
              >
                {t('Your attendance fix is waiting for approval.')}
              </div>
            ) : (
              <div key="fix-actions" style={ACTIONS_STYLE}>
                <ShiftButton
                  variant="primary"
                  isDisabled={isBusy}
                  onClick={onRequestAttendanceFix}
                >
                  {t('Send an attendance fix')}
                </ShiftButton>
              </div>
            )}
          </div>
        );
      case 'DONE':
        return (
          <div
            key="done"
            style={{
              alignItems: 'center',
              background: SHIFT_TOKENS.greenSoft,
              borderRadius: SHIFT_TOKENS.radius,
              color: SHIFT_TOKENS.greenText,
              display: 'flex',
              gap: 12,
              padding: '14px 16px',
            }}
          >
            <IconCheck size={20} />
            <span>
              <b style={{ fontWeight: 600 }}>
                {t('Checked out at {time}.', {
                  time:
                    card.checkOutAt === null
                      ? ''
                      : formatIctClock(card.checkOutAt),
                })}
              </b>{' '}
              {t('The shift counts as {duration}.', {
                duration: formatDuration(card.workingMinutes ?? 0),
              })}
              {card.handoverNote !== null &&
              card.handoverNote !== '' &&
              nextTeam !== null
                ? ` ${t('The handover note went to the {shiftName} shift.', {
                    shiftName: nextTeam.templateName ?? '',
                  })}`
                : ''}
            </span>
          </div>
        );
    }
  };

  return (
    <div style={{ ...MY_SHIFT_CARD_STYLE, gap: 18, padding: 24 }}>
      <div
        style={{
          alignItems: 'flex-start',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span
            style={{
              color: SHIFT_TOKENS.textSecondary,
              fontSize: 12,
              fontWeight: 500,
            }}
          >
            {readMyShiftHeading(clock.phase)}
          </span>
          <span style={{ fontSize: 24, fontWeight: 600 }}>
            {`${card.templateName ?? card.templateCode ?? ''} · ${card.startTime ?? '?'} – ${card.endTime ?? '?'}`}
          </span>
          <span style={{ color: SHIFT_TOKENS.textSecondary }}>
            {formatDateLine(card)}
          </span>
        </div>
        <div style={{ flex: 1 }} />
        <MyShiftChip label={chip.label} tone={chip.tone} />
      </div>
      {renderBody()}
    </div>
  );
};
