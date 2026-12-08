import { type CSSProperties, type ReactNode } from 'react';

import { SHIFT_TOKENS } from '../../components/shift-tokens';

type RegisterCardProps = {
  title: ReactNode;
  // Next to the title: shift code, lock chip.
  badges?: ReactNode;
  // Pushed to the right of the heading row.
  aside?: ReactNode;
  children: ReactNode;
};

// One block of the design's left column: a bordered card with a heading row.
export const RegisterCard = ({
  title,
  badges,
  aside,
  children,
}: RegisterCardProps) => (
  <section
    style={{
      background: SHIFT_TOKENS.background,
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radius,
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
      padding: 16,
    }}
  >
    <div
      style={{
        alignItems: 'center',
        display: 'flex',
        flexWrap: 'wrap',
        gap: 8,
      }}
    >
      <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
      {badges}
      {aside === undefined ? null : (
        <div key="aside" style={{ marginLeft: 'auto' }}>
          {aside}
        </div>
      )}
    </div>
    {children}
  </section>
);

export const RegisterColumnHeading = ({ text }: { text: string }) => (
  <span
    style={{
      color: SHIFT_TOKENS.textSecondary,
      fontSize: 12,
      fontWeight: 500,
      padding: '0 2px 6px',
    }}
  >
    {text}
  </span>
);

export const REGISTER_CELL_STYLE: CSSProperties = {
  borderRadius: 6,
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: SHIFT_TOKENS.fontFamily,
  fontSize: 12,
  fontWeight: 500,
  gap: 3,
  justifyContent: 'center',
  minHeight: 52,
  padding: '8px 10px',
  textAlign: 'left',
  width: '100%',
};

export const REGISTER_MONO_STYLE: CSSProperties = {
  color: SHIFT_TOKENS.textSecondary,
  fontFamily: 'ui-monospace, Menlo, monospace',
  fontSize: 12,
};

type RegisterLinkButtonProps = {
  label: string;
  onClick: () => void;
};

// Reads as a link; switching tab goes through the shell, never an href.
export const RegisterLinkButton = ({
  label,
  onClick,
}: RegisterLinkButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      background: 'none',
      border: 'none',
      color: SHIFT_TOKENS.accent,
      cursor: 'pointer',
      fontFamily: SHIFT_TOKENS.fontFamily,
      fontSize: 12,
      fontWeight: 500,
      padding: 0,
      textAlign: 'left',
    }}
  >
    {label}
  </button>
);

type RegisterNoticeProps = { lines: string[]; tone: 'red' | 'gray' };

export const RegisterNotice = ({ lines, tone }: RegisterNoticeProps) => (
  <div
    role={tone === 'red' ? 'alert' : undefined}
    style={{
      background:
        tone === 'red' ? SHIFT_TOKENS.redSoft : SHIFT_TOKENS.backgroundTertiary,
      borderRadius: 6,
      color: tone === 'red' ? SHIFT_TOKENS.redText : SHIFT_TOKENS.textSecondary,
      display: 'flex',
      flexDirection: 'column',
      fontSize: 12,
      gap: 4,
      padding: '8px 10px',
    }}
  >
    {lines.map((line, index) => (
      <span key={`${index}-${line}`}>{line}</span>
    ))}
  </div>
);
