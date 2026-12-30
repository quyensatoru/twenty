import { t, useLocale } from 'twenty-sdk/front-component';
import { IconCalendarDue } from 'twenty-ui/icon';

import { type CalendarDay } from '../../utils/calendar-day';
import { getDaysLate } from '../../utils/contact-next-step';
import { formatDay } from '../utils/format-date';
import { BdButton } from './bd-button';
import { BdDatePicker } from './bd-date-picker';
import { BD_TOKENS } from './bd-theme';

type FollowUpDateProps = { day: CalendarDay | null; emptyLabel?: string };

export const FollowUpDate = ({ day, emptyLabel }: FollowUpDateProps) => {
  const locale = useLocale();

  if (day === null) {
    return (
      <span style={{ color: BD_TOKENS.textTertiary }}>
        {emptyLabel ?? t('Not set')}
      </span>
    );
  }

  const isLate = getDaysLate(day, new Date()) > 0;

  return (
    <span
      title={isLate ? t('Overdue') : undefined}
      style={
        isLate
          ? {
              color: BD_TOKENS.danger,
              fontWeight: BD_TOKENS.fontWeightMedium,
            }
          : undefined
      }
    >
      {formatDay(day, locale)}
    </span>
  );
};

type FollowUpButtonProps = {
  day: CalendarDay | null;
  onChange: (day: CalendarDay | null) => void;
  label?: string;
  title?: string;
  size?: 'sm' | 'md';
  isDisabled?: boolean;
};

export const FollowUpButton = ({
  day,
  onChange,
  label,
  title,
  size = 'md',
  isDisabled = false,
}: FollowUpButtonProps) => (
  <BdDatePicker
    day={day}
    canClear
    triggerHeight={size === 'sm' ? 24 : 32}
    onChange={onChange}
    renderTrigger={({ toggle }) => (
      <BdButton
        variant="outline"
        color="neutral"
        size={size}
        title={title}
        disabled={isDisabled}
        startIcon={<IconCalendarDue size={size === 'sm' ? 14 : 16} />}
        onClick={toggle}
      >
        {label ?? t('Set follow-up')}
      </BdButton>
    )}
  />
);
