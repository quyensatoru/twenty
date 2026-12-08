import { t } from 'twenty-sdk/front-component';
import { IconEdit, IconPlus } from 'twenty-ui/icon';

import { type SpecialDayRow } from '../../../types/special-day-row';
import { ShiftButton } from '../../components/shift-button';
import { ShiftTag } from '../../components/shift-tag';
import {
  SettingsCell,
  SettingsEmptyRow,
  SettingsSection,
  SettingsTable,
} from './settings-layout';
import { formatHolidayDate, sortHolidays } from './utils/holiday-form.util';

type HolidaysSectionProps = {
  holidays: SpecialDayRow[];
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (holidayId: string) => void;
};

export const HolidaysSection = ({
  holidays,
  canEdit,
  onAdd,
  onEdit,
}: HolidaysSectionProps) => {
  const columnCount = canEdit ? 4 : 3;

  return (
    <SettingsSection
      title={t('Holidays & pay multipliers')}
      actions={
        canEdit ? (
          <ShiftButton
            key="add-holiday"
            startIcon={<IconPlus size={14} />}
            onClick={onAdd}
          >
            {t('Add holiday')}
          </ShiftButton>
        ) : null
      }
    >
      <SettingsTable
        minWidth={520}
        headers={[
          t('Date'),
          t('Holiday name'),
          t('Pay multiplier'),
          ...(canEdit ? [''] : []),
        ]}
      >
        {holidays.length === 0 ? (
          <SettingsEmptyRow
            colSpan={columnCount}
            text={t('No holidays yet.')}
          />
        ) : (
          sortHolidays(holidays).map((holiday) => {
            const date = formatHolidayDate(holiday);

            return (
              <tr
                key={holiday.id}
                style={{ opacity: holiday.isActive ? 1 : 0.6 }}
              >
                <SettingsCell>
                  {date.kind === 'DATE'
                    ? date.text
                    : t('{date} every year', { date: date.text })}
                </SettingsCell>
                <SettingsCell>
                  <span
                    style={{
                      alignItems: 'center',
                      display: 'inline-flex',
                      gap: 6,
                    }}
                  >
                    {holiday.name}
                    {holiday.isActive ? null : (
                      <ShiftTag key="off" label={t('Off')} tone="gray" />
                    )}
                  </span>
                </SettingsCell>
                <SettingsCell>
                  <ShiftTag
                    label={`×${holiday.multiplier}`}
                    tone={holiday.multiplier >= 2 ? 'red' : 'orange'}
                  />
                </SettingsCell>
                {canEdit ? (
                  <SettingsCell
                    key="edit"
                    style={{ textAlign: 'right', width: 1 }}
                  >
                    <ShiftButton
                      variant="ghost"
                      ariaLabel={t('Edit {name}', { name: holiday.name })}
                      title={t('Edit')}
                      startIcon={<IconEdit size={14} />}
                      onClick={() => onEdit(holiday.id)}
                    />
                  </SettingsCell>
                ) : null}
              </tr>
            );
          })
        )}
      </SettingsTable>
    </SettingsSection>
  );
};
