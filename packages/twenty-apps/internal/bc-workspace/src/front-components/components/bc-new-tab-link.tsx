import { type CSSProperties, type ReactNode } from 'react';

import { BC_TOKENS, spacing } from './bc-theme';

export type BcNewTabLinkProps = {
  href: string;
  children: ReactNode;
  startIcon?: ReactNode;
  variant?: 'text' | 'outline';
  title?: string;
  style?: CSSProperties;
};

const VARIANT_STYLES: Record<NonNullable<BcNewTabLinkProps['variant']>, CSSProperties> = {
  text: {
    color: BC_TOKENS.accent,
    fontSize: BC_TOKENS.fontSizeSm,
  },
  outline: {
    border: `1px solid ${BC_TOKENS.border}`,
    borderRadius: BC_TOKENS.radiusSmall,
    color: BC_TOKENS.textSecondary,
    fontSize: BC_TOKENS.fontSizeMd,
    fontWeight: BC_TOKENS.fontWeightMedium,
    height: 24,
    padding: `0 ${spacing(2)}`,
  },
};

export const BcNewTabLink = ({
  href,
  children,
  startIcon,
  variant = 'text',
  title,
  style,
}: BcNewTabLinkProps) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    title={title}
    style={{
      alignItems: 'center',
      boxSizing: 'border-box',
      display: 'inline-flex',
      flexShrink: 0,
      fontFamily: BC_TOKENS.fontFamily,
      gap: spacing(1),
      textDecoration: 'none',
      whiteSpace: 'nowrap',
      ...VARIANT_STYLES[variant],
      ...style,
    }}
  >
    {startIcon}
    {children}
  </a>
);
