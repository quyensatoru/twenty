import { type ReactNode } from 'react';

import { SHIFT_TOKENS } from './shift-tokens';

type ShiftStatCardProps = {
  label: string;
  value: ReactNode;
  valueColor?: string;
  note?: string;
};

// One figure card of a screen's top row.
export const ShiftStatCard = ({
  label,
  value,
  valueColor = SHIFT_TOKENS.textPrimary,
  note,
}: ShiftStatCardProps) => (
  <div
    style={{
      background: SHIFT_TOKENS.background,
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radius,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      minWidth: 0,
      padding: '14px 16px',
    }}
  >
    <span
      style={{
        color: SHIFT_TOKENS.textSecondary,
        fontSize: 12,
        fontWeight: 500,
      }}
    >
      {label}
    </span>
    <span style={{ color: valueColor, fontSize: 22, fontWeight: 600 }}>
      {value}
    </span>
    {note === undefined ? null : (
      <span
        key="note"
        style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
      >
        {note}
      </span>
    )}
  </div>
);
