import { SHIFT_TOKENS } from './shift-tokens';

type ShiftExternalLinkProps = { href: string; label: string };

export const ShiftExternalLink = ({ href, label }: ShiftExternalLinkProps) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    style={{
      alignItems: 'center',
      background: SHIFT_TOKENS.background,
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radiusSmall,
      boxSizing: 'border-box',
      color: SHIFT_TOKENS.textSecondary,
      display: 'inline-flex',
      flexShrink: 0,
      fontFamily: SHIFT_TOKENS.fontFamily,
      fontSize: 13,
      fontWeight: 500,
      height: 28,
      padding: '0 10px',
      textDecoration: 'none',
      whiteSpace: 'nowrap',
    }}
  >
    {label}
  </a>
);
