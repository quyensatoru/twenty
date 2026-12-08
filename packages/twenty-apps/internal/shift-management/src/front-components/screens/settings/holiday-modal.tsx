import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import { CS_SHIFT_HOLIDAYS_SAVE_ROUTE_PATH } from '../../../constants/route-paths';
import { type SpecialDayRow } from '../../../types/special-day-row';
import { ShiftButton } from '../../components/shift-button';
import { ShiftField } from '../../components/shift-field';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftSelect } from '../../components/shift-select';
import { ShiftTextInput } from '../../components/shift-text-input';
import { postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { SettingsFormError } from './settings-layout';
import { SettingsToggleField } from './settings-toggle-field';
import {
  buildHolidayForm,
  type HolidayForm,
  type HolidayMultiplier,
  readHolidayPayload,
} from './utils/holiday-form.util';

type HolidayModalProps = {
  holiday: SpecialDayRow | null;
  onClose: () => void;
  onChanged: () => void;
};

const MULTIPLIER_OPTIONS: { value: HolidayMultiplier; label: string }[] = [
  { value: '1.5', label: '×1.5' },
  { value: '2', label: '×2' },
];

export const HolidayModal = ({
  holiday,
  onClose,
  onChanged,
}: HolidayModalProps) => {
  const [form, setForm] = useState<HolidayForm>(() =>
    buildHolidayForm(holiday),
  );
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const holidayId = holiday?.id ?? null;

  const save = async () => {
    const outcome = readHolidayPayload(form, holidayId);

    if (!outcome.ok) {
      setError(t(outcome.error.message, outcome.error.values));
      return;
    }

    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsBusy(true);
    setError(null);

    try {
      await postAppRoute(CS_SHIFT_HOLIDAYS_SAVE_ROUTE_PATH, outcome.payload);
      void enqueueSnackbar({
        variant: 'success',
        message: t('Holiday saved.'),
      });
      onChanged();
    } catch (saveError) {
      setError(readErrorText(saveError));
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef({ save });

  handlers.current = { save };

  return (
    <ShiftModal
      title={holidayId === null ? t('Add holiday') : t('Edit holiday')}
      onClose={onClose}
      footer={
        <>
          <ShiftButton isDisabled={isBusy} onClick={onClose}>
            {t('Cancel')}
          </ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={isBusy}
            onClick={() => void handlers.current.save()}
          >
            {t('Save')}
          </ShiftButton>
        </>
      }
    >
      <ShiftField label={t('Date')}>
        <ShiftTextInput
          type="date"
          ariaLabel={t('Date')}
          value={form.date}
          onChange={(value) =>
            setForm((current) => ({ ...current, date: value }))
          }
        />
      </ShiftField>
      <ShiftField label={t('Holiday name')}>
        <ShiftTextInput
          ariaLabel={t('Holiday name')}
          value={form.name}
          onChange={(value) =>
            setForm((current) => ({ ...current, name: value }))
          }
        />
      </ShiftField>
      <ShiftField label={t('Pay multiplier')}>
        <ShiftSelect<HolidayMultiplier>
          ariaLabel={t('Pay multiplier')}
          value={form.multiplier}
          options={MULTIPLIER_OPTIONS}
          onChange={(multiplier) =>
            setForm((current) => ({ ...current, multiplier }))
          }
        />
      </ShiftField>
      <SettingsToggleField
        label={t('Applies')}
        hint={t(
          'Holidays are never deleted: switch one off to stop applying it.',
        )}
        isOn={form.isActive}
        onToggle={() =>
          setForm((current) => ({ ...current, isActive: !current.isActive }))
        }
      />
      {error === null ? null : <SettingsFormError key="error" text={error} />}
    </ShiftModal>
  );
};
