import { type CSSProperties, type ReactNode } from 'react';

import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { MY_SHIFT_CARD_STYLE } from '../my-shift/my-shift-layout';
import { formatSignedMoney } from './utils/bonus-view.util';

export const HEADER_CELL_STYLE: CSSProperties = {
  background: SHIFT_TOKENS.backgroundSecondary,
  borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
  fontWeight: 500,
  padding: '9px 12px',
  textAlign: 'right',
  whiteSpace: 'nowrap',
};

export const BODY_CELL_STYLE: CSSProperties = {
  borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
  fontSize: 13,
  fontVariantNumeric: 'tabular-nums',
  padding: '10px 12px',
  textAlign: 'right',
  whiteSpace: 'nowrap',
};

export const readAmountColor = (amount: number): string => {
  if (amount === 0) {
    return SHIFT_TOKENS.textTertiary;
  }

  return amount > 0 ? SHIFT_TOKENS.greenText : SHIFT_TOKENS.redText;
};

export const BonusAmount = ({ amount }: { amount: number }) => (
  <span
    style={{
      color: readAmountColor(amount),
      flexShrink: 0,
      fontVariantNumeric: 'tabular-nums',
      fontWeight: 600,
      whiteSpace: 'nowrap',
    }}
  >
    {formatSignedMoney(amount)}
  </span>
);

export const BonusSection = ({
  title,
  hint,
  actions,
  children,
}: {
  title: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
}) => (
  <section style={MY_SHIFT_CARD_STYLE}>
    <div
      style={{
        alignItems: 'center',
        borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
        display: 'flex',
        flexWrap: 'wrap',
        gap: 8,
        padding: '12px 16px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          gap: 2,
          minWidth: 200,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
        {hint === undefined ? null : (
          <span
            key="hint"
            style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}
          >
            {hint}
          </span>
        )}
      </div>
      {actions}
    </div>
    {children}
  </section>
);

export const BonusEmpty = ({ message }: { message: string }) => (
  <p
    style={{
      color: SHIFT_TOKENS.textSecondary,
      margin: 0,
      padding: '16px',
      textAlign: 'center',
    }}
  >
    {message}
  </p>
);

export const BonusRow = ({ children }: { children: ReactNode }) => (
  <div
    style={{
      alignItems: 'center',
      borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
      display: 'flex',
      flexWrap: 'wrap',
      gap: 12,
      padding: '10px 16px',
    }}
  >
    {children}
  </div>
);
