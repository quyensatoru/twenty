import { t } from 'twenty-sdk/front-component';

import { type TimesheetDetailShift } from '../../../types/timesheet-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readAttendanceChip } from '../attendance/attendance-labels';
import { MyShiftChip } from '../my-shift/my-shift-layout';
import { readDayHeading } from '../register/register-labels';
import {
  formatHours,
  getIsoWeekNumber,
} from '../register/utils/registration-status.util';
import { formatIctTime } from '../schedule/utils/schedule-view.util';
import { groupTimesheetDetail } from './utils/timesheet-view.util';

export type TimesheetDetailState =
  | { status: 'loading'; memberId: string }
  | { status: 'error'; memberId: string; message: string }
  | { status: 'ready'; memberId: string; shifts: TimesheetDetailShift[] };

const readShiftChip = (shift: TimesheetDetailShift) =>
  shift.isLateCancel
    ? {
        label: t('Late cancel · {hours}h', {
          hours: formatHours(shift.lostMinutes),
        }),
        tone: 'red' as const,
      }
    : readAttendanceChip(shift, false);

const ShiftLine = ({ shift }: { shift: TimesheetDetailShift }) => {
  const chip = readShiftChip(shift);
  const checkIn = formatIctTime(shift.checkInAt);
  const checkOut = formatIctTime(shift.checkOutAt);

  return (
    <div
      style={{
        alignItems: 'center',
        borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
        display: 'grid',
        gap: 10,
        gridTemplateColumns: '90px minmax(0, 1fr) 120px 60px auto',
        padding: '8px 0',
      }}
    >
      <span style={{ fontWeight: 500 }}>{readDayHeading(shift.date)}</span>
      <span>
        {`${shift.templateName ?? '—'} · ${shift.startTime ?? '?'}–${shift.endTime ?? '?'}`}
        {shift.rateMultiplier !== null && shift.rateMultiplier > 1 ? (
          <span
            key="rate"
            style={{ color: SHIFT_TOKENS.redText, fontWeight: 600 }}
          >
            {` ×${shift.rateMultiplier}`}
          </span>
        ) : null}
      </span>
      <span
        style={{
          color: SHIFT_TOKENS.textSecondary,
          fontFamily: 'ui-monospace, Menlo, monospace',
          fontSize: 12,
        }}
      >
        {`${checkIn ?? '—'} → ${checkOut ?? '—'}`}
      </span>
      <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
        {shift.status === 'COMPLETED'
          ? t('{hours}h', { hours: formatHours(shift.workingMinutes ?? 0) })
          : '—'}
      </span>
      <MyShiftChip tone={chip.tone} hasDot={false} label={chip.label} />
    </div>
  );
};

type TimesheetDetailModalProps = {
  title: string;
  detail: TimesheetDetailState;
  onRetry: () => void;
  onClose: () => void;
};

export const TimesheetDetailModal = ({
  title,
  detail,
  onRetry,
  onClose,
}: TimesheetDetailModalProps) => {
  const renderBody = () => {
    switch (detail.status) {
      case 'loading':
        return <ShiftStateMessage key="loading" message={t('Loading…')} />;
      case 'error':
        return (
          <ShiftStateMessage
            key="error"
            message={detail.message}
            action={
              <ShiftButton variant="primary" onClick={onRetry}>
                {t('Retry')}
              </ShiftButton>
            }
          />
        );
      case 'ready': {
        const weeks = groupTimesheetDetail(detail.shifts);

        return weeks.length === 0 ? (
          <span key="empty" style={{ color: SHIFT_TOKENS.textSecondary }}>
            {t('No shift this month.')}
          </span>
        ) : (
          <div
            key="weeks"
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            {weeks.map((week) => (
              <section key={week.weekStart}>
                <div
                  style={{
                    alignItems: 'baseline',
                    borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
                    display: 'flex',
                    gap: 8,
                    paddingBottom: 6,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>
                    {`${t('Week {weekNumber}', { weekNumber: getIsoWeekNumber(week.weekStart) })} · ${formatDayMonth(week.weekStart)} – ${formatDayMonth(week.weekEnd)}`}
                  </span>
                  <span
                    style={{
                      color: SHIFT_TOKENS.textSecondary,
                      fontSize: 12,
                      marginLeft: 'auto',
                    }}
                  >
                    {t('{shifts} shifts worked · {hours}h', {
                      shifts: week.workedShiftCount,
                      hours: formatHours(week.workedMinutes),
                    })}
                  </span>
                </div>
                {week.shifts.map((shift) => (
                  <ShiftLine key={shift.id} shift={shift} />
                ))}
              </section>
            ))}
          </div>
        );
      }
    }
  };

  return (
    <ShiftModal
      title={title}
      subtitle={t('Each week and each shift of the month')}
      width={760}
      onClose={onClose}
      footer={<ShiftButton onClick={onClose}>{t('Close')}</ShiftButton>}
    >
      {renderBody()}
    </ShiftModal>
  );
};
