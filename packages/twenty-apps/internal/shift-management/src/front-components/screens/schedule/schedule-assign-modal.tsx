import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import {
  type ScheduleEmptySlot,
  type ScheduleMemberOption,
} from '../../../types/schedule-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { readEmptySlotLabel } from './schedule-banners';

export type ScheduleAssignInput = {
  slot: ScheduleEmptySlot;
  memberId: string;
};

type ScheduleAssignModalProps = {
  emptySlots: ScheduleEmptySlot[];
  initialSlotKey?: string | null;
  members: ScheduleMemberOption[];
  isBusy: boolean;
  onSubmit: (input: ScheduleAssignInput) => void;
  onClose: () => void;
};

export const ScheduleAssignModal = ({
  emptySlots,
  initialSlotKey = null,
  members,
  isBusy,
  onSubmit,
  onClose,
}: ScheduleAssignModalProps) => {
  const [slotKey, setSlotKey] = useState(
    initialSlotKey ?? emptySlots[0]?.key ?? '',
  );
  const [memberId, setMemberId] = useState(members[0]?.memberId ?? '');
  const slot = emptySlots.find((candidate) => candidate.key === slotKey);

  return (
    <ShiftModal
      title={t('Assign CS to an empty shift')}
      subtitle={t(
        'The CS is told in the app and on Mattermost. The weekly maximum is not enforced here.',
      )}
      onClose={onClose}
      footer={
        <>
          <ShiftButton onClick={onClose}>{t('Cancel')}</ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy || slot === undefined || memberId === ''}
            onClick={() => {
              if (slot !== undefined && memberId !== '') {
                onSubmit({ slot, memberId });
              }
            }}
          >
            {t('Assign')}
          </ShiftButton>
        </>
      }
    >
      <ShiftField label={t('Shift')}>
        <ShiftSelect
          ariaLabel={t('Shift')}
          value={slotKey}
          options={emptySlots.map((candidate) => ({
            value: candidate.key,
            label: `${candidate.templateName} · ${readEmptySlotLabel(candidate)}`,
          }))}
          onChange={setSlotKey}
        />
      </ShiftField>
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
    </ShiftModal>
  );
};
