import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type ShiftRole } from '../../utils/resolve-shift-role.util';
import { SHIFT_TOKENS } from './shift-tokens';

const readRoleLabel = (role: ShiftRole): string => {
  switch (role) {
    case 'ADMIN':
      return t('Admin');
    case 'MANAGER':
      return t('Manager');
    case 'CS':
      return 'CS';
  }
};

// The frame CS Shift and Performance share: title, role, tabs, then the screen.
export const ShiftPageShell = ({
  icon,
  title,
  subtitle,
  role,
  actions,
  tabBar,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  role: ShiftRole | null;
  actions?: ReactNode;
  tabBar: ReactNode;
  children: ReactNode;
}) => (
  <main
    style={{
      background: SHIFT_TOKENS.background,
      boxSizing: 'border-box',
      color: SHIFT_TOKENS.textPrimary,
      display: 'grid',
      fontFamily: SHIFT_TOKENS.fontFamily,
      fontSize: 13,
      gridTemplateRows: 'auto minmax(0, 1fr)',
      height: '100%',
      minHeight: '100%',
      overflow: 'hidden',
      width: '100%',
    }}
  >
    <header
      style={{
        borderBottom: `1px solid ${SHIFT_TOKENS.border}`,
        padding: '0 24px',
      }}
    >
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          minHeight: 52,
        }}
      >
        <span
          aria-hidden
          style={{
            alignItems: 'center',
            background: SHIFT_TOKENS.textPrimary,
            borderRadius: 6,
            color: SHIFT_TOKENS.background,
            display: 'inline-flex',
            height: 24,
            justifyContent: 'center',
            width: 24,
          }}
        >
          {icon}
        </span>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>
        <span style={{ color: SHIFT_TOKENS.textTertiary }}>/</span>
        <span style={{ color: SHIFT_TOKENS.textSecondary, fontWeight: 500 }}>
          {subtitle}
        </span>
        <div style={{ flex: 1 }} />
        {role === null ? null : (
          <span
            key="role-badge"
            style={{
              background:
                role === 'CS'
                  ? SHIFT_TOKENS.backgroundTertiary
                  : SHIFT_TOKENS.accentSoft,
              borderRadius: SHIFT_TOKENS.radiusSmall,
              color:
                role === 'CS' ? SHIFT_TOKENS.textPrimary : SHIFT_TOKENS.accent,
              fontSize: 12,
              fontWeight: 600,
              padding: '2px 8px',
            }}
          >
            {readRoleLabel(role)}
          </span>
        )}
        {actions}
      </div>
      {tabBar}
    </header>
    <div style={{ minHeight: 0, overflow: 'auto' }}>{children}</div>
  </main>
);
