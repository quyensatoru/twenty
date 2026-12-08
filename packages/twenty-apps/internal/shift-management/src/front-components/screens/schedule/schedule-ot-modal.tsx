import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import {
  type ScheduleMemberOption,
  type ScheduleOtTemplate,
} from '../../../types/schedule-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextInput } from '../../components/shift-text-input';

const NO_TEMPLATE = 'none';

export type ScheduleOtInput = {
  memberId: string;
  date: string;
  startTime: string;
  endTime: string;
  shiftTemplateId: string | null;
};

type ScheduleOtModalProps = {
  members: ScheduleMemberOption[];
  otTemplates: ScheduleOtTemplate[];
  defaultDate: string;
  isBusy: boolean;
  onSubmit: (input: ScheduleOtInput) => void;
  onClose: () => void;
};

export const ScheduleOtModal = ({
  members,
  otTemplates,
  defaultDate,
  isBusy,
  onSubmit,
  onClose,
}: ScheduleOtModalProps) => {
  const [memberId, setMemberId] = useState(members[0]?.memberId ?? '');
  const [date, setDate] = useState(defaultDate);
  const [templateId, setTemplateId] = useState(NO_TEMPLATE);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const pickTemplate = (nextTemplateId: string) => {
    const template = otTemplates.find(
      (candidate) => candidate.id === nextTemplateId,
    );

    setTemplateId(nextTemplateId);

    if (template !== undefined) {
      setStartTime(template.startTime);
      setEndTime(template.endTime);
    }
  };

  const isComplete =
    memberId !== '' && date !== '' && startTime !== '' && endTime !== '';

  return (
    <ShiftModal
      title={t('Add an OT shift')}
      subtitle={t(
        'OT is paid apart and does not count toward the weekly minimum.',
      )}
      onClose={onClose}
      footer={
        <>
          <ShiftButton onClick={onClose}>{t('Cancel')}</ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy || !isComplete}
            onClick={() => {
              if (isComplete) {
                onSubmit({
                  memberId,
                  date,
                  startTime,
                  endTime,
                  shiftTemplateId:
                    templateId === NO_TEMPLATE ? null : templateId,
                });
              }
            }}
          >
            {t('Add OT')}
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
      <ShiftField label={t('Date')}>
        <ShiftTextInput
          ariaLabel={t('Date')}
          type="date"
          value={date}
          onChange={setDate}
        />
      </ShiftField>
      <ShiftField label={t('OT template')}>
        <ShiftSelect
          ariaLabel={t('OT template')}
          value={templateId}
          options={[
            { value: NO_TEMPLATE, label: t('No template, free hours') },
            ...otTemplates.map((template) => ({
              value: template.id,
              label: `${template.name} · ${template.startTime}–${template.endTime}`,
            })),
          ]}
          onChange={pickTemplate}
        />
      </ShiftField>
      {/* A template fills the times programmatically; the key remounts the
          inputs so the sandbox shows the new values. */}
      <div key={`times-${templateId}`} style={{ display: 'flex', gap: 12 }}>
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
