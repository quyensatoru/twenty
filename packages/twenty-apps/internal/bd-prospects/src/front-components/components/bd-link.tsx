import { type ReactNode } from 'react';

import { BD_TOKENS, ELLIPSIS_STYLE, spacing } from './bd-theme';

type BdLinkProps = { href: string; icon?: ReactNode; children: ReactNode };

export const BdLink = ({ href, icon, children }: BdLinkProps) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    style={{
      alignItems: 'center',
      color: BD_TOKENS.textSecondary,
      display: 'inline-flex',
      gap: spacing(1),
      maxWidth: '100%',
      textDecoration: 'none',
    }}
  >
    {icon}
    <span style={ELLIPSIS_STYLE}>{children}</span>
  </a>
);
