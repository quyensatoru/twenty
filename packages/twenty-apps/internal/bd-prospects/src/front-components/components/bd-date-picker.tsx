import { type ReactNode, useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import { IconChevronLeft, IconChevronRight } from 'twenty-ui/icon';

import {
  addDays,
  addMonths,
  type CalendarDay,
  fromCalendarDay,
  getMonthGrid,
  getNextMonday,
  toCalendarDay,
} from '../../utils/calendar-day';
import { formatMonth, getWeekdayLabels } from '../utils/format-date';
import { BdButton } from './bd-button';
import { BdTextField } from './bd-text-field';
import { BD_TOKENS, spacing } from './bd-theme';

const PANEL_WIDTH = 256;
const TRIGGER_GAP = 4;

type BdCalendarProps = {
  day: CalendarDay | null;
  onSelect: (day: CalendarDay | null) => void;
  canClear: boolean;
  shortcuts: { label: string; day: CalendarDay }[];
  footer?: ReactNode;
};

const BdCalendar = ({
  day,
  onSelect,
  canClear,
  shortcuts,
  footer,
}: BdCalendarProps) => {
  const locale = useLocale();
  const today = toCalendarDay(new Date());
  const [shownMonth, setShownMonth] = useState(day ?? today);
  const [hoveredDay, setHoveredDay] = useState<CalendarDay | null>(null);
  const month = fromCalendarDay(shownMonth).getMonth();

  return (
    <div
      style={{
        background: BD_TOKENS.background,
        border: `1px solid ${BD_TOKENS.border}`,
        borderRadius: BD_TOKENS.radius,
        boxShadow: BD_TOKENS.shadow,
        boxSizing: 'border-box',
        color: BD_TOKENS.textPrimary,
        fontFamily: BD_TOKENS.fontFamily,
        fontSize: BD_TOKENS.fontSizeMd,
        padding: spacing(2),
        width: PANEL_WIDTH,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: spacing(1),
          paddingBottom: spacing(2),
        }}
      >
        {shortcuts.map((shortcut) => (
          <BdButton
            key={shortcut.label}
            variant={shortcut.day === day ? 'soft' : 'outline'}
            color={shortcut.day === day ? 'accent' : 'neutral'}
            size="sm"
            onClick={() => onSelect(shortcut.day)}
          >
            {shortcut.label}
          </BdButton>
        ))}
      </div>
      <div
        style={{
          alignItems: 'center',
          borderTop: `1px solid ${BD_TOKENS.borderLight}`,
          display: 'flex',
          justifyContent: 'space-between',
          paddingTop: spacing(1),
        }}
      >
        <BdButton
          variant="ghost"
          color="neutral"
          size="sm"
          aria-label={t('Previous month')}
          startIcon={<IconChevronLeft size={16} />}
          onClick={() => setShownMonth(addMonths(shownMonth, -1))}
        />
        <span style={{ fontWeight: BD_TOKENS.fontWeightMedium }}>
          {formatMonth(shownMonth, locale)}
        </span>
        <BdButton
          variant="ghost"
          color="neutral"
          size="sm"
          aria-label={t('Next month')}
          startIcon={<IconChevronRight size={16} />}
          onClick={() => setShownMonth(addMonths(shownMonth, 1))}
        />
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          textAlign: 'center',
        }}
      >
        {getWeekdayLabels(locale).map((label, index) => (
          <span
            key={index}
            aria-hidden="true"
            style={{
              color: BD_TOKENS.textLight,
              fontSize: BD_TOKENS.fontSizeSm,
              lineHeight: '24px',
            }}
          >
            {label}
          </span>
        ))}
        {getMonthGrid(shownMonth).map((gridDay) => {
          const isSelected = gridDay === day;

          return (
            <button
              key={gridDay}
              type="button"
              aria-label={new Intl.DateTimeFormat(locale, {
                dateStyle: 'long',
              }).format(fromCalendarDay(gridDay))}
              aria-pressed={isSelected}
              onMouseEnter={() => setHoveredDay(gridDay)}
              onMouseLeave={() => setHoveredDay(null)}
              onClick={() => onSelect(gridDay)}
              style={{
                background: isSelected
                  ? BD_TOKENS.accent
                  : hoveredDay === gridDay
                    ? BD_TOKENS.backgroundHover
                    : 'transparent',
                border: 'none',
                borderRadius: BD_TOKENS.radiusSmall,
                color: isSelected
                  ? '#ffffff'
                  : gridDay === today
                    ? BD_TOKENS.accent
                    : fromCalendarDay(gridDay).getMonth() === month
                      ? BD_TOKENS.textPrimary
                      : BD_TOKENS.textLight,
                cursor: 'pointer',
                fontFamily: BD_TOKENS.fontFamily,
                fontSize: BD_TOKENS.fontSizeMd,
                fontWeight:
                  isSelected || gridDay === today
                    ? BD_TOKENS.fontWeightMedium
                    : undefined,
                height: 28,
                padding: 0,
              }}
            >
              {fromCalendarDay(gridDay).getDate()}
            </button>
          );
        })}
      </div>
      {footer}
      {canClear && day !== null && (
        <div
          style={{
            borderTop: `1px solid ${BD_TOKENS.borderLight}`,
            marginTop: spacing(1),
            paddingTop: spacing(1),
          }}
        >
          <BdButton
            variant="ghost"
            color="neutral"
            size="sm"
            onClick={() => onSelect(null)}
          >
            {t('Clear date')}
          </BdButton>
        </div>
      )}
    </div>
  );
};

type BdDatePickerProps = {
  day: CalendarDay | null;
  onChange: (day: CalendarDay | null) => void;
  // Draws the control that opens the calendar.
  renderTrigger: (props: { isOpen: boolean; toggle: () => void }) => ReactNode;
  triggerHeight?: number;
  canClear?: boolean;
  isPast?: boolean;
  time?: string;
  onTimeChange?: (time: string) => void;
};

export const BdDatePicker = ({
  day,
  onChange,
  renderTrigger,
  triggerHeight = 24,
  canClear = false,
  isPast = false,
  time,
  onTimeChange,
}: BdDatePickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const today = toCalendarDay(new Date());
  const shortcuts = isPast
    ? [
        { label: t('Yesterday'), day: addDays(today, -1) },
        { label: t('Today'), day: today },
        { label: t('Tomorrow'), day: addDays(today, 1) },
      ]
    : [
        { label: t('Today'), day: today },
        { label: t('Tomorrow'), day: addDays(today, 1) },
        { label: t('In 3 days'), day: addDays(today, 3) },
        { label: t('Next Monday'), day: getNextMonday(today) },
        { label: t('In 2 weeks'), day: addDays(today, 14) },
      ];

  return (
    <span
      onClick={(event) => event.stopPropagation()}
      style={{ display: 'inline-flex', maxWidth: '100%', position: 'relative' }}
    >
      {renderTrigger({ isOpen, toggle: () => setIsOpen(!isOpen) })}
      {isOpen && (
        <twenty-overlay
          offsetY={triggerHeight + TRIGGER_GAP}
          onClose={() => setIsOpen(false)}
        >
          <BdCalendar
            day={day}
            canClear={canClear}
            shortcuts={shortcuts}
            onSelect={(nextDay) => {
              onChange(nextDay);

              // With a time still to pick, choosing the day is not the end.
              if (onTimeChange === undefined) {
                setIsOpen(false);
              }
            }}
            footer={
              time !== undefined &&
              onTimeChange !== undefined && (
                <div
                  style={{
                    alignItems: 'center',
                    borderTop: `1px solid ${BD_TOKENS.borderLight}`,
                    display: 'flex',
                    gap: spacing(2),
                    marginTop: spacing(1),
                    paddingTop: spacing(2),
                  }}
                >
                  <span style={{ color: BD_TOKENS.textTertiary }}>
                    {t('Time')}
                  </span>
                  <BdTextField
                    type="time"
                    value={time}
                    ariaLabel={t('Time')}
                    onChange={onTimeChange}
                    onEnter={() => setIsOpen(false)}
                  />
                  <BdButton
                    variant="solid"
                    color="accent"
                    size="sm"
                    onClick={() => setIsOpen(false)}
                  >
                    {t('Done')}
                  </BdButton>
                </div>
              )
            }
          />
        </twenty-overlay>
      )}
    </span>
  );
};
