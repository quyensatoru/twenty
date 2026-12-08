import { type CSSProperties, type ReactNode } from 'react';

import { type ShiftTagTone } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';

export const MY_SHIFT_CARD_STYLE: CSSProperties = {
  background: SHIFT_TOKENS.background,
  border: `1px solid ${SHIFT_TOKENS.border}`,
  borderRadius: SHIFT_TOKENS.radius,
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
};

export const MY_SHIFT_LABEL_STYLE: CSSProperties = {
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
  fontWeight: 500,
};

export const MY_SHIFT_MONO_STYLE: CSSProperties = {
  color: SHIFT_TOKENS.textSecondary,
  fontFamily: 'ui-monospace, Menlo, monospace',
  fontSize: 12,
};

const CHIP_COLORS: Record<
  ShiftTagTone,
  { background: string; color: string; dot: string }
> = {
  blue: {
    background: 'var(--t-tag-background-blue, #e8efff)',
    color: 'var(--t-tag-text-blue, #1450c7)',
    dot: SHIFT_TOKENS.accent,
  },
  green: {
    background: SHIFT_TOKENS.greenSoft,
    color: SHIFT_TOKENS.greenText,
    dot: SHIFT_TOKENS.green,
  },
  gray: {
    background: SHIFT_TOKENS.backgroundTertiary,
    color: SHIFT_TOKENS.textPrimary,
    dot: SHIFT_TOKENS.textTertiary,
  },
  red: {
    background: SHIFT_TOKENS.redSoft,
    color: SHIFT_TOKENS.redText,
    dot: SHIFT_TOKENS.red,
  },
  orange: {
    background: 'var(--t-tag-background-orange, #fdeee3)',
    color: 'var(--t-tag-text-orange, #b45309)',
    dot: SHIFT_TOKENS.orange,
  },
  yellow: {
    background: 'var(--t-tag-background-yellow, #fdf4dc)',
    color: 'var(--t-tag-text-yellow, #8a6100)',
    dot: SHIFT_TOKENS.yellow,
  },
};

type MyShiftChipProps = { label: string; tone: ShiftTagTone; hasDot?: boolean };

export const MyShiftChip = ({
  label,
  tone,
  hasDot = true,
}: MyShiftChipProps) => {
  const colors = CHIP_COLORS[tone];

  return (
    <span
      style={{
        alignItems: 'center',
        background: colors.background,
        borderRadius: SHIFT_TOKENS.radiusSmall,
        color: colors.color,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: 12,
        fontWeight: 500,
        gap: 5,
        height: 22,
        padding: '0 8px',
        whiteSpace: 'nowrap',
      }}
    >
      {hasDot ? (
        <span
          key="dot"
          style={{
            background: colors.dot,
            borderRadius: '50%',
            flexShrink: 0,
            height: 8,
            width: 8,
          }}
        />
      ) : null}
      {label}
    </span>
  );
};

type MyShiftSideCardProps = {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
};

// One card of the right column: a heading row, then its content.
export const MyShiftSideCard = ({
  title,
  aside,
  children,
}: MyShiftSideCardProps) => (
  <section style={{ ...MY_SHIFT_CARD_STYLE, gap: 10, padding: '14px 16px' }}>
    <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
      <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
      {aside === undefined ? null : (
        <div key="aside" style={{ marginLeft: 'auto' }}>
          {aside}
        </div>
      )}
    </div>
    {children}
  </section>
);
