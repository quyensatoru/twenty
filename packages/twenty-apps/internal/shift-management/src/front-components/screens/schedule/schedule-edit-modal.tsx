import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../../../constants/week-day-indexes-by-day-kind';
import {
  type ScheduleMemberOption,
  type ScheduleTableRow,
} from '../../../types/schedule-overview';
import { formatDayMonth } from '../../../utils/format-day-month.util';
import { isRealIsoDate } from '../../../utils/is-real-iso-date.util';
import { getWeekdayIndex } from '../../../utils/shift-calendar.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { readWeekdayLabel } from '../register/register-labels';

export type ScheduleEditItem = {
  shiftId: string;
  memberId: string;
  memberName: string | null;
  date: string;
  templateId: string | null;
  startTime: string;
  endTime: string;
  source: string | null;
};

export type ScheduleEditInput = {
  shiftId: string;
  memberId: string | null;
  shiftTemplateId: string | null;
  date: string;
  startTime: string;
  endTime: string;
};

export type ScheduleEditTemplates = {
  weekday: ScheduleTableRow[];
  weekend: ScheduleTableRow[];
};

type ScheduleEditModalProps = {
  item: ScheduleEditItem;
  members: ScheduleMemberOption[];
  templates: ScheduleEditTemplates;
  isBusy: boolean;
  onSubmit: (input: ScheduleEditInput) => void;
  onClose: () => void;
};

const readTemplatesOn = (
  date: string,
  templates: ScheduleEditTemplates,
): ScheduleTableRow[] => {
  if (!isRealIsoDate(date)) {
    return [];
  }

  const rows = WEEK_DAY_INDEXES_BY_DAY_KIND.WEEKEND.includes(
    getWeekdayIndex(date),
  )
    ? templates.weekend
    : templates.weekday;

  return rows.filter((row) => row.templateId !== null);
};

export const ScheduleEditModal = ({
  item,
  members,
  templates,
  isBusy,
  onSubmit,
  onClose,
}: ScheduleEditModalProps) => {
  const isOt = item.source === 'OT';
  const [memberId, setMemberId] = useState(item.memberId);
  const [date, setDate] = useState(item.date);
  const [templateId, setTemplateId] = useState(item.templateId ?? '');
  const [startTime, setStartTime] = useState(item.startTime);
  const [endTime, setEndTime] = useState(item.endTime);
  // Bumped when a template fills the times, so the sandbox remounts the inputs.
  const [timesVersion, setTimesVersion] = useState(0);
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);

  const templatesOnDate = readTemplatesOn(date, templates);

  const fillTimesFrom = (row: ScheduleTableRow | undefined) => {
    setTemplateId(row?.templateId ?? '');

    if (row !== undefined && row.startTime !== null && row.endTime !== null) {
      setStartTime(row.startTime);
      setEndTime(row.endTime);
      setTimesVersion((version) => version + 1);
    }
  };

  const pickTemplate = (nextTemplateId: string) =>
    fillTimesFrom(
      templatesOnDate.find((row) => row.templateId === nextTemplateId),
    );

  const pickDate = (nextDate: string) => {
    setDate(nextDate);

    if (isOt) {
      return;
    }

    const nextTemplates = readTemplatesOn(nextDate, templates);

    if (!nextTemplates.some((row) => row.templateId === templateId)) {
      fillTimesFrom(nextTemplates[0]);
    }
  };

  const memberOptions = members.some(
    (member) => member.memberId === item.memberId,
  )
    ? members
    : [{ memberId: item.memberId, memberName: item.memberName }, ...members];

  const isComplete =
    memberId !== '' &&
    isRealIsoDate(date) &&
    startTime !== '' &&
    endTime !== '' &&
    (isOt || templateId !== '');

  const save = () => {
    if (isComplete) {
      onSubmit({
        shiftId: item.shiftId,
        memberId,
        shiftTemplateId: isOt ? item.templateId : templateId,
        date,
        startTime,
        endTime,
      });
    }
  };

  const remove = () =>
    onSubmit({
      shiftId: item.shiftId,
      memberId: null,
      shiftTemplateId: null,
      date: item.date,
      startTime: item.startTime,
      endTime: item.endTime,
    });

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ pickTemplate, pickDate, save, remove });

  handlers.current = { pickTemplate, pickDate, save, remove };

  const footer = isConfirmingRemove ? (
    <>
      <span
        key="confirm-text"
        style={{
          alignSelf: 'center',
          color: SHIFT_TOKENS.textSecondary,
          flex: 1,
        }}
      >
        {t('Remove {name} from this shift?', {
          name: item.memberName ?? 'CS',
        })}
      </span>
      <ShiftButton
        key="confirm-cancel"
        isDisabled={isBusy}
        onClick={() => setIsConfirmingRemove(false)}
      >
        {t('Cancel')}
      </ShiftButton>
      <ShiftButton
        key="confirm-remove"
        variant="danger"
        isDisabled={isBusy}
        onClick={() => handlers.current.remove()}
      >
        {t('Remove')}
      </ShiftButton>
    </>
  ) : (
    <>
      <ShiftButton
        key="remove"
        variant="ghost"
        isDisabled={isBusy}
        onClick={() => setIsConfirmingRemove(true)}
      >
        {t('Remove CS from the shift')}
      </ShiftButton>
      <div key="spacer" style={{ flex: 1 }} />
      <ShiftButton key="cancel" isDisabled={isBusy} onClick={onClose}>
        {t('Cancel')}
      </ShiftButton>
      <ShiftButton
        key="save"
        variant="primary"
        isDisabled={isBusy || !isComplete}
        onClick={() => handlers.current.save()}
      >
        {t('Save')}
      </ShiftButton>
    </>
  );

  return (
    <ShiftModal
      title={t('Edit shift')}
      subtitle={t(
        '{day} {date}, {startTime}–{endTime}. The CS who loses or gets the shift is told in the app and on Mattermost.',
        {
          day: readWeekdayLabel(item.date),
          date: formatDayMonth(item.date),
          startTime: item.startTime,
          endTime: item.endTime,
        },
      )}
      onClose={onClose}
      footer={footer}
    >
      <ShiftField label="CS">
        <ShiftSelect
          ariaLabel="CS"
          value={memberId}
          options={memberOptions.map((member) => ({
            value: member.memberId,
            label: member.memberName ?? member.memberId,
          }))}
          onChange={setMemberId}
        />
      </ShiftField>
      <ShiftField label={t('Date')}>
        <ShiftTextInput
          ariaLabel={t('Date')}
          type="date"
          value={date}
          onChange={(value) => handlers.current.pickDate(value)}
        />
      </ShiftField>
      {isOt ? null : (
        <ShiftField key="template" label={t('Shift')}>
          <ShiftSelect
            key={`template-${date}-${templateId}`}
            ariaLabel={t('Shift')}
            value={templateId}
            options={templatesOnDate.map((row) => ({
              value: row.templateId ?? '',
              label: `${row.name} · ${row.startTime ?? ''}–${row.endTime ?? ''}`,
            }))}
            onChange={(value) => handlers.current.pickTemplate(value)}
          />
        </ShiftField>
      )}
      <div key={`times-${timesVersion}`} style={{ display: 'flex', gap: 12 }}>
        <ShiftField label={t('Start')}>
          <ShiftTextInput
            ariaLabel={t('Start')}
            placeholder="HH:mm"
            value={startTime}
            onChange={setStartTime}
          />
        </ShiftField>
        <ShiftField label={t('End')}>
          <ShiftTextInput
            ariaLabel={t('End')}
            placeholder="HH:mm"
            value={endTime}
            onChange={setEndTime}
          />
        </ShiftField>
      </div>
    </ShiftModal>
  );
};
