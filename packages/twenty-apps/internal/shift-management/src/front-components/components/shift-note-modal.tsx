import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { ShiftButton } from './shift-button';
import { ShiftField } from './shift-field';
import { ShiftModal } from './shift-modal';
import { ShiftTextArea } from './shift-text-area';

type ShiftNoteModalProps = {
  title: string;
  subtitle?: string;
  noteLabel: string;
  placeholder?: string;
  hint?: string;
  submitLabel: string;
  isBusy: boolean;
  onClose: () => void;
  onSubmit: (note: string) => void;
};

// A modal around one required note (a reason, a dispute, a reply). Key it by
// its target so a new target starts with an empty note.
export const ShiftNoteModal = ({
  title,
  subtitle,
  noteLabel,
  placeholder,
  hint,
  submitLabel,
  isBusy,
  onClose,
  onSubmit,
}: ShiftNoteModalProps) => {
  const [note, setNote] = useState('');
  const isEmpty = note.trim() === '';

  const submit = () => {
    if (note.trim() !== '') {
      onSubmit(note.trim());
    }
  };

  const handlers = useRef({ submit, onClose });

  handlers.current = { submit, onClose };

  return (
    <ShiftModal
      title={title}
      subtitle={subtitle}
      onClose={() => handlers.current.onClose()}
      footer={
        <>
          <ShiftButton onClick={() => handlers.current.onClose()}>
            {t('Cancel')}
          </ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy || isEmpty}
            onClick={() => handlers.current.submit()}
          >
            {submitLabel}
          </ShiftButton>
        </>
      }
    >
      <ShiftField label={noteLabel} hint={hint}>
        <ShiftTextArea
          ariaLabel={noteLabel}
          placeholder={placeholder}
          rows={3}
          value={note}
          onChange={setNote}
        />
      </ShiftField>
    </ShiftModal>
  );
};
