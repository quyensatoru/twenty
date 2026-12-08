import { SHIFT_TOKENS } from './shift-tokens';

type ShiftSegmentedControlProps<TValue extends string> = {
  value: TValue;
  options: readonly { value: TValue; label: string; count?: number }[];
  onChange: (value: TValue) => void;
  ariaLabel: string;
};

export const ShiftSegmentedControl = <TValue extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: ShiftSegmentedControlProps<TValue>) => (
  <div
    role="tablist"
    aria-label={ariaLabel}
    style={{
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radiusSmall,
      display: 'inline-flex',
      flexShrink: 0,
      overflow: 'hidden',
    }}
  >
    {options.map((option, index) => {
      const isActive = option.value === value;

      return (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(option.value)}
          style={{
            alignItems: 'center',
            background: isActive
              ? SHIFT_TOKENS.backgroundTertiary
              : SHIFT_TOKENS.background,
            border: 'none',
            borderLeft:
              index === 0 ? 'none' : `1px solid ${SHIFT_TOKENS.border}`,
            color: isActive
              ? SHIFT_TOKENS.textPrimary
              : SHIFT_TOKENS.textSecondary,
            cursor: 'pointer',
            display: 'inline-flex',
            fontFamily: SHIFT_TOKENS.fontFamily,
            fontSize: 13,
            fontWeight: 500,
            gap: 6,
            height: 28,
            padding: '0 12px',
            whiteSpace: 'nowrap',
          }}
        >
          {option.label}
          {option.count === undefined ? null : (
            <span
              key="count"
              style={{
                background: isActive
                  ? SHIFT_TOKENS.background
                  : SHIFT_TOKENS.backgroundTertiary,
                borderRadius: 10,
                color: SHIFT_TOKENS.textSecondary,
                fontSize: 11,
                fontWeight: 600,
                padding: '0 6px',
              }}
            >
              {option.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);
