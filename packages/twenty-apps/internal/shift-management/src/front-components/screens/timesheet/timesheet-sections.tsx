import { Fragment, type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';
import {
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconLock,
} from 'twenty-ui/icon';

import {
  type TimesheetOverview,
  type TimesheetRowEntry,
} from '../../../types/timesheet-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { getTodayIct } from '../../../utils/shift-time.util';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  MY_SHIFT_CARD_STYLE,
  MyShiftChip,
  MyShiftSideCard,
} from '../my-shift/my-shift-layout';
import { formatDayMonthTime } from '../schedule/utils/schedule-view.util';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import {
  readConfirmationChip,
  readLateCancelText,
  readLateText,
  readUnconfirmedReason,
} from './timesheet-labels';
import {
  readConfirmationState,
  readTimesheetFigures,
  readTimesheetSteps,
  type TimesheetSteps,
  type TimesheetStepState,
} from './utils/timesheet-view.util';

const formatIctDayMonth = (instant: string): string =>
  formatDayMonth(getTodayIct(new Date(instant)));

type TimesheetToolbarProps = {
  overview: TimesheetOverview;
  canManage: boolean;
  isBusy: boolean;
  // The download link of the last export, shown next to its button.
  download: ReactNode;
  onStepMonth: (months: number) => void;
  onLock: (locked: boolean) => void;
  onRecompute: () => void;
  onExport: () => void;
};

export const TimesheetToolbar = ({
  overview,
  canManage,
  isBusy,
  download,
  onStepMonth,
  onLock,
  onRecompute,
  onExport,
}: TimesheetToolbarProps) => {
  const hasRows = overview.memberCount > 0;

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
        {t('Monthly timesheet')}
      </h1>
      <div style={{ alignItems: 'center', display: 'flex', gap: 4 }}>
        <ShiftButton
          ariaLabel={t('Previous month')}
          startIcon={<IconChevronLeft size={14} />}
          onClick={() => onStepMonth(-1)}
        />
        <span style={{ fontWeight: 500, padding: '0 6px' }}>
          {formatMonthHeading(overview.month)}
        </span>
        <ShiftButton
          ariaLabel={t('Next month')}
          startIcon={<IconChevronRight size={14} />}
          onClick={() => onStepMonth(1)}
        />
      </div>
      {overview.isLocked ? (
        <span
          key="locked"
          style={{
            alignItems: 'center',
            background: SHIFT_TOKENS.backgroundTertiary,
            borderRadius: SHIFT_TOKENS.radiusSmall,
            display: 'inline-flex',
            fontSize: 12,
            fontWeight: 500,
            gap: 5,
            height: 22,
            padding: '0 8px',
          }}
        >
          <IconLock size={12} />
          {overview.lockedAt === null
            ? t('Figures locked')
            : t('Figures locked {date}', {
                date: formatIctDayMonth(overview.lockedAt),
              })}
        </span>
      ) : null}
      <div style={{ flex: 1 }} />
      {canManage ? (
        <div
          key="manage"
          style={{
            alignItems: 'center',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {download}
          {overview.isLocked ? (
            <ShiftButton
              key="unlock"
              isDisabled={isBusy}
              onClick={() => onLock(false)}
            >
              {t('Unlock')}
            </ShiftButton>
          ) : (
            <Fragment key="unlocked">
              <ShiftButton isDisabled={isBusy} onClick={onRecompute}>
                {hasRows ? t('Recompute') : t('Compute the month')}
              </ShiftButton>
              <ShiftButton
                isDisabled={isBusy || !hasRows || !overview.hasMonthEnded}
                title={
                  overview.hasMonthEnded
                    ? undefined
                    : t('A month can only be locked after it has ended.')
                }
                startIcon={<IconLock size={14} />}
                onClick={() => onLock(true)}
              >
                {t('Lock the figures')}
              </ShiftButton>
            </Fragment>
          )}
          <ShiftButton
            variant="primary"
            isDisabled={isBusy || !hasRows}
            startIcon={<IconDownload size={14} />}
            onClick={onExport}
          >
            {t('Export timesheet')}
          </ShiftButton>
        </div>
      ) : null}
    </div>
  );
};

const STEP_CIRCLE_COLORS: Record<
  TimesheetStepState,
  { background: string; color: string }
> = {
  DONE: { background: SHIFT_TOKENS.green, color: '#ffffff' },
  CURRENT: { background: SHIFT_TOKENS.accent, color: '#ffffff' },
  TODO: {
    background: SHIFT_TOKENS.backgroundTertiary,
    color: SHIFT_TOKENS.textSecondary,
  },
};

const Step = ({
  index,
  state,
  label,
  detail,
}: {
  index: number;
  state: TimesheetStepState;
  label: string;
  detail: string | null;
}) => (
  <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
    <span
      style={{
        ...STEP_CIRCLE_COLORS[state],
        alignItems: 'center',
        borderRadius: '50%',
        display: 'inline-flex',
        flex: 'none',
        fontSize: 12,
        fontWeight: 600,
        height: 22,
        justifyContent: 'center',
        width: 22,
      }}
    >
      {state === 'DONE' ? '✓' : index}
    </span>
    <span style={{ fontWeight: state === 'CURRENT' ? 600 : 400 }}>{label}</span>
    {detail === null ? null : (
      <span
        key="detail"
        style={{
          color:
            state === 'CURRENT'
              ? SHIFT_TOKENS.accent
              : SHIFT_TOKENS.textTertiary,
          fontSize: 12,
          fontWeight: state === 'CURRENT' ? 500 : 400,
        }}
      >
        {detail}
      </span>
    )}
  </div>
);

const StepConnector = () => (
  <span
    style={{
      background: SHIFT_TOKENS.borderStrong,
      flex: 1,
      height: 1,
      minWidth: 24,
    }}
  />
);

export type TimesheetStepBarScope =
  | { kind: 'TEAM' }
  // A CS only gets their own row, so a count would read 0/1 or 1/1.
  | { kind: 'OWN_ROW'; row: TimesheetRowEntry | null };

const readDeadlineText = (confirm: TimesheetSteps['confirm']): string => {
  if (confirm.isReopenedPastDeadline) {
    return t('reopened');
  }

  const date = formatDayMonth(confirm.deadlineDate);

  return confirm.isClosed
    ? t('closed {date}', { date })
    : t('due {date}', { date });
};

export const TimesheetStepBar = ({
  overview,
  scope,
}: {
  overview: TimesheetOverview;
  scope: TimesheetStepBarScope;
}) => {
  const steps = readTimesheetSteps(
    overview,
    scope.kind === 'OWN_ROW' ? scope.row : undefined,
  );
  const deadlineText = readDeadlineText(steps.confirm);
  const confirmDetail =
    scope.kind === 'TEAM'
      ? `${steps.confirm.confirmedCount}/${steps.confirm.memberCount} · ${deadlineText}`
      : deadlineText;

  return (
    <section
      style={{
        ...MY_SHIFT_CARD_STYLE,
        alignItems: 'center',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        padding: '14px 16px',
      }}
    >
      <Step
        index={1}
        state={steps.compute.state}
        label={t('System computes')}
        detail={
          steps.compute.at === null
            ? null
            : formatDayMonthTime(steps.compute.at)
        }
      />
      <StepConnector />
      <Step
        index={2}
        state={steps.lock.state}
        label={t('Manager reviews & locks')}
        detail={
          steps.lock.at === null || steps.lock.state !== 'DONE'
            ? null
            : formatIctDayMonth(steps.lock.at)
        }
      />
      <StepConnector />
      <Step
        index={3}
        state={steps.confirm.state}
        label={t('CS confirm')}
        detail={steps.confirm.memberCount === 0 ? null : confirmDetail}
      />
      <StepConnector />
      <Step
        index={4}
        state={steps.send.state}
        label={t('Send to PO / accounting')}
        detail={null}
      />
    </section>
  );
};

type TimesheetDisputeCardProps = {
  row: TimesheetRowEntry;
  isLocked: boolean;
  isBusy: boolean;
  onRecomputeAndReopen: (memberId: string) => void;
  onReopen: (memberId: string) => void;
  onReply: (memberId: string) => void;
};

export const TimesheetDisputeCard = ({
  row,
  isLocked,
  isBusy,
  onRecomputeAndReopen,
  onReopen,
  onReply,
}: TimesheetDisputeCardProps) => {
  const name = row.memberName ?? '—';
  const memberId = row.memberId ?? '';

  return (
    <section
      style={{
        ...MY_SHIFT_CARD_STYLE,
        border: `1px solid var(--t-tag-background-red, #f5c2bd)`,
        gap: 10,
        padding: '14px 16px',
      }}
    >
      <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
        <MyShiftChip tone="red" hasDot={false} label={t('Disputed')} />
        <span
          style={{
            alignItems: 'center',
            display: 'inline-flex',
            fontWeight: 600,
            gap: 6,
          }}
        >
          <ShiftAvatar name={name} seed={memberId || row.id} />
          {name}
        </span>
      </div>
      <p style={{ lineHeight: 1.5, margin: 0 }}>
        {row.disputeNote === null ? '—' : `"${row.disputeNote}"`}
      </p>
      {row.resolutionNote === null ? null : (
        <span
          key="reply"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {t('Replied: {note}', { note: row.resolutionNote })}
        </span>
      )}
      {isLocked ? (
        <span
          key="locked"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {t(
            'To change hours: unlock the month, fix the attendance, then recompute.',
          )}
        </span>
      ) : null}
      {memberId === '' ? null : (
        <div
          key="actions"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
        >
          <ShiftButton
            variant="primary"
            isDisabled={isBusy || isLocked}
            onClick={() => onRecomputeAndReopen(memberId)}
          >
            {t('Recompute & reopen for {name} to confirm', { name })}
          </ShiftButton>
          <ShiftButton isDisabled={isBusy} onClick={() => onReopen(memberId)}>
            {t('Reopen for confirmation')}
          </ShiftButton>
          <ShiftButton isDisabled={isBusy} onClick={() => onReply(memberId)}>
            {t('Reply')}
          </ShiftButton>
        </div>
      )}
    </section>
  );
};

export const TimesheetUnconfirmedCard = ({
  rows,
}: {
  rows: TimesheetRowEntry[];
}) => (
  <MyShiftSideCard title={t('Not confirmed')}>
    {rows.length === 0 ? (
      <span key="none" style={{ color: SHIFT_TOKENS.textSecondary }}>
        {t('Everyone has confirmed.')}
      </span>
    ) : (
      rows.map((row) => {
        const state = readConfirmationState(row);

        return (
          <div
            key={row.id}
            style={{ alignItems: 'center', display: 'flex', gap: 8 }}
          >
            <ShiftAvatar
              name={row.memberName ?? '?'}
              seed={row.memberId ?? row.id}
            />
            {row.memberName ?? '—'}
            <span
              style={{
                color:
                  state === 'DISPUTED'
                    ? SHIFT_TOKENS.redText
                    : SHIFT_TOKENS.textTertiary,
                fontSize: 12,
                marginLeft: 'auto',
              }}
            >
              {readUnconfirmedReason(state)}
            </span>
          </div>
        );
      })
    )}
    <span
      style={{
        color: SHIFT_TOKENS.textSecondary,
        fontSize: 12,
        lineHeight: 1.45,
      }}
    >
      {t(
        'Replaces the end-of-month step where each CS reported their total hours to the PO: the CS only confirms the figures the system computed.',
      )}
    </span>
  </MyShiftSideCard>
);

type TimesheetOwnRowCardProps = {
  row: TimesheetRowEntry;
  deadlineDate: string;
  isBusy: boolean;
  onConfirm: () => void;
  onDispute: () => void;
  onOpenDetail: () => void;
};

const FigureLine = ({ label, value }: { label: string; value: string }) => (
  <div style={{ display: 'flex', gap: 8 }}>
    <span style={{ color: SHIFT_TOKENS.textSecondary }}>{label}</span>
    <span
      style={{
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 500,
        marginLeft: 'auto',
      }}
    >
      {value}
    </span>
  </div>
);

// Confirm or dispute one's own row (spec 9 step 3), while the row is open.
export const TimesheetOwnRowCard = ({
  row,
  deadlineDate,
  isBusy,
  onConfirm,
  onDispute,
  onOpenDetail,
}: TimesheetOwnRowCardProps) => {
  const state = readConfirmationState(row);
  const chip = readConfirmationChip(state);
  const figures = readTimesheetFigures(row);

  return (
    <MyShiftSideCard
      title={t('Your timesheet')}
      aside={<MyShiftChip tone={chip.tone} hasDot={false} label={chip.label} />}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <FigureLine label={t('Shifts')} value={String(figures.shiftCount)} />
        <FigureLine label={t('Regular hours')} value={figures.regularHours} />
        <FigureLine
          label={t('Holiday hours ×1.5')}
          value={figures.holiday15Hours}
        />
        <FigureLine
          label={t('Holiday hours ×2')}
          value={figures.holiday2Hours}
        />
        <FigureLine
          label={t('Converted hours')}
          value={figures.convertedHours}
        />
        <FigureLine label={t('Late check-in')} value={readLateText(figures)} />
        <FigureLine
          label={t('Forgot check-in/out')}
          value={String(figures.missedPunchCount)}
        />
        <FigureLine
          label={t('Late cancel')}
          value={readLateCancelText(figures)}
        />
        <FigureLine
          label={t('Slow replies')}
          value={String(figures.slowReplyCount)}
        />
        <FigureLine
          label={t('Very slow replies')}
          value={String(figures.verySlowReplyCount)}
        />
      </div>
      <button
        type="button"
        onClick={onOpenDetail}
        style={{
          background: 'transparent',
          border: 'none',
          color: SHIFT_TOKENS.accent,
          cursor: 'pointer',
          fontFamily: SHIFT_TOKENS.fontFamily,
          fontSize: 12,
          fontWeight: 500,
          padding: 0,
          textAlign: 'left',
        }}
      >
        {t('See each week and each shift')}
      </button>
      {row.resolutionNote === null ? null : (
        <span
          key="reply"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {t('Manager reply: {note}', { note: row.resolutionNote })}
        </span>
      )}
      {row.isConfirmationOpen ? (
        <div key="open" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {state === 'CONFIRMED' ? null : (
            <ShiftButton
              key="confirm"
              variant="primary"
              isDisabled={isBusy}
              onClick={onConfirm}
            >
              {t('Confirm')}
            </ShiftButton>
          )}
          <ShiftButton isDisabled={isBusy} onClick={onDispute}>
            {t('Dispute')}
          </ShiftButton>
        </div>
      ) : (
        <span
          key="closed"
          style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
        >
          {t('The confirmation period ended on {date}.', {
            date: formatDayMonth(deadlineDate),
          })}
        </span>
      )}
    </MyShiftSideCard>
  );
};
