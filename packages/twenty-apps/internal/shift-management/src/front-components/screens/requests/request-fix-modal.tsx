import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import { type RequestView } from '../../../types/requests-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftTextArea } from '../../components/shift-text-area';
import { ShiftTextInput } from '../../components/shift-text-input';
import {
  formatPunchTime,
  resolvePunchInstant,
} from '../attendance/utils/attendance-view.util';
import { readShiftLine } from './requests-labels';

export type FixDecision = {
  checkInAt?: string;
  checkOutAt?: string;
  note: string;
};

type RequestFixModalProps = {
  request: RequestView;
  isBusy: boolean;
  onClose: () => void;
  onApprove: (decision: FixDecision) => void;
};

const readPunchInput = (instant: string | null, date: string): string =>
  instant === null ? '' : formatPunchTime(instant, date);

// "Sửa giờ" on an attendance fix: approve it with the times the manager sets.
export const RequestFixModal = ({
  request,
  isBusy,
  onClose,
  onApprove,
}: RequestFixModalProps) => {
  const shift = request.shift;
  const date = shift?.date ?? '';
  const [checkIn, setCheckIn] = useState(
    readPunchInput(request.proposedCheckInAt ?? shift?.checkInAt ?? null, date),
  );
  const [checkOut, setCheckOut] = useState(
    readPunchInput(
      request.proposedCheckOutAt ?? shift?.checkOutAt ?? null,
      date,
    ),
  );
  const [note, setNote] = useState('');

  const approve = () => {
    if (shift === null || shift.startsAt === null || shift.endsAt === null) {
      return;
    }

    const window = { startsAt: shift.startsAt, endsAt: shift.endsAt };
    const decision: FixDecision = { note };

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

      decision[field] = instant;
    }

    onApprove(decision);
  };

  const handlers = useRef({ approve });

  handlers.current = { approve };

  return (
    <ShiftModal
      title={t('Approve with other times')}
      subtitle={`${request.requesterName ?? '—'} · ${readShiftLine(shift)}`}
      onClose={onClose}
      footer={
        <>
          <ShiftButton onClick={onClose}>{t('Cancel')}</ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy}
            onClick={() => handlers.current.approve()}
          >
            {t('Approve with these times')}
          </ShiftButton>
        </>
      }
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
      <ShiftField label={t('Manager note (optional)')}>
        <ShiftTextArea
          ariaLabel={t('Manager note (optional)')}
          rows={2}
          value={note}
          onChange={setNote}
        />
      </ShiftField>
    </ShiftModal>
  );
};
