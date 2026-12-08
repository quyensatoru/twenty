import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { SHIFT_TOKENS } from '../../components/shift-tokens';

export type SettingsSectionKey =
  | 'templates'
  | 'rules'
  | 'holidays'
  | 'members'
  | 'connections';

const SETTINGS_SECTION_KEYS: readonly SettingsSectionKey[] = [
  'templates',
  'rules',
  'holidays',
  'members',
  'connections',
];

const readSettingsSectionLabel = (key: SettingsSectionKey): string => {
  switch (key) {
    case 'templates':
      return t('Templates & shift codes');
    case 'rules':
      return t('Registration & attendance rules');
    case 'holidays':
      return t('Holidays & pay multipliers');
    case 'members':
      return t('Members & roles');
    case 'connections':
      return t('Connections');
  }
};

type SettingsSectionNavProps = {
  activeSection: SettingsSectionKey;
  // A count shown next to a section (member warnings), or a dot for unsaved rules.
  badges: Partial<Record<SettingsSectionKey, number | 'dot'>>;
  onSelect: (section: SettingsSectionKey) => void;
};

export const SettingsSectionNav = ({
  activeSection,
  badges,
  onSelect,
}: SettingsSectionNavProps) => {
  const [hoveredSection, setHoveredSection] =
    useState<SettingsSectionKey | null>(null);

  return (
    <nav
      aria-label={t('Settings sections')}
      style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
    >
      {SETTINGS_SECTION_KEYS.map((section) => {
        const isActive = section === activeSection;
        const badge = badges[section];

        return (
          <button
            key={section}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(section)}
            onMouseEnter={() => setHoveredSection(section)}
            onMouseLeave={() => setHoveredSection(null)}
            style={{
              alignItems: 'center',
              background:
                isActive || hoveredSection === section
                  ? SHIFT_TOKENS.backgroundTertiary
                  : 'transparent',
              border: 'none',
              borderRadius: 6,
              color: isActive
                ? SHIFT_TOKENS.textPrimary
                : SHIFT_TOKENS.textSecondary,
              cursor: 'pointer',
              display: 'flex',
              fontFamily: SHIFT_TOKENS.fontFamily,
              fontSize: 13,
              fontWeight: 500,
              gap: 6,
              padding: '7px 10px',
              textAlign: 'left',
            }}
          >
            <span style={{ flex: 1 }}>{readSettingsSectionLabel(section)}</span>
            {badge === undefined ? null : badge === 'dot' ? (
              <span
                key="dot"
                aria-label={t('Unsaved changes')}
                style={{
                  background: SHIFT_TOKENS.accent,
                  borderRadius: '50%',
                  height: 6,
                  width: 6,
                }}
              />
            ) : (
              <span
                key={`count-${badge}`}
                style={{
                  background: SHIFT_TOKENS.backgroundOrange,
                  borderRadius: 9,
                  color: SHIFT_TOKENS.orange,
                  fontSize: 11,
                  fontWeight: 600,
                  minWidth: 18,
                  padding: '1px 5px',
                  textAlign: 'center',
                }}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
