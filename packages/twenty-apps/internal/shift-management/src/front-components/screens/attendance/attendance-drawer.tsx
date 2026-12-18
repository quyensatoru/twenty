import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';
import { IconX } from 'twenty-ui/icon';

import {
  type AttendanceDetail,
  type AttendancePendingFix,
  type AttendanceRecord,
} from '../../../types/attendance-overview';
import { ShiftAvatar } from '../../components/shift-avatar';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftTextArea } from '../../components/shift-text-area';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { formatDuration } from '../../utils/format-duration.util';
import {
  MY_SHIFT_CARD_STYLE,
  MY_SHIFT_LABEL_STYLE,
  MyShiftChip,
} from '../my-shift/my-shift-layout';
import { readDayHeading } from '../register/register-labels';
import { formatDayMonthTime } from '../schedule/utils/schedule-view.util';
import {
  readAttendanceChip,
  readHistoryText,
  readHistoryTone,
  readWorkingText,
} from './attendance-labels';
import {
  formatPunchTime,
  readAttendanceDrawerActions,
  readAttendanceWorkingState,
  readAutoCloseDelayMinutes,
  resolvePunchInstant,
} from './utils/attendance-view.util';

export type AttendancePunches = {
  checkInAt?: string;
  checkOutAt?: string;
};

type AttendanceDrawerProps = {
  detail: AttendanceDetail;
  canManage: boolean;
  isBusy: boolean;
  onClose: () => void;
  onApproveFix: (fix: AttendancePendingFix, note: string) => void;
  onRefuseFix: (fix: AttendancePendingFix, note: string) => void;
  onCloseAtEnd: (record: AttendanceRecord) => void;
  // Resolves true once saved, so the form can close.
  onSaveTimes: (punches: AttendancePunches, note: string) => Promise<boolean>;
};

const HISTORY_DOT_COLORS = {
  green: SHIFT_TOKENS.green,
  red: SHIFT_TOKENS.red,
  blue: SHIFT_TOKENS.accent,
  gray: SHIFT_TOKENS.gray,
  orange: SHIFT_TOKENS.orange,
  yellow: SHIFT_TOKENS.yellow,
} as const;

const DetailRow = ({ label, value }: { label: string; value: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <span style={MY_SHIFT_LABEL_STYLE}>{label}</span>
    <span style={{ fontSize: 14, fontWeight: 600 }}>{value}</span>
  </div>
);

const readPunchInput = (instant: string | null, shiftDate: string): string =>
  instant === null ? '' : formatPunchTime(instant, shiftDate);

// Keyed by the shift id and its pending fix: another record, or a fix that a
// reload shows decided, starts with a fresh note and form.
export const AttendanceDrawer = ({
  detail,
  canManage,
  isBusy,
  onClose,
  onApproveFix,
  onRefuseFix,
  onCloseAtEnd,
  onSaveTimes,
}: AttendanceDrawerProps) => {
  const { record, pendingFix } = detail;
  const [isEditing, setIsEditing] = useState(false);
  const [note, setNote] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [formKey, setFormKey] = useState(0);
  const actions = readAttendanceDrawerActions({
    record,
    pendingFix,
    canManage,
  });
  const chip = readAttendanceChip(record, pendingFix !== null);
  const workingState = readAttendanceWorkingState(record, pendingFix !== null);

  const openEdit = () => {
    setCheckIn(
      readPunchInput(
        pendingFix?.proposedCheckInAt ?? record.checkInAt,
        record.date,
      ),
    );
    setCheckOut(
      readPunchInput(
        pendingFix?.proposedCheckOutAt ?? record.checkOutAt,
        record.date,
      ),
    );
    setFormKey((key) => key + 1);
    setIsEditing(true);
  };

  const saveTimes = async () => {
    if (record.startsAt === null || record.endsAt === null) {
      return;
    }

    const window = { startsAt: record.startsAt, endsAt: record.endsAt };
    const punches: AttendancePunches = {};

    for (const [field, text] of [
      ['checkInAt', checkIn],
      ['checkOutAt', checkOut],
    ] as const) {
      if (text.trim() === '') {
        continue;
      }

      const instant = resolvePunchInstant({ ...window, time: text });

      if (instant === null) {
        void enqueueSnackbar({
          variant: 'error',
          message: t('Enter times as HH:mm, like 19:02.'),
        });

        return;
      }

      punches[field] = instant;
    }

    if (await onSaveTimes(punches, note)) {
      setIsEditing(false);
    }
  };

  const approve = () => {
    if (actions.approve?.kind === 'FIX' && pendingFix !== null) {
      onApproveFix(pendingFix, note);
    } else if (actions.approve?.kind === 'CLOSE_AT_END') {
      onCloseAtEnd(record);
    }
  };

  const refuse = () => {
    if (pendingFix !== null) {
      onRefuseFix(pendingFix, note);
    }
  };

  const handlers = useRef({ approve, refuse, openEdit, saveTimes });

  handlers.current = { approve, refuse, openEdit, saveTimes };

  const readApproveLabel = (): string => {
    const approval = actions.approve;

    if (approval === null) {
      return t('Approve');
    }

    if (approval.checkOutAt !== null) {
      return t('Approve · out {time}', {
        time: formatPunchTime(approval.checkOutAt, record.date),
      });
    }

    return approval.kind === 'FIX' && approval.checkInAt !== null
      ? t('Approve · in {time}', {
          time: formatPunchTime(approval.checkInAt, record.date),
        })
      : t('Approve');
  };

  const shiftLine = [
    `${record.templateName ?? record.templateCode ?? ''} ${record.startTime ?? ''} – ${record.endTime ?? ''}`,
    readDayHeading(record.date),
    record.templateCode ?? '',
  ]
    .filter((part) => part.trim() !== '')
    .join(' · ');

  return (
    <section style={{ ...MY_SHIFT_CARD_STYLE, gap: 14, padding: 16 }}>
      <div style={{ alignItems: 'flex-start', display: 'flex', gap: 10 }}>
        <ShiftAvatar
          name={record.memberName ?? '?'}
          seed={record.memberId ?? record.id}
        />
        <div
          style={{
            display: 'flex',
            flex: 1,
            flexDirection: 'column',
            gap: 4,
            minWidth: 0,
          }}
        >
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            {record.memberName ?? '—'}
          </span>
          <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
            {shiftLine}
          </span>
          <div>
            <MyShiftChip label={chip.label} tone={chip.tone} />
          </div>
        </div>
        <ShiftButton
          variant="ghost"
          ariaLabel={t('Close')}
          startIcon={<IconX size={14} />}
          onClick={onClose}
        />
      </div>
      <div
        style={{
          display: 'grid',
          gap: 12,
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        }}
      >
        <DetailRow
          label={t('Check-in')}
          value={
            record.checkInAt === null
              ? t('None')
              : formatPunchTime(record.checkInAt, record.date)
          }
        />
        <DetailRow
          label={t('Check-out')}
          value={
            record.checkOutAt === null
              ? t('None')
              : formatPunchTime(record.checkOutAt, record.date)
          }
        />
        {record.autoClosedAt === null ? null : (
          <DetailRow
            key="auto-closed"
            label={t('Closed by the system')}
            value={t('{time} (+{minutes} min)', {
              time: formatPunchTime(record.autoClosedAt, record.date),
              minutes:
                readAutoCloseDelayMinutes(record) ??
                detail.autoCloseAfterMinutes,
            })}
          />
        )}
        <DetailRow
          label={
            pendingFix === null ? t('Counted hours') : t('Provisional hours')
          }
          value={
            workingState.kind === 'AWAITING_FIX'
              ? t('{hours} · awaiting approval', {
                  hours: formatDuration(record.workingMinutes ?? 0),
                })
              : readWorkingText(workingState)
          }
        />
      </div>
      {pendingFix === null ? null : (
        <div
          key={`fix-${pendingFix.requestId}`}
          style={{
            background: SHIFT_TOKENS.backgroundBlue,
            borderRadius: SHIFT_TOKENS.radius,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <span style={{ fontWeight: 600 }}>
              {t('Attendance fix request')}
            </span>
            <span
              style={{ color: SHIFT_TOKENS.textTertiary, marginLeft: 'auto' }}
            >
              {formatDayMonthTime(pendingFix.createdAt)}
            </span>
          </div>
          {pendingFix.proposedCheckInAt === null ? null : (
            <span key="in">
              {t('Proposed check-in: {time}', {
                time: formatPunchTime(
                  pendingFix.proposedCheckInAt,
                  record.date,
                ),
              })}
            </span>
          )}
          {pendingFix.proposedCheckOutAt === null ? null : (
            <span key="out">
              {t('Proposed check-out: {time}', {
                time: formatPunchTime(
                  pendingFix.proposedCheckOutAt,
                  record.date,
                ),
              })}
            </span>
          )}
          {pendingFix.proposedWorkingMinutes === null ? null : (
            <span key="counts">
              {t('Counts: {hours}', {
                hours: formatDuration(pendingFix.proposedWorkingMinutes),
              })}
            </span>
          )}
          {pendingFix.reason === null ? null : (
            <span
              key="reason"
              style={{ color: SHIFT_TOKENS.textSecondary, fontStyle: 'italic' }}
            >
              {`“${pendingFix.reason}”`}
            </span>
          )}
        </div>
      )}
      {detail.lastCrispReplyAt === null ? null : (
        <span
          key="crisp"
          style={{ color: SHIFT_TOKENS.greenText, fontSize: 12 }}
        >
          {t('Chatwoot check: last reply of this shift at {time}', {
            time: formatPunchTime(detail.lastCrispReplyAt, record.date),
          })}
        </span>
      )}
      {isEditing ? (
        <div
          key={`edit-${formKey}`}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', gap: 10 }}>
            <ShiftField label={t('Check-in')}>
              <ShiftTextInput
                ariaLabel={t('Check-in')}
                placeholder="HH:mm"
                value={checkIn}
                onChange={setCheckIn}
              />
            </ShiftField>
            <ShiftField label={t('Check-out')}>
              <ShiftTextInput
                ariaLabel={t('Check-out')}
                placeholder="HH:mm"
                value={checkOut}
                onChange={setCheckOut}
              />
            </ShiftField>
          </div>
          <span style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 11 }}>
            {t('24:00 is the midnight that ends the shift day.')}
          </span>
        </div>
      ) : null}
      {actions.canEdit && pendingFix !== null ? (
        <ShiftField key="note" label={t('Manager note (optional)')}>
          <ShiftTextArea
            ariaLabel={t('Manager note (optional)')}
            rows={2}
            value={note}
            onChange={setNote}
          />
        </ShiftField>
      ) : null}
      {isEditing ? (
        <div key="edit-actions" style={{ display: 'flex', gap: 8 }}>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy}
            onClick={() => void handlers.current.saveTimes()}
          >
            {pendingFix === null ? t('Save') : t('Approve with these times')}
          </ShiftButton>
          <ShiftButton onClick={() => setIsEditing(false)}>
            {t('Cancel')}
          </ShiftButton>
        </div>
      ) : actions.canEdit ? (
        <div
          key="actions"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
        >
          {actions.approve === null ? null : (
            <ShiftButton
              key="approve"
              variant="primary"
              isDisabled={isBusy}
              onClick={() => handlers.current.approve()}
            >
              {readApproveLabel()}
            </ShiftButton>
          )}
          <ShiftButton
            key="edit"
            isDisabled={isBusy}
            onClick={() => handlers.current.openEdit()}
          >
            {actions.approve === null ? t('Edit times') : t('Other times')}
          </ShiftButton>
          {actions.canRefuse ? (
            <ShiftButton
              key="refuse"
              variant="ghost"
              isDisabled={isBusy}
              onClick={() => handlers.current.refuse()}
            >
              <span style={{ color: SHIFT_TOKENS.redText }}>{t('Refuse')}</span>
            </ShiftButton>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{t('History')}</span>
        {detail.history.length === 0 ? (
          <span key="none" style={{ color: SHIFT_TOKENS.textTertiary }}>
            {t('Nothing recorded yet.')}
          </span>
        ) : (
          detail.history.map((entry) => (
            <div
              key={entry.id}
              style={{ alignItems: 'baseline', display: 'flex', gap: 8 }}
            >
              <span
                style={{
                  background: HISTORY_DOT_COLORS[readHistoryTone(entry.action)],
                  borderRadius: '50%',
                  flexShrink: 0,
                  height: 7,
                  width: 7,
                }}
              />
              <span
                style={{
                  color: SHIFT_TOKENS.textTertiary,
                  flexShrink: 0,
                  fontFamily: 'ui-monospace, Menlo, monospace',
                  fontSize: 11,
                }}
              >
                {formatDayMonthTime(entry.createdAt)}
              </span>
              <span style={{ fontSize: 12 }}>{readHistoryText(entry)}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
};
