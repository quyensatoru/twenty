import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import {
  type AttendanceMemberOption,
  type AttendanceTemplateOption,
} from '../../../types/attendance-overview';
import { computeShiftInstants } from '../../../utils/shift-instant.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextInput } from '../../components/shift-text-input';
import { formatCompactWindow } from '../my-shift/utils/my-shift-view.util';
import { resolvePunchInstant } from './utils/attendance-view.util';

export type ManualAttendanceInput = {
  memberId: string;
  shiftTemplateId: string;
  date: string;
  hours?: number;
  checkInAt: string;
  checkOutAt?: string;
};

type AttendanceManualModalProps = {
  members: AttendanceMemberOption[];
  templates: AttendanceTemplateOption[];
  today: string;
  isBusy: boolean;
  onClose: () => void;
  onSubmit: (input: ManualAttendanceInput) => void;
};

const hasVariableLength = (template: AttendanceTemplateOption): boolean =>
  template.minHours !== null &&
  template.maxHours !== null &&
  template.minHours !== template.maxHours;

// Mounted anew on each open, so the form always starts empty.
export const AttendanceManualModal = ({
  members,
  templates,
  today,
  isBusy,
  onClose,
  onSubmit,
}: AttendanceManualModalProps) => {
  const [memberId, setMemberId] = useState(members[0]?.memberId ?? '');
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '');
  const [date, setDate] = useState(today);
  const [hours, setHours] = useState('');
  const [checkIn, setCheckIn] = useState(templates[0]?.startTime ?? '');
  const [checkOut, setCheckOut] = useState(templates[0]?.endTime ?? '');
  const [timesKey, setTimesKey] = useState(0);
  const template = templates.find((option) => option.id === templateId);

  const selectTemplate = (nextTemplateId: string) => {
    const next = templates.find((option) => option.id === nextTemplateId);

    setTemplateId(nextTemplateId);
    setCheckIn(next?.startTime ?? '');
    setCheckOut(next?.endTime ?? '');
    setHours('');
    setTimesKey((key) => key + 1);
  };

  const submit = () => {
    if (template === undefined || memberId === '') {
      return;
    }

    const window = computeShiftInstants({
      date,
      startTime: template.startTime,
      endTime: template.endTime,
    });
    const checkInAt = resolvePunchInstant({ ...window, time: checkIn });
    const checkOutAt =
      checkOut.trim() === ''
        ? undefined
        : resolvePunchInstant({ ...window, time: checkOut });

    if (checkInAt === null || checkOutAt === null) {
      void enqueueSnackbar({
        variant: 'error',
        message: t('Enter times as HH:mm, like 19:02.'),
      });

      return;
    }

    onSubmit({
      memberId,
      shiftTemplateId: template.id,
      date,
      hours:
        hasVariableLength(template) && hours.trim() !== ''
          ? Number(hours)
          : undefined,
      checkInAt,
      checkOutAt,
    });
  };

  const handlers = useRef({ submit });

  handlers.current = { submit };

  return (
    <ShiftModal
      title={t('Add a manual record')}
      subtitle={t(
        'For a shift worked without a check-in. It is marked Manual and counted like any other.',
      )}
      onClose={onClose}
      width={480}
      footer={
        <>
          <ShiftButton onClick={onClose}>{t('Cancel')}</ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy || template === undefined || memberId === ''}
            onClick={() => handlers.current.submit()}
          >
            {t('Add record')}
          </ShiftButton>
        </>
      }
    >
      <ShiftField label="CS">
        <ShiftSelect
          ariaLabel="CS"
          value={memberId}
          options={members.map((member) => ({
            value: member.memberId,
            label: member.memberName ?? member.memberId,
          }))}
          onChange={setMemberId}
        />
      </ShiftField>
      <ShiftField label={t('Shift')}>
        <ShiftSelect
          ariaLabel={t('Shift')}
          value={templateId}
          options={templates.map((option) => ({
            value: option.id,
            label: `${option.name} ${formatCompactWindow(option.startTime, option.endTime)} · ${option.code}`,
          }))}
          onChange={(value) => selectTemplate(value)}
        />
      </ShiftField>
      <ShiftField label={t('Date')}>
        <ShiftTextInput
          ariaLabel={t('Date')}
          type="date"
          value={date}
          onChange={setDate}
        />
      </ShiftField>
      {template !== undefined && hasVariableLength(template) ? (
        <ShiftField
          key={`hours-${timesKey}`}
          label={t('Hours')}
          hint={t('From {minimum}h to {maximum}h.', {
            minimum: template.minHours ?? 0,
            maximum: template.maxHours ?? 0,
          })}
        >
          <ShiftTextInput
            ariaLabel={t('Hours')}
            value={hours}
            onChange={setHours}
          />
        </ShiftField>
      ) : null}
      <div key={`times-${timesKey}`} style={{ display: 'flex', gap: 10 }}>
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
    </ShiftModal>
  );
};
